import { createHash } from "node:crypto";
import { isbot } from "isbot";
import { z } from "zod";

export const TelemetryEventKind = z.enum([
	"pageview",
	"module_impression",
	"module_click",
	"news_impression",
	"news_click",
	"zero_query",
]);
export type TelemetryEventKind = z.infer<typeof TelemetryEventKind>;

export const NewsSlot = z.enum([
	"spotlight_lead",
	"spotlight_runnerup",
	"stream_top5",
	"stream_rest",
	"hot_lead",
	"hot_rest",
	"topic",
	"detail",
]);
export type NewsSlot = z.infer<typeof NewsSlot>;

export const TelemetryEvent = z.object({
	kind: TelemetryEventKind,
	/** Route path, module identifier, urlHash, or normalized search query. */
	target: z.string().trim().min(1).max(140),
	slot: NewsSlot.optional(),
	referrer: z.string().trim().max(500).optional(),
	// Omitted by SPA navigations and older clients; absence must not imply direct traffic.
	landing: z.boolean().optional(),
});
export type TelemetryEvent = z.infer<typeof TelemetryEvent>;

export const TelemetryBatchPayload = z.object({
	events: z.array(TelemetryEvent).min(1).max(40),
});

export type ReferrerBucket =
	| "google"
	| "bing"
	| "baidu"
	| "ai_search"
	| "social_community"
	| "unknown"
	| "other_referral";

const AI_SEARCH_HOST_RE =
	/(?:^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|deepseek\.com|kimi\.moonshot\.cn|kimi\.com|doubao\.com|yuanbao\.tencent\.com|claude\.ai|you\.com|phind\.com|genspark\.ai|metaso\.cn)$/i;
const SOCIAL_HOST_RE =
	/(?:^|\.)(github\.com|news\.ycombinator\.com|reddit\.com|x\.com|twitter\.com|t\.co|zhihu\.com|v2ex\.com|juejin\.cn|sspai\.com|okjike\.com|xiaohongshu\.com|mp\.weixin\.qq\.com|bilibili\.com)$/i;

/**
 * Classify external HTTP referrer into actionable acquisition channels,
 * explicitly separating Traditional Search vs Generative AI Search (GEO).
 */
export function classifyReferrer(rawReferrer: string | undefined | null, selfHost = "headfirst.tech"): ReferrerBucket | "internal" {
	const trimmed = rawReferrer?.trim();
	if (!trimmed) return "unknown";
	try {
		const u = new URL(trimmed);
		if (u.protocol !== "http:" && u.protocol !== "https:") return "unknown";
		const host = u.hostname.toLowerCase().replace(/^www\./, "");
		const cleanSelf = selfHost.toLowerCase().replace(/^www\./, "");
		if (host === cleanSelf || host.endsWith(`.${cleanSelf}`) || host === "localhost" || host === "127.0.0.1") {
			return "internal";
		}
		if (AI_SEARCH_HOST_RE.test(host)) return "ai_search";
		if (/(?:^|\.)google\.[a-z.]+$/i.test(host)) return "google";
		if (/(?:^|\.)(bing\.com|cn\.bing\.com)$/i.test(host)) return "bing";
		if (/(?:^|\.)baidu\.com$/i.test(host)) return "baidu";
		if (SOCIAL_HOST_RE.test(host)) return "social_community";
		return "other_referral";
	} catch {
		return "unknown";
	}
}

/**
 * Detect automated crawlers, headless browsers, and browser link prefetches
 * so only genuine human interactions enter product & source tuning loops.
 */
export function isAutomatedTraffic(request: Request): boolean {
	const ua = request.headers.get("user-agent") ?? "";
	if (!ua || ua.length < 12) return true;
	if (isbot(ua)) return true;
	if (/headfirst-seo-monitor|headlesschrome|phantomjs|playwright|puppeteer|curl\/|python-requests|go-http-client/i.test(ua)) {
		return true;
	}
	const purpose = (
		request.headers.get("purpose") ??
		request.headers.get("sec-purpose") ??
		request.headers.get("x-moz") ??
		""
	).toLowerCase();
	if (purpose.includes("prefetch") || purpose.includes("preview") || purpose.includes("prerender")) {
		return true;
	}
	return false;
}

/**
 * Compute a privacy-preserving, stateless daily visitor fingerprint (`16` hex chars).
 * Never stores raw IP addresses or sets tracking cookies, and rotates automatically every UTC day.
 */
