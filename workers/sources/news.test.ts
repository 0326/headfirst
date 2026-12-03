import { afterEach, describe, expect, it, vi } from "vitest";
import {
	IngestRecord,
	computeFeatured,
	computeStoryHeat,
} from "../../shared/schema";
import {
	canonicalizeNewsUrl,
	embodiedNewsAdapter,
	hashNewsUrl,
} from "./news";
import { findDeterministicStoryMatch } from "../pipeline/news";
import { notifyDailyBriefing } from "../pipeline/notify";
import { submitBaiduPush } from "../pipeline/baidu";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("URL canonicalization & hashing", () => {
	it("strips tracking query params and trailing slashes so duplicate URLs hash identically", () => {
		const a = "https://blogs.nvidia.com/blog/gr00t-n16/?utm_source=twitter&utm_medium=social#top";
		const b = "https://blogs.nvidia.com/blog/gr00t-n16";
		expect(canonicalizeNewsUrl(a)).toBe(b);
		expect(hashNewsUrl(a)).toBe(hashNewsUrl(b));
	});
});

describe("Embodied AI news tier thresholds & heat scoring", () => {
	it("applies distinct featured thresholds per tier (T1=60, T1_5=65, T2=74)", () => {
		expect(computeFeatured("T1", 60)).toBe(true);
		expect(computeFeatured("T1", 59)).toBe(false);
		expect(computeFeatured("T1_5", 65)).toBe(true);
		expect(computeFeatured("T1_5", 64)).toBe(false);
		expect(computeFeatured("T2", 74)).toBe(true);
		expect(computeFeatured("T2", 73)).toBe(false);
		expect(computeFeatured("T1", null)).toBe(false);
	});

	it("rewards multi-source coverage, T1 weight, and recency in computeStoryHeat", () => {
		const nowMs = Date.parse("2026-11-30T12:00:00Z");
		const freshMulti = computeStoryHeat({
			distinctSources: 3,
			t1Count: 1,
			maxScore: 88,
			latestPublishedAt: "2026-11-30T10:00:00Z",
			nowMs,
		});
		const singleOld = computeStoryHeat({
			distinctSources: 1,
			t1Count: 0,
			maxScore: 70,
			latestPublishedAt: "2026-11-28T10:00:00Z",
			nowMs,
		});
		expect(freshMulti).toBeGreaterThan(singleOld * 3);
	});
});

