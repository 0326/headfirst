import { listEvents, listNewsItems, listPapers } from "../db";
import { draftDigest, draftDigestZh, judgeGrounding } from "../llm/prompts";

export interface StoredDigest {
	text: string;
	textZh?: string;
	generatedAt: string;
	judged: boolean;
	period?: "daily" | "weekly";
	day?: string;
	week?: string;
}

const KV_KEY = "digest:latest";
const DAILY_PREFIX = "digest:day:";
const ARCHIVE_PREFIX = "digest:week:";

/**
 * Publish an AI draft only after the judge accepts it. A source-only digest
 * still gives readers a current edition when AI is unavailable.
 */
export async function generateDigest(env: Env): Promise<StoredDigest | null> {
	const [news, papers, events] = await Promise.all([
		listNewsItems(env.DB, { mode: "featured", limit: 8 }).catch(() => []),
		listPapers(env.DB, { limit: 6 }),
		listEvents(env.DB, 8),
	]);
	if (news.length === 0 && papers.length === 0 && events.length === 0) return null;

	const newsLines = news.map(
		(n) => `${n.titleZh ?? n.rawTitle}（${n.sourceName}）— ${n.summaryZh ?? n.summaryEn ?? ""}`,
	);
	const paperLines = papers.map(
		(p) => `${p.title} — ${p.summaryTwoSentence ?? p.abstract.slice(0, 120)}`,
	);
	const eventLines = events.map((e) => e.title);

	const text = await draftDigest(env, {
		news: newsLines,
		papers: paperLines,
		events: eventLines,
	});
	const source = [...newsLines, ...paperLines, ...eventLines].join("\n");
	const judged = text ? await judgeGrounding(env, text, source) : false;
	const textZhDraft = await draftDigestZh(env, {
		news: newsLines,
		papers: paperLines,
		events: eventLines,
	});
	const judgedZh = textZhDraft ? await judgeGrounding(env, textZhDraft, source) : false;

	const sourceOnly = [
		news.length ? `Top News: ${news.slice(0, 4).map((n) => n.titleEn ?? n.rawTitle).join(" · ")}` : "",
		papers.length ? `Papers: ${papers.slice(0, 3).map((paper) => paper.title).join(" · ")}` : "",
		events.length ? `Activity: ${events.slice(0, 3).map((event) => event.title).join(" · ")}` : "",
	].filter(Boolean).join("\n");
	const sourceOnlyZh = [
		news.length ? `今日精选：${news.slice(0, 4).map((n) => n.titleZh ?? n.rawTitle).join("；")}` : "",
		papers.length ? `前沿论文：${papers.slice(0, 3).map((paper) => paper.title).join("；")}` : "",
	].filter(Boolean).join("\n");
	const generatedAt = new Date().toISOString();
	const edition = new Date(generatedAt);
	const day = generatedAt.slice(0, 10);
	edition.setUTCDate(edition.getUTCDate() - ((edition.getUTCDay() + 6) % 7));
	const week = edition.toISOString().slice(0, 10);
	const stored: StoredDigest = {
		text: judged && text ? text : sourceOnly,
		textZh: judgedZh && textZhDraft ? textZhDraft : (sourceOnlyZh || undefined),
		generatedAt,
		judged: judged || judgedZh,
		period: "daily",
		day,
		week,
	};
	const payload = JSON.stringify(stored);
	await env.CACHE.put(DAILY_PREFIX + day, payload);
	await env.CACHE.put(ARCHIVE_PREFIX + week, payload);
	await env.CACHE.put(KV_KEY, payload);
	return stored;
}

export async function getLatestDigest(env: Env): Promise<StoredDigest | null> {
	const raw = await env.CACHE.get(KV_KEY);
	return raw ? (JSON.parse(raw) as StoredDigest) : null;
}

export async function listDigestEditions(env: Env): Promise<StoredDigest[]> {
	const [{ keys: daily }, { keys: weekly }] = await Promise.all([
		env.CACHE.list({ prefix: DAILY_PREFIX }), env.CACHE.list({ prefix: ARCHIVE_PREFIX }),
	]);
	const names = [...daily, ...weekly].map((key) => key.name).sort().reverse().slice(0, 24);
	const editions = await Promise.all(names.map((name) => env.CACHE.get<StoredDigest>(name, "json")));
	return editions.filter((edition): edition is StoredDigest => !!edition);
}
