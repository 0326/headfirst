import { DomUtils, parseDocument } from "htmlparser2";
import type { Element } from "domhandler";
import type {
	IngestRecord,
	NewsCategory,
	NewsItem,
	SourceTier,
} from "../../shared/schema";
import type { RawDoc, SourceAdapter } from "./index";

export interface EmbodiedFeedSpec {
	key: string;
	url: string;
	sourceName: string;
	tier: SourceTier;
	defaultCategory: NewsCategory;
	/** When true, require embodied/robotics keywords to filter general AI feeds. */
	requireKeyword: boolean;
	limit: number;
}

/**
 * Curated Embodied AI news sources modeled after AIHOT's tiered source design:
 * - T1: Official research & vendor announcements (threshold 60)
 * - T1_5: Core open-source repos & frontier paper streams (threshold 65)
 * - T2: Specialist robotics media & tech press (threshold 74)
 */
export const EMBODIED_NEWS_FEEDS: readonly EmbodiedFeedSpec[] = [
	// T1: Official / first-hand sources
	{
		key: "nvidia-blog",
		url: "https://blogs.nvidia.com/feed/",
		sourceName: "NVIDIA Robotics",
		tier: "T1",
		defaultCategory: "firsthand",
		requireKeyword: true,
		limit: 6,
	},
	{
		key: "hf-blog",
		url: "https://huggingface.co/blog/feed.xml",
		sourceName: "Hugging Face",
		tier: "T1",
		defaultCategory: "opensource",
		requireKeyword: true,
		limit: 6,
	},
	{
		key: "deepmind-blog",
		url: "https://deepmind.google/blog/rss.xml",
		sourceName: "Google DeepMind",
		tier: "T1",
		defaultCategory: "model",
		requireKeyword: true,
		limit: 6,
	},
	// T1_5: Key open-source robotics repositories (Atom release feeds)
	{
		key: "gh-lerobot",
		url: "https://github.com/huggingface/lerobot/releases.atom",
		sourceName: "GitHub · LeRobot",
		tier: "T1_5",
		defaultCategory: "opensource",
		requireKeyword: false,
		limit: 3,
	},
	{
		key: "gh-gr00t",
		url: "https://github.com/NVIDIA/Isaac-GR00T/releases.atom",
		sourceName: "GitHub · Isaac-GR00T",
		tier: "T1_5",
		defaultCategory: "model",
		requireKeyword: false,
		limit: 3,
	},
	{
		key: "gh-genesis",
		url: "https://github.com/Genesis-Embodied-AI/Genesis/releases.atom",
		sourceName: "GitHub · Genesis",
		tier: "T1_5",
		defaultCategory: "opensource",
		requireKeyword: false,
		limit: 3,
	},
	{
		key: "gh-openpi",
		url: "https://github.com/Physical-Intelligence/openpi/releases.atom",
		sourceName: "GitHub · openpi",
		tier: "T1_5",
		defaultCategory: "model",
		requireKeyword: false,
		limit: 3,
	},
	{
		key: "gh-isaaclab",
		url: "https://github.com/isaac-sim/IsaacLab/releases.atom",
		sourceName: "GitHub · IsaacLab",
		tier: "T1_5",
		defaultCategory: "opensource",
		requireKeyword: false,
		limit: 3,
	},
	{
		key: "gh-unitree",
		url: "https://github.com/unitreerobotics/unitree_rl_gym/releases.atom",
		sourceName: "GitHub · Unitree RL",
		tier: "T1_5",
		defaultCategory: "opensource",
		requireKeyword: false,
		limit: 3,
	},
	// T2: Specialist robotics & tech media
	{
		key: "therobotreport",
		url: "https://www.therobotreport.com/feed/",
		sourceName: "The Robot Report",
		tier: "T2",
		defaultCategory: "industry",
		requireKeyword: false,
		limit: 8,
	},
	{
		key: "ieee-robotics",
		url: "https://spectrum.ieee.org/feeds/topic/robotics.rss",
		sourceName: "IEEE Spectrum",
		tier: "T2",
		defaultCategory: "hardware",
		requireKeyword: false,
		limit: 6,
	},
	{
		key: "techcrunch-robotics",
		url: "https://techcrunch.com/category/robotics/feed/",
		sourceName: "TechCrunch Robotics",
		tier: "T2",
		defaultCategory: "industry",
		requireKeyword: false,
		limit: 6,
	},
];

