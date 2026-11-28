import { DomUtils, parseDocument } from "htmlparser2";
import type { Element } from "domhandler";
import type { SourceAdapter, RawDoc } from "./index";
import type { EventItem, IngestRecord } from "../../shared/schema";

interface FeedConfig {
	url: string;
	mode: "news" | "release";
	limit: number;
	label: string;
}

const FEEDS: readonly FeedConfig[] = [
	{ url: "https://huggingface.co/blog/feed.xml", mode: "news", limit: 5, label: "Hugging Face" },
	{ url: "https://blogs.nvidia.com/feed/", mode: "news", limit: 5, label: "NVIDIA Blog" },
	{ url: "https://www.therobotreport.com/feed/", mode: "news", limit: 5, label: "The Robot Report" },
	{ url: "https://github.com/huggingface/lerobot/releases.atom", mode: "release", limit: 3, label: "huggingface/lerobot" },
	{ url: "https://github.com/NVIDIA/Isaac-GR00T/releases.atom", mode: "release", limit: 3, label: "NVIDIA/Isaac-GR00T" },
	{ url: "https://github.com/Genesis-Embodied-AI/Genesis/releases.atom", mode: "release", limit: 3, label: "Genesis-Embodied-AI/Genesis" },
	{ url: "https://github.com/openvla/openvla/releases.atom", mode: "release", limit: 3, label: "openvla/openvla" },
];

const ROBOTICS_RE = /\b(robot(?:ic|ics)?|embodied|vla|vision-language-action|humanoid|manipulation|dexterous|lerobot|gr00t|isaac(?:\s+(?:sim|lab))?|cosmos|sim-to-real|teleop\w*|policy)\b/i;
const FUNDING_RE = /\b(raises?|raised|funding|series\s+[a-e]|seed\s+round|valuation|invest(?:ment|s|ed)?)\b/i;
const FUNDING_AMOUNT_RE = /\$\s*\d+(?:\.\d+)?\s*(?:m|b|million|billion)\b/i;
const RELEASE_RE = /\b(release[sd]?|announc\w*|introduc\w*|launch\w*|open[- ]sourc\w*|v\d+\.\d+)\b/i;

export const newsRssAdapter: SourceAdapter = {
	key: "robotics-rss",
	cadence: "daily",

	async fetchRaw(): Promise<RawDoc[]> {
		const results = await Promise.allSettled(
			FEEDS.map(async (feed): Promise<RawDoc> => {
				const res = await fetch(feed.url, {
					headers: { "User-Agent": "headfirst.tech/1.0 (+https://headfirst.tech)" },
					signal: AbortSignal.timeout(10_000),
				});
				if (!res.ok) throw new Error(`${feed.label} HTTP ${res.status}`);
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
			throw new Error(`RSS feeds unavailable: ${errors.join("; ")}`);
		}
		if (errors.length) {
			console.warn("Partial RSS feed fetch", errors);
		}
		return docs;
	},

	normalize(raw: RawDoc): IngestRecord[] {
		const feed = resolveFeedConfig(raw);
		const doc = parseDocument(raw.body, { xmlMode: true });
		const entries = [
			...DomUtils.getElementsByTagName("item", doc.children),
			...DomUtils.getElementsByTagName("entry", doc.children),
		];

		const records: IngestRecord[] = [];
		for (const entry of entries) {
			const parsed = parseFeedEntry(entry, raw.url, raw.fetchedAt, feed);
			if (!parsed) continue;
			if (feed.mode === "news" && !ROBOTICS_RE.test(`${parsed.title} ${parsed.body ?? ""}`)) {
				continue;
			}
			records.push({ type: "event", data: parsed });
			if (records.length >= feed.limit) break;
		}
		return records;
	},
};

function resolveFeedConfig(raw: RawDoc): FeedConfig {
	if (raw.context && typeof raw.context === "object" && "mode" in raw.context) {
		const ctx = raw.context as Partial<FeedConfig>;
		return {
			url: ctx.url ?? raw.url,
			mode: ctx.mode === "release" ? "release" : "news",
			limit: typeof ctx.limit === "number" && ctx.limit > 0 ? ctx.limit : 5,
			label: ctx.label ?? "",
		};
	}
	return FEEDS.find((f) => f.url === raw.url) ?? {
		url: raw.url,
		mode: raw.url.endsWith("releases.atom") ? "release" : "news",
		limit: 5,
		label: "",
	};
}

function parseFeedEntry(
	entry: Element,
	baseUrl: string,
	fetchedAt: string,
	feed: FeedConfig,
): EventItem | null {
	const rawTitle = cleanText(childText(entry, "title"));
	if (!rawTitle) return null;

	const title = feed.mode === "release" && feed.label && !rawTitle.toLowerCase().includes(feed.label.split("/").pop()?.toLowerCase() ?? "")
		? `${feed.label} ${rawTitle}`
		: rawTitle;

	const url = extractEntryUrl(entry, baseUrl);
	const rawSummary = childText(entry, "description") || childText(entry, "summary") || childText(entry, "content");
	const summary = stripHtml(rawSummary);
	const body = summary ? (summary.length > 280 ? `${summary.slice(0, 277)}…` : summary) : null;
	const rawDate = childText(entry, "pubDate") || childText(entry, "published") || childText(entry, "updated") || childText(entry, "dc:date");
	const occurredAt = parseIsoDate(rawDate, fetchedAt);

	return {
		kind: classifyKind(feed.mode, `${title} ${body ?? ""}`),
		title,
		body,
		sourceKey: "robotics-rss",
		occurredAt,
		url,
	};
}

function childText(parent: Element, tagName: string): string {
	const el = DomUtils.getElementsByTagName(tagName, parent.children, false)[0];
	return el ? DomUtils.textContent(el) : "";
}

function extractEntryUrl(entry: Element, baseUrl: string): string | null {
	const links = DomUtils.getElementsByTagName("link", entry.children, false);
	const preferred = links.find((l) => l.attribs?.rel === "alternate" && l.attribs?.href)
		?? links.find((l) => Boolean(l.attribs?.href))
		?? links[0];
	const rawHref = preferred?.attribs?.href?.trim() || (preferred ? DomUtils.textContent(preferred).trim() : "");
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

function classifyKind(mode: "news" | "release", text: string): EventItem["kind"] {
	if (mode === "release") return "release";
	if (FUNDING_RE.test(text) && (FUNDING_AMOUNT_RE.test(text) || /\b(series\s+[a-e]|seed\s+round|raises?|raised|funding)\b/i.test(text))) {
		return "funding";
	}
	if (RELEASE_RE.test(text)) return "release";
	return "news";
}
