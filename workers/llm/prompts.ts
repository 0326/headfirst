import { z } from "zod";
import {
	PaperClassification,
	type Paper,
	type LeaderboardEntry,
} from "../../shared/schema";
import { generateStructured, getProvider } from "./index";

/**
 * Classify a paper: two-sentence summary, embodiment, tasks, benchmarks.
 * Grounded strictly in the title + abstract — the judge later rejects any
 * benchmark/task not supported by the abstract.
 */
export async function classifyPaper(
	env: Env,
	paper: Pick<Paper, "title" | "abstract">,
): Promise<PaperClassification | null> {
	return generateStructured(env, {
		schema: PaperClassification,
		system:
			"You classify robot-learning / embodied-AI papers. Use ONLY the provided title and abstract — never invent benchmarks or tasks not mentioned. Known benchmarks include: LIBERO, SimplerEnv, CALVIN, ManiSkill, RoboArena, RoboChallenge. Embodiment is the robot body (e.g. franka, aloha, humanoid, so100, multi).",
		user: `Title: ${paper.title}\n\nAbstract: ${paper.abstract}\n\nReturn JSON: {"summaryTwoSentence": string (exactly two sentences), "embodiment": string|null, "tasks": string[], "benchmarks": string[] (only ones explicitly named)}`,
	});
}

/**
 * Draft a short weekly digest paragraph from the week's highlights. A separate
 * judge pass gates it before publish.
 */
export async function draftDigest(
	env: Env,
	input: { papers: string[]; events: string[] },
): Promise<string | null> {
	const provider = getProvider(env);
	try {
		const text = await provider.complete({
			system:
				"You write a concise, neutral weekly digest for an embodied-AI scoreboard. 3-4 sentences. Factual, no hype. Only reference the provided items.",
			user: `Papers:\n${input.papers.join("\n")}\n\nEvents:\n${input.events.join("\n")}\n\nWrite the digest paragraph.`,
		});
		return text.trim() || null;
	} catch (err) {
		console.warn("draftDigest failed", err);
		return null;
	}
}

/**
 * Judge an LLM-drafted summary for hallucination against its source text.
 * Returns true only if the LLM judge confirms every claim is supported.
 * Used as the second-pass QC before any summary/digest is published.
 */
export async function judgeGrounding(
	env: Env,
	claim: string,
	source: string,
): Promise<boolean> {
	const Verdict = z.object({ supported: z.boolean() });
	const verdict = await generateStructured(env, {
		schema: Verdict,
		system:
			"You are a strict fact-checking judge. Decide if EVERY claim in the candidate text is supported by the source. If anything is unsupported or exaggerated, return supported=false. Default to false when unsure.",
		user: `Source:\n${source}\n\nCandidate:\n${claim}\n\nReturn {"supported": boolean}`,
	});
	return verdict?.supported ?? false;
}

/**
 * Deterministic guardrail for extracted leaderboard rows: the reported number
 * must literally appear in the verbatim excerpt. No LLM needed — this is the
 * cheap, reliable cross-check that keeps fabricated scores out.
 */
export function numberAppearsInExcerpt(entry: LeaderboardEntry): boolean {
	const excerpt = entry.provenance.verbatimExcerpt;
	const candidates = [entry.score, entry.successRate].filter(
		(n): n is number => n != null,
	);
	if (candidates.length === 0) return true; // rank-only rows have no number to check
	return candidates.some((n) => excerptHasNumber(excerpt, n));
}

function excerptHasNumber(excerpt: string, n: number): boolean {
	const nums = excerpt.match(/\d+(?:\.\d+)?/g) ?? [];
	return nums.some((m) => Math.abs(Number(m) - n) < 0.05);
}