const EMBODIED_RE =
	/\b(robot(?:ic|ics)?|embodied|vla|vision[- ]language[- ]action|humanoid|manipulation|dexterous|lerobot|gr00t|isaac(?:\s+(?:sim|lab))?|cosmos|sim[- ]to[- ]real|teleop\w*|world\s+model|unitree|figure\s*(?:0\d|ai)?|physical\s+intelligence|agibot|1x\s+neo|boston\s+dynamics|agility|optimus|bimanual|locomotion|actuator|end[- ]effector)\b|具身|人形机器人|灵巧手|宇树|智元|机器人/i;

const MODEL_RE = /\b(vla|vision[- ]language[- ]action|policy|world\s+model|gr00t|cosmos|pi0|openpi|openvla|spirit|gemini\s+robotics|diffusion\s+policy)\b/i;
const HARDWARE_RE = /\b(humanoid|dexterous\s+hand|actuator|tactile|sensor|bipedal|quadruped|optimus|unitree|figure\s*0|digit|atlas|neo|g1|h1)\b|人形|灵巧手|本体|关节/i;
const PAPER_RE = /\b(arxiv|paper|benchmark|roboarena|robochallenge|libero|calvin|simplerenv|maniskill|icra|corl|rss|cvpr)\b|论文|基准/i;

export function canonicalizeNewsUrl(rawUrl: string): string {
	try {
		const u = new URL(rawUrl.trim());
		for (const key of [...u.searchParams.keys()]) {
			if (/^(utm_|ref|source|fbclid|gclid|spm|from|mc_)/i.test(key)) {
				u.searchParams.delete(key);
			}
		}
		u.hash = "";
		if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
			u.pathname = u.pathname.slice(0, -1);
		}
		return u.toString();
	} catch {
		return rawUrl.trim();
	}
}

export function hashNewsUrl(url: string): string {
	const canonical = canonicalizeNewsUrl(url);
	let h1 = 0x811c9dc5;
	let h2 = 0x9e3779b9;
	for (let i = 0; i < canonical.length; i++) {
		const c = canonical.charCodeAt(i);
		h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
		h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
	}
	return `u_${h1.toString(36)}_${h2.toString(36)}`;
}

export const embodiedNewsAdapter: SourceAdapter = {
	key: "embodied-news",
	cadence: "hourly",

	async fetchRaw(): Promise<RawDoc[]> {
		const results = await Promise.allSettled(
			EMBODIED_NEWS_FEEDS.map(async (feed): Promise<RawDoc> => {
				const res = await fetch(feed.url, {
					headers: {
						"User-Agent": "headfirst.tech/2.0 (+https://headfirst.tech)",
						Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1",
					},
					signal: AbortSignal.timeout(9_000),
				});
				if (!res.ok) throw new Error(`${feed.sourceName} HTTP ${res.status}`);
				return {
					url: feed.url,
					body: await res.text(),
					fetchedAt: new Date().toISOString(),
					context: feed,
				};
			}),
		);

		const docs: RawDoc[] = [];
		const errors: string[] = [];
		for (const result of results) {
			if (result.status === "fulfilled") docs.push(result.value);
			else errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
		}
		if (!docs.length && errors.length) {
			throw new Error(`Embodied news feeds unavailable: ${errors.join("; ")}`);
		}
		if (errors.length) {
			console.warn("Partial embodied news feed fetch", errors);
		}
		return docs;
	},

	normalize(raw: RawDoc): IngestRecord[] {
		const feed = resolveFeedSpec(raw);
		const doc = parseDocument(raw.body, { xmlMode: true });
		const entries = [
			...DomUtils.getElementsByTagName("item", doc.children),
			...DomUtils.getElementsByTagName("entry", doc.children),
		];

		const records: IngestRecord[] = [];
		for (const entry of entries) {
			const item = parseNewsEntry(entry, raw.url, raw.fetchedAt, feed);
			if (!item) continue;
			if (feed.requireKeyword && !EMBODIED_RE.test(`${item.rawTitle} ${item.rawBody ?? ""}`)) {
				continue;
			}
			records.push({ type: "news", data: item });
			if (records.length >= feed.limit) break;
		}
		return records;
	},
};

