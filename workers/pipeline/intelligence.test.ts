import { describe, expect, it } from "vitest";
import { computeFeatured, computeStoryHeat } from "../../shared/schema";
import {
	classifyReferrer,
	computeDailyVisitorKey,
	isAutomatedTraffic,
} from "./telemetry";
import {
	computeBayesianSourceUpdate,
	computePositionNormalizedEngagement,
	TIER_PRIOR_MEAN,
} from "./tuner";
import {
	evaluateFeedXml,
	isSafePublicHttpsUrl,
	normalizeDomain,
} from "./radar";

describe("Edge Telemetry: bot filtering, referrer attribution & stateless UV hash", () => {
	it("separates Google, Bing, Baidu, and Generative AI Search (GEO) referrers cleanly", () => {
		expect(classifyReferrer("https://chatgpt.com/c/123")).toBe("ai_search");
		expect(classifyReferrer("https://www.perplexity.ai/search/humanoid")).toBe("ai_search");
		expect(classifyReferrer("https://kimi.moonshot.cn/chat/abc")).toBe("ai_search");
		expect(classifyReferrer("https://www.google.com/search?q=embodied+ai")).toBe("google");
		expect(classifyReferrer("https://cn.bing.com/search?q=unitree")).toBe("bing");
		expect(classifyReferrer("https://www.baidu.com/link?url=xyz")).toBe("baidu");
		expect(classifyReferrer("https://news.ycombinator.com/item?id=1")).toBe("social_community");
		expect(classifyReferrer("https://headfirst.tech/hot")).toBe("internal");
		expect(classifyReferrer("")).toBe("unknown");
		expect(classifyReferrer("not a URL")).toBe("unknown");
		expect(classifyReferrer("file:///example")).toBe("unknown");
	});

	it("blocks crawlers, SEO monitor probes, and browser prefetch requests", () => {
		const googleBot = new Request("https://headfirst.tech/", {
			headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
		});
		expect(isAutomatedTraffic(googleBot)).toBe(true);

		const prefetch = new Request("https://headfirst.tech/hot", {
			headers: {
				"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/128.0",
				"Sec-Purpose": "prefetch",
			},
		});
		expect(isAutomatedTraffic(prefetch)).toBe(true);

		const realHuman = new Request("https://headfirst.tech/", {
			headers: {
				"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/128.0 Safari/537.36",
			},
		});
		expect(isAutomatedTraffic(realHuman)).toBe(false);
	});

	it("rotates privacy-safe visitor hashes automatically across UTC days", () => {
		const req = new Request("https://headfirst.tech/", {
			headers: {
				"CF-Connecting-IP": "203.0.113.42",
				"User-Agent": "Mozilla/5.0 Chrome/128.0",
				"Accept-Language": "zh-CN,zh;q=0.9",
			},
		});
		const d1 = computeDailyVisitorKey(req, "2026-12-01");
		const d2 = computeDailyVisitorKey(req, "2026-12-02");
		expect(d1).toHaveLength(16);
		expect(d1).not.toBe(d2);
	});
});