describe("embodiedNewsAdapter", () => {
	it("filters general T1 feeds by embodied keywords and emits valid news IngestRecords", () => {
		const rss = `<?xml version="1.0" encoding="UTF-8"?>
		<rss version="2.0"><channel>
			<item>
				<title>NVIDIA Unveils GR00T N1.6 Humanoid Foundation Model</title>
				<link>https://blogs.nvidia.com/blog/gr00t-n16/?utm_source=rss</link>
				<pubDate>Mon, 30 Nov 2026 08:00:00 GMT</pubDate>
				<description><![CDATA[<p>Open VLA and world model stack for humanoid robots.</p>]]></description>
			</item>
			<item>
				<title>Quarterly Cloud Networking Driver Patch</title>
				<link>https://blogs.nvidia.com/blog/networking-patch/</link>
				<pubDate>Mon, 30 Nov 2026 07:00:00 GMT</pubDate>
				<description>Ethernet firmware release notes.</description>
			</item>
		</channel></rss>`;

		const records = embodiedNewsAdapter.normalize({
			url: "https://blogs.nvidia.com/feed/",
			body: rss,
			fetchedAt: "2026-11-30T09:00:00Z",
		});

		expect(records).toHaveLength(1);
		expect(records[0].type).toBe("news");
		if (records[0].type === "news") {
			expect(records[0].data.sourceTier).toBe("T1");
			expect(records[0].data.sourceName).toBe("NVIDIA Robotics");
			expect(records[0].data.category).toBe("model");
			expect(records[0].data.url).toBe("https://blogs.nvidia.com/blog/gr00t-n16");
		}
		expect(IngestRecord.safeParse(records[0]).success).toBe(true);
	});

	it("parses GitHub Atom releases as T1_5 news records", () => {
		const atom = `<?xml version="1.0" encoding="UTF-8"?>
		<feed xmlns="http://www.w3.org/2005/Atom">
			<entry>
				<title>v0.4.0</title>
				<link rel="alternate" href="/huggingface/lerobot/releases/tag/v0.4.0"/>
				<updated>2026-11-30T06:00:00Z</updated>
				<content type="html">&lt;p&gt;Dataset v3 streaming support.&lt;/p&gt;</content>
			</entry>
		</feed>`;

		const records = embodiedNewsAdapter.normalize({
			url: "https://github.com/huggingface/lerobot/releases.atom",
			body: atom,
			fetchedAt: "2026-11-30T07:00:00Z",
		});

		expect(records).toHaveLength(1);
		expect(records[0]).toMatchObject({
			type: "news",
			data: {
				sourceTier: "T1_5",
				rawTitle: "LeRobot v0.4.0",
				url: "https://github.com/huggingface/lerobot/releases/tag/v0.4.0",
			},
		});
	});

	it("matches Chinese consumer robotics news on general tech feeds and classifies as consumer", () => {
		const rss = `<?xml version="1.0" encoding="UTF-8"?>
		<rss version="2.0"><channel>
			<item>
				<title>石头科技发布新款带折叠机械臂扫地机器人，售价 6999 元正式开售</title>
				<link>https://www.ifanr.com/1600001</link>
				<pubDate>Tue, 01 Dec 2026 06:00:00 GMT</pubDate>
				<description>搭载五轴折叠仿生机械臂，可自主拾取袜子与拖鞋。</description>
			</item>
			<item>
				<title>新款无线降噪耳机上手评测</title>
				<link>https://www.ifanr.com/1600002</link>
				<pubDate>Tue, 01 Dec 2026 05:00:00 GMT</pubDate>
				<description>续航升级至 40 小时。</description>
			</item>
		</channel></rss>`;

		const records = embodiedNewsAdapter.normalize({
			url: "https://www.ifanr.com/feed",
			body: rss,
			fetchedAt: "2026-12-01T07:00:00Z",
		});

		expect(records).toHaveLength(1);
		expect(records[0]).toMatchObject({
			type: "news",
			data: {
				sourceKey: "ifanr",
				sourceName: "爱范儿",
				sourceTier: "T2",
				category: "consumer",
			},
		});
		expect(IngestRecord.safeParse(records[0]).success).toBe(true);
	});

	it("extracts real publisher name and cleans title suffix for Google News RSS feeds", () => {
		const gnewsUrl =
			"https://news.google.com/rss/search?q=(%E4%BA%BA%E5%BD%A2%E6%9C%BA%E5%99%A8%E4%BA%BA+OR+%E5%AE%B6%E7%94%A8%E6%9C%BA%E5%99%A8%E4%BA%BA+OR+%E6%9C%BA%E5%99%A8%E7%8B%97+OR+%E5%A4%96%E9%AA%A8%E9%AA%BC%E6%9C%BA%E5%99%A8%E4%BA%BA+OR+%E6%89%AB%E5%9C%B0%E6%9C%BA%E5%99%A8%E4%BA%BA+%E6%9C%BA%E6%A2%B0%E8%87%82+OR+%E9%99%AA%E4%BC%B4%E6%9C%BA%E5%99%A8%E4%BA%BA)+when:3d&hl=zh-CN&gl=CN&ceid=CN:zh-Hans";
		const rss = `<?xml version="1.0" encoding="UTF-8"?>
		<rss version="2.0"><channel>
			<item>
				<title>消费级登山外骨骼开启预售，重量仅 1.8kg - 36氪</title>
				<link>https://news.google.com/rss/articles/CBMiTest123</link>
				<pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>
				<source url="https://36kr.com">36氪</source>
				<description>面向普通户外用户的轻量外骨骼机器人。</description>
			</item>
		</channel></rss>`;

		const records = embodiedNewsAdapter.normalize({
			url: gnewsUrl,
			body: rss,
			fetchedAt: "2026-12-01T09:00:00Z",
		});

		expect(records).toHaveLength(1);
		expect(records[0]).toMatchObject({
			type: "news",
			data: {
				sourceKey: "gnews-zh-consumer",
				sourceName: "36氪",
				rawTitle: "消费级登山外骨骼开启预售，重量仅 1.8kg",
				category: "consumer",
			},
		});
	});

	it("extracts real cover images from media:content or inline HTML img while filtering tracking pixels", () => {
		const rss = `<?xml version="1.0" encoding="UTF-8"?>
		<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
			<item>
				<title>Figure 03 Humanoid Robot Enters Factory Trial</title>
				<link>https://www.therobotreport.com/figure-03-trial</link>
				<pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>
				<media:content url="https://www.therobotreport.com/wp-content/uploads/figure-03.jpg" medium="image" width="1200" />
				<description>New humanoid deployment details.</description>
			</item>
			<item>
				<title>Unitree G1 Open-Source Dexterous Hand Update</title>
				<link>https://www.therobotreport.com/unitree-g1-hand</link>
				<pubDate>Tue, 01 Dec 2026 07:00:00 GMT</pubDate>
				<description><![CDATA[<img src="https://tracker.example.com/pixel-1x1.gif" width="1" height="1" /><img src="/uploads/g1-hand.webp" width="800" height="450" />Unitree details.]]></description>
			</item>
		</channel></rss>`;

		const records = embodiedNewsAdapter.normalize({
			url: "https://www.therobotreport.com/feed/",
			body: rss,
			fetchedAt: "2026-12-01T09:00:00Z",
		});

		expect(records).toHaveLength(2);
		expect(records[0]).toMatchObject({
			type: "news",
			data: {
				imageUrl: "https://www.therobotreport.com/wp-content/uploads/figure-03.jpg",
			},
		});
		expect(records[1]).toMatchObject({
			type: "news",
			data: {
				imageUrl: "https://www.therobotreport.com/uploads/g1-hand.webp",
			},
		});
	});
});