function resolveFeedSpec(raw: RawDoc): EmbodiedFeedSpec {
	if (raw.context && typeof raw.context === "object" && "sourceName" in raw.context) {
		return raw.context as EmbodiedFeedSpec;
	}
	return (
		EMBODIED_NEWS_FEEDS.find((f) => f.url === raw.url) ?? {
			key: "embodied-rss",
			url: raw.url,
			sourceName: "Robotics Feed",
			tier: "T2",
			defaultCategory: "industry",
			requireKeyword: false,
			limit: 6,
		}
	);
}

function parseNewsEntry(
	entry: Element,
	baseUrl: string,
	fetchedAt: string,
	feed: EmbodiedFeedSpec,
): NewsItem | null {
	const rawTitle = cleanText(childText(entry, "title"));
	if (!rawTitle) return null;
	const url = extractEntryUrl(entry, baseUrl);
	if (!url) return null;

	const isGithubAtom = feed.url.endsWith("releases.atom");
	const repoSlug = isGithubAtom ? feed.sourceName.replace(/^GitHub ·\s*/, "") : "";
	const title =
		isGithubAtom && repoSlug && !rawTitle.toLowerCase().includes(repoSlug.toLowerCase())
			? `${repoSlug} ${rawTitle}`
			: rawTitle;

	const rawSummary =
		childText(entry, "content:encoded") ||
		childText(entry, "content") ||
		childText(entry, "description") ||
		childText(entry, "summary");
	const summary = stripHtml(rawSummary);
	const rawBody = summary ? (summary.length > 1800 ? `${summary.slice(0, 1797)}…` : summary) : null;
	const rawDate =
		childText(entry, "pubDate") ||
		childText(entry, "published") ||
		childText(entry, "updated") ||
		childText(entry, "dc:date");
	const publishedAt = parseIsoDate(rawDate, fetchedAt);
	const canonicalUrl = canonicalizeNewsUrl(url);
	const combined = `${title} ${rawBody ?? ""}`;

	return {
		urlHash: hashNewsUrl(canonicalUrl),
		url: canonicalUrl,
		sourceKey: feed.key,
		sourceName: feed.sourceName,
		sourceTier: feed.tier,
		category: inferCategory(feed.defaultCategory, combined),
		rawTitle: title,
		rawBody,
		titleZh: null,
		summaryZh: null,
		reasonZh: null,
		titleEn: title,
		summaryEn: rawBody ? (rawBody.length > 260 ? `${rawBody.slice(0, 257)}…` : rawBody) : null,
		tags: [],
		entities: [],
		aiScore: null,
		isFeatured: false,
		storyKey: null,
		heatScore: 0,
		publishedAt,
		fetchedAt,
		enrichedAt: null,
		manualOverride: false,
	};
}

function inferCategory(fallback: NewsCategory, text: string): NewsCategory {
	if (MODEL_RE.test(text)) return "model";
	if (HARDWARE_RE.test(text)) return "hardware";
	if (PAPER_RE.test(text)) return "paper";
	return fallback;
}

function childText(parent: Element, tagName: string): string {
	const el = DomUtils.getElementsByTagName(tagName, parent.children, false)[0];
	return el ? DomUtils.textContent(el) : "";
}

function extractEntryUrl(entry: Element, baseUrl: string): string | null {
	const links = DomUtils.getElementsByTagName("link", entry.children, false);
	const preferred =
		links.find((l) => l.attribs?.rel === "alternate" && l.attribs?.href) ??
		links.find((l) => Boolean(l.attribs?.href)) ??
		links[0];
	const rawHref =
		preferred?.attribs?.href?.trim() || (preferred ? DomUtils.textContent(preferred).trim() : "");
	if (!rawHref) return null;
	try {
		const parsed = new URL(rawHref, baseUrl);
		return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
	} catch {
		return null;
	}
}

function stripHtml(value: string): string {
	if (!value) return "";
	const parsed = parseDocument(value, { xmlMode: false });
	return cleanText(DomUtils.textContent(parsed));
}

function cleanText(value: string): string {
	return value.replace(/\s+/g, " ").trim();
}

function parseIsoDate(rawDate: string, fallback: string): string {
	const trimmed = rawDate.trim();
	if (!trimmed) return fallback;
	const ms = Date.parse(trimmed);
	return Number.isFinite(ms) ? new Date(ms).toISOString() : fallback;
}