describe("Bayesian Self-Tuning Engine: shrinkage, weekend stability, position bias & T1 floor", () => {
	it("protects low-frequency sources (small N) from unfair penalization via m=12 Bayesian shrinkage", () => {
		// Only 2 low-scoring articles in 30 days -> posterior stays close to T2 prior (67), slew-limited to at most +1
		const res = computeBayesianSourceUpdate({
			tier: "T2",
			prevDelta: 0,
			prevStatus: "active",
			consecutiveFails: 0,
			globalClicks14d: 10,
			observations: [
				{ aiScore: 48, isFeatured: false, ageDays: 2, engagementScore: null },
				{ aiScore: 50, isFeatured: false, ageDays: 5, engagementScore: null },
			],
		});
		expect(res.qualityScore).toBeGreaterThan(63);
		expect(res.nextDelta).toBeLessThanOrEqual(1);
		expect(res.nextStatus).toBe("active");
	});

	it("enforces ±1 daily slew-rate limit even when a T2 source dumps 30 low-signal items", () => {
		const noisyObs = Array.from({ length: 30 }, (_, i) => ({
			aiScore: 38,
			isFeatured: false,
			ageDays: i * 0.5,
			engagementScore: 30,
		}));
		const day1 = computeBayesianSourceUpdate({
			tier: "T2",
			prevDelta: 0,
			prevStatus: "active",
			consecutiveFails: 0,
			globalClicks14d: 200,
			observations: noisyObs,
		});
		// Delta moves only +1 on day 1 (never jumps straight to +8!), while canary throttle activates after >=25 noisy items
		expect(day1.nextDelta).toBe(1);
		expect(day1.nextStatus).toBe("throttled");
	});

	it("auto-recovers a canary-throttled source once fetch errors clear and quality rebounds", () => {
		const goodObs = Array.from({ length: 12 }, (_, i) => ({
			aiScore: 82,
			isFeatured: true,
			ageDays: i,
			engagementScore: 75,
		}));
		const recovered = computeBayesianSourceUpdate({
			tier: "T2",
			prevDelta: 3,
			prevStatus: "throttled",
			consecutiveFails: 0,
			globalClicks14d: 180,
			observations: goodObs,
		});
		expect(recovered.nextStatus).toBe("active");
		expect(recovered.nextDelta).toBe(2); // steps down smoothly by -1
	});

	it("never penalizes or throttles T1 official lab sources (hard T1 floor)", () => {
		const lowObs = Array.from({ length: 28 }, () => ({
			aiScore: 40,
			isFeatured: false,
			ageDays: 1,
			engagementScore: 25,
		}));
		const t1 = computeBayesianSourceUpdate({
			tier: "T1",
			prevDelta: 0,
			prevStatus: "active",
			consecutiveFails: 12,
			globalClicks14d: 300,
			observations: lowObs,
		});
		expect(t1.nextDelta).toBeLessThanOrEqual(0);
		expect(t1.nextStatus).toBe("active");
		expect(computeFeatured("T1", 60, 8)).toBe(true); // clamped to <= 0 even if passed positive delta
		expect(TIER_PRIOR_MEAN.T1).toBeGreaterThan(TIER_PRIOR_MEAN.T2);
	});

	it("normalizes position bias so lower-ranked stream items get higher engagement lift for the same clicks", () => {
		const spotlightScore = computePositionNormalizedEngagement([
			{ slot: "spotlight_lead", impressions: 100, uniqueClicks: 5 }, // 5% vs 8.5% expected -> below par
		]);
		const lowerStreamScore = computePositionNormalizedEngagement([
			{ slot: "stream_rest", impressions: 100, uniqueClicks: 5 }, // 5% vs 1.4% expected -> beats slot by >3x!
		]);
		expect(spotlightScore).not.toBeNull();
		expect(lowerStreamScore).not.toBeNull();
		expect(lowerStreamScore!).toBeGreaterThan(spotlightScore! + 25);
	});

	it("caps log-smoothed human click heat boost so single-story click spikes cannot dwarf multi-source T1 news", () => {
		const nowMs = Date.parse("2026-12-02T12:00:00Z");
		const base = computeStoryHeat({
			distinctSources: 1,
			t1Count: 0,
			maxScore: 76,
			latestPublishedAt: "2026-12-02T11:00:00Z",
			uniqueClicks48h: 0,
			nowMs,
		});
		const viral = computeStoryHeat({
			distinctSources: 1,
			t1Count: 0,
			maxScore: 76,
			latestPublishedAt: "2026-12-02T11:00:00Z",
			uniqueClicks48h: 10_000,
			nowMs,
		});
		expect(viral - base).toBeLessThanOrEqual(260);
		expect(viral).toBeGreaterThan(base);
	});
});

describe("Source Discovery Radar: SSRF guards & RSS/Atom XML evaluation", () => {
	it("rejects non-HTTPS, localhost, and raw IP URLs to prevent SSRF during feed probing", () => {
		expect(isSafePublicHttpsUrl("http://example.com/feed")).toBe(false);
		expect(isSafePublicHttpsUrl("https://localhost:8080/rss")).toBe(false);
		expect(isSafePublicHttpsUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
		expect(isSafePublicHttpsUrl("https://humanoid.press/feed.xml")).toBe(true);
		expect(normalizeDomain("https://www.humanoid.press/articles/1")).toBe("humanoid.press");
		expect(normalizeDomain("https://news.google.com/rss/articles/1")).toBeNull();
	});

	it("evaluates valid RSS/Atom XML and measures embodied keyword hit rate", () => {
		const xml = `<?xml version="1.0"?>
		<rss version="2.0"><channel>
			<item><title>New Humanoid Dexterous Hand Benchmark</title></item>
			<item><title>Unitree G1 Consumer Robot Review</title></item>
			<item><title>Generic Smartphone Wallpaper Pack</title></item>
		</channel></rss>`;
		const res = evaluateFeedXml(xml);
		expect(res.valid).toBe(true);
		expect(res.entryCount).toBe(3);
		expect(res.embodiedRate).toBeCloseTo(0.667, 2);
	});
});