describe("findDeterministicStoryMatch", () => {
	const candidates = [
		{
			storyKey: "st-pi05",
			title: "Physical Intelligence 发布 π0.5 通用 VLA 模型，实现家庭场景泛化",
			entities: ["Physical Intelligence", "π0.5"],
		},
		{
			storyKey: "st-lerobot",
			title: "Hugging Face LeRobot 发布 v0.4.0 升级 Dataset v3 格式",
			entities: ["Hugging Face", "LeRobot"],
		},
	];

	it("matches same-event Chinese follow-up coverage sharing entity & keywords", () => {
		const matched = findDeterministicStoryMatch(
			"解读 Physical Intelligence π0.5 通用 VLA 模型在家庭场景泛化的训练细节",
			["Physical Intelligence", "π0.5"],
			candidates,
		);
		expect(matched).toBe("st-pi05");
	});

	it("returns null for unrelated robotics stories", () => {
		const matched = findDeterministicStoryMatch(
			"宇树科技发布新款四足机器狗硬件与工业巡检方案",
			["宇树科技"],
			candidates,
		);
		expect(matched).toBeNull();
	});
});

describe("notifyDailyBriefing", () => {
	it("skips silently when neither webhook is configured", async () => {
		const result = await notifyDailyBriefing({} as never);
		expect(result).toEqual({ feishu: "skipped", dingtalk: "skipped", itemCount: 0 });
	});

	it("posts formatted briefing to Feishu and DingTalk webhooks when configured", async () => {
		const fetchMock = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const db = {
			prepare: () => ({
				bind: () => ({
					all: async () => ({
						results: [
							{
								id: 1,
								url_hash: "u1",
								url: "https://example.com/pi05",
								source_key: "pi",
								source_name: "Physical Intelligence",
								source_tier: "T1",
								category: "model",
								raw_title: "π0.5 release",
								raw_body: null,
								title_zh: "PI 发布 π0.5 模型",
								summary_zh: "实现家庭泛化",
								reason_zh: "重磅发布",
								title_en: null,
								summary_en: null,
								tags_json: "[]",
								entities_json: "[]",
								ai_score: 92,
								is_featured: 1,
								story_key: null,
								heat_score: 1500,
								published_at: "2026-11-30T08:00:00Z",
								fetched_at: "2026-11-30T08:00:00Z",
								enriched_at: "2026-11-30T08:05:00Z",
								manual_override: 0,
							},
						],
					}),
				}),
			}),
		};
		const cache = {
			get: async () =>
				JSON.stringify({
					text: "Daily EN",
					textZh: "今日具身日报总述",
					generatedAt: "2026-11-30T06:00:00Z",
					judged: true,
				}),
		};

		const result = await notifyDailyBriefing({
			DB: db,
			CACHE: cache,
			FEISHU_WEBHOOK_URL: "https://open.feishu.cn/open-apis/bot/v2/hook/test",
			DINGTALK_WEBHOOK_URL: "https://oapi.dingtalk.com/robot/send?access_token=test",
		} as never);

		expect(result).toEqual({ feishu: "sent", dingtalk: "sent", itemCount: 1 });
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});
});

describe("submitBaiduPush", () => {
	it("skips silently when BAIDU_PUSH_URL is not configured", async () => {
		const result = await submitBaiduPush({}, ["/", "/hot"]);
		expect(result).toEqual({ ok: true, submitted: 0, skipped: true });
	});

	it("aligns relative and apex paths to the site origin declared in BAIDU_PUSH_URL", async () => {
		let capturedBody = "";
		let capturedContentType = "";
		const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
			capturedBody = String(init?.body ?? "");
			capturedContentType = String((init?.headers as Record<string, string>)?.["Content-Type"] ?? "");
			return new Response(JSON.stringify({ remain: 8, success: 2 }), { status: 200 });
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await submitBaiduPush(
			{ BAIDU_PUSH_URL: "http://data.zz.baidu.com/urls?site=https://www.headfirst.tech&token=test-token" },
			["/", "https://headfirst.tech/news/u_abc"],
			10,
		);

		expect(result).toEqual({
			ok: true,
			submitted: 2,
			status: 200,
			success: 2,
			remain: 8,
			message: undefined,
		});
		expect(capturedContentType).toBe("text/plain");
		expect(capturedBody).toBe("https://www.headfirst.tech/\nhttps://www.headfirst.tech/news/u_abc");
	});
});