export function computeDailyVisitorKey(request: Request, dayIso: string, salt = "hf-edge-v1"): string {
	const ip =
		request.headers.get("cf-connecting-ip") ??
		request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
		"0.0.0.0";
	const ua = (request.headers.get("user-agent") ?? "").slice(0, 180);
	const lang = (request.headers.get("accept-language") ?? "").slice(0, 32);
	return createHash("sha256")
		.update(`${dayIso}|${salt}|${ip}|${ua}|${lang}`)
		.digest("hex")
		.slice(0, 16);
}

function sanitizeRouteTarget(raw: string): string {
	const path = raw.split("?")[0]?.split("#")[0]?.trim() || "/";
	if (!path.startsWith("/")) return "/";
	if (path.startsWith("/news/")) return "/news/:hash";
	if (path.startsWith("/models/") && path !== "/models") return "/models/:slug";
	return path.slice(0, 80);
}

/**
 * Ingest a batch of privacy-safe telemetry events into D1 with 24h per-visitor
 * idempotent deduplication (`INSERT OR IGNORE INTO telemetry_dedup`).
 */
export async function ingestTelemetryBatch(
	db: D1Database,
	request: Request,
	events: TelemetryEvent[],
	opts: { now?: Date; salt?: string } = {},
): Promise<{ accepted: number; ignoredBot?: boolean }> {
	if (isAutomatedTraffic(request)) {
		return { accepted: 0, ignoredBot: true };
	}

	const now = opts.now ?? new Date();
	const day = now.toISOString().slice(0, 10);
	const visitor = computeDailyVisitorKey(request, day, opts.salt);
	let accepted = 0;

	for (const ev of events) {
		if (ev.kind === "pageview") {
			const route = sanitizeRouteTarget(ev.target);
			const uvDedup = `uv:${visitor}:${route}`;
			const ins = await db
				.prepare("INSERT OR IGNORE INTO telemetry_dedup (day, dedup_key) VALUES (?, ?)")
				.bind(day, uvDedup)
				.run();
			const isNewUv = (ins.meta?.changes ?? 0) > 0 ? 1 : 0;

			// Also count sitewide unique daily visitor under route='__all__'
			const globalDedup = `uv:${visitor}:__all__`;
			const globalIns = await db
				.prepare("INSERT OR IGNORE INTO telemetry_dedup (day, dedup_key) VALUES (?, ?)")
				.bind(day, globalDedup)
				.run();
			const isNewGlobalUv = (globalIns.meta?.changes ?? 0) > 0 ? 1 : 0;

			const batch: D1PreparedStatement[] = [
				db
					.prepare(
						`INSERT INTO telemetry_daily_metrics (day, metric_kind, target_key, impressions, uv_count, clicks)
						 VALUES (?, 'route', ?, 1, ?, 0)
						 ON CONFLICT(day, metric_kind, target_key) DO UPDATE SET
						   impressions = telemetry_daily_metrics.impressions + 1,
						   uv_count = telemetry_daily_metrics.uv_count + excluded.uv_count`,
					)
					.bind(day, route, isNewUv),
				db
					.prepare(
						`INSERT INTO telemetry_daily_metrics (day, metric_kind, target_key, impressions, uv_count, clicks)
						 VALUES (?, 'route', '__all__', 1, ?, 0)
						 ON CONFLICT(day, metric_kind, target_key) DO UPDATE SET
						   impressions = telemetry_daily_metrics.impressions + 1,
						   uv_count = telemetry_daily_metrics.uv_count + excluded.uv_count`,
					)
					.bind(day, isNewGlobalUv),
			];

			// Use only explicit document landings. Old clients and in-app route views
			// are still counted as route PV/UV, but cannot provide a v2 attribution.
			const refBucket = ev.landing === true ? classifyReferrer(ev.referrer) : null;
			if (refBucket !== null && refBucket !== "internal") {
				const refDedup = `ref2:${visitor}:${refBucket}`;
				const refIns = await db
					.prepare("INSERT OR IGNORE INTO telemetry_dedup (day, dedup_key) VALUES (?, ?)")
					.bind(day, refDedup)
					.run();
				const isNewRefUv = (refIns.meta?.changes ?? 0) > 0 ? 1 : 0;
				batch.push(
					db
						.prepare(
							`INSERT INTO telemetry_daily_metrics (day, metric_kind, target_key, impressions, uv_count, clicks)
							 VALUES (?, 'referrer_landing_v2', ?, 1, ?, 0)
							 ON CONFLICT(day, metric_kind, target_key) DO UPDATE SET
							   impressions = telemetry_daily_metrics.impressions + 1,
							   uv_count = telemetry_daily_metrics.uv_count + excluded.uv_count`,
						)
						.bind(day, refBucket, isNewRefUv),
				);
			}
			await db.batch(batch);
			accepted++;
		} else if (ev.kind === "module_impression") {
			const mod = ev.target.slice(0, 64);
			const dedup = `mi:${visitor}:${mod}`;
			const ins = await db
				.prepare("INSERT OR IGNORE INTO telemetry_dedup (day, dedup_key) VALUES (?, ?)")
				.bind(day, dedup)
				.run();
			if ((ins.meta?.changes ?? 0) > 0) {
				await db
					.prepare(
						`INSERT INTO telemetry_daily_metrics (day, metric_kind, target_key, impressions, uv_count, clicks)
						 VALUES (?, 'module', ?, 1, 1, 0)
						 ON CONFLICT(day, metric_kind, target_key) DO UPDATE SET
						   impressions = telemetry_daily_metrics.impressions + 1,
						   uv_count = telemetry_daily_metrics.uv_count + 1`,
					)
					.bind(day, mod)
					.run();
				accepted++;
			}
		} else if (ev.kind === "module_click") {
			const mod = ev.target.slice(0, 64);
			const dedup = `mc:${visitor}:${mod}`;
			const ins = await db
				.prepare("INSERT OR IGNORE INTO telemetry_dedup (day, dedup_key) VALUES (?, ?)")
				.bind(day, dedup)
				.run();
			if ((ins.meta?.changes ?? 0) > 0) {
				await db
					.prepare(
						`INSERT INTO telemetry_daily_metrics (day, metric_kind, target_key, impressions, uv_count, clicks)
						 VALUES (?, 'module', ?, 0, 0, 1)
						 ON CONFLICT(day, metric_kind, target_key) DO UPDATE SET
						   clicks = telemetry_daily_metrics.clicks + 1`,
					)
					.bind(day, mod)
					.run();
				accepted++;
			}
		} else if (ev.kind === "news_impression" || ev.kind === "news_click") {
			const urlHash = ev.target.slice(0, 64);
			const slot = ev.slot ?? "stream_rest";
			const prefix = ev.kind === "news_click" ? "nc" : "ni";
			const dedup = `${prefix}:${visitor}:${urlHash}:${slot}`;
			const ins = await db
				.prepare("INSERT OR IGNORE INTO telemetry_dedup (day, dedup_key) VALUES (?, ?)")
				.bind(day, dedup)
				.run();
			if ((ins.meta?.changes ?? 0) > 0) {
				const imp = ev.kind === "news_impression" ? 1 : 0;
				const clk = ev.kind === "news_click" ? 1 : 0;
				await db
					.prepare(
						`INSERT INTO news_engagement_daily (day, url_hash, slot, impressions, unique_clicks)
						 VALUES (?, ?, ?, ?, ?)
						 ON CONFLICT(day, url_hash, slot) DO UPDATE SET
						   impressions = news_engagement_daily.impressions + excluded.impressions,
						   unique_clicks = news_engagement_daily.unique_clicks + excluded.unique_clicks`,
					)
					.bind(day, urlHash, slot, imp, clk)
					.run();
				accepted++;
			}
		} else if (ev.kind === "zero_query") {
			const q = ev.target.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 48);
			if (q.length >= 2) {
				const dedup = `zq:${visitor}:${q}`;
				const ins = await db
					.prepare("INSERT OR IGNORE INTO telemetry_dedup (day, dedup_key) VALUES (?, ?)")
					.bind(day, dedup)
					.run();
				if ((ins.meta?.changes ?? 0) > 0) {
					await db
						.prepare(
							`INSERT INTO telemetry_daily_metrics (day, metric_kind, target_key, impressions, uv_count, clicks)
							 VALUES (?, 'zero_query', ?, 1, 1, 0)
							 ON CONFLICT(day, metric_kind, target_key) DO UPDATE SET
							   impressions = telemetry_daily_metrics.impressions + 1,
							   uv_count = telemetry_daily_metrics.uv_count + 1`,
						)
						.bind(day, q)
						.run();
					accepted++;
				}
			}
		}
	}

	return { accepted };
}

/** Prune expired deduplication locks older than 2 days so `telemetry_dedup` stays tiny. */
export async function pruneOldTelemetryDedup(db: D1Database, now = new Date()): Promise<void> {
	const cutoffDay = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
	await db.prepare("DELETE FROM telemetry_dedup WHERE day < ?").bind(cutoffDay).run();
}
