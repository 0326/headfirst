import { listEvents, listPapers } from "../db";
import { draftDigest, judgeGrounding } from "../llm/prompts";

export interface StoredDigest {
	text: string;
	generatedAt: string;
	judged: boolean;
}

const KV_KEY = "digest:latest";

/**
 * Draft the weekly digest, then gate it with a second LLM pass (judge) that
 * checks every claim is supported by the source items. Only a judged-true draft
 * is published to KV; otherwise the previous digest stands.
 */
export async function generateDigest(env: Env): Promise<StoredDigest | null> {
	const [papers, events] = await Promise.all([
		listPapers(env.DB, { limit: 6 }),
		listEvents(env.DB, 8),
	]);
	if (papers.length === 0 && events.length === 0) return null;

	const paperLines = papers.map(
		(p) => `${p.title} — ${p.summaryTwoSentence ?? p.abstract.slice(0, 120)}`,
	);
	const eventLines = events.map((e) => e.title);

	const text = await draftDigest(env, {
		papers: paperLines,
		events: eventLines,
	});
	if (!text) return null;

	const source = [...paperLines, ...eventLines].join("\n");
	const judged = await judgeGrounding(env, text, source);

	const stored: StoredDigest = {
		text,
		generatedAt: new Date().toISOString(),
		judged,
	};
	// Only publish if the judge confirmed grounding.
	if (judged) {
		await env.CACHE.put(KV_KEY, JSON.stringify(stored));
	}
	return stored;
}

export async function getLatestDigest(env: Env): Promise<StoredDigest | null> {
	const raw = await env.CACHE.get(KV_KEY);
	return raw ? (JSON.parse(raw) as StoredDigest) : null;
}
