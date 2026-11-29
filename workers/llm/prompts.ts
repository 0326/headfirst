import { z } from "zod";
import {
	PaperClassification,
	ResultExtraction,
	type Benchmark,
	type LeaderboardEntry,
	type Model,
	type Paper,
} from "../../shared/schema";
import { resolveCanonicalModel } from "../sources/models";
import { generateStructured, getProvider, type LlmEnv } from "./index";

export interface KnownBenchmarkSpec {
	benchmark: Benchmark;
	metric: "success_rate" | "avg_len" | "elo";
}

export const KNOWN_BENCHMARKS: Record<string, KnownBenchmarkSpec> = {
	libero: {
		metric: "success_rate",
		benchmark: {
			key: "libero",
			name: "LIBERO",
			kind: "sim",
			comparabilityNotes: "Standard four-suite average (spatial, object, goal, 10).",
		},
	},
	calvin: {
		metric: "avg_len",
		benchmark: {
			key: "calvin",
			name: "CALVIN",
			kind: "sim",
			comparabilityNotes: "ABC→D split. The score is average completed subtasks out of five.",
		},
	},
	maniskill2: {
		metric: "success_rate",
		benchmark: {
			key: "maniskill2",
			name: "ManiSkill2",
			kind: "sim",
			comparabilityNotes: "Success rate for the standard ManiSkill2 aggregate.",
		},
	},
	"simpler-env-google-robot-vm": {
		metric: "success_rate",
		benchmark: {
			key: "simpler-env-google-robot-vm",
			name: "SimplerEnv · Google Robot VM",
			kind: "sim",
			comparabilityNotes: "Success rate for this robot and environment suite.",
		},
	},
	"simpler-env-google-robot-va": {
		metric: "success_rate",
		benchmark: {
			key: "simpler-env-google-robot-va",
			name: "SimplerEnv · Google Robot VA",
			kind: "sim",
			comparabilityNotes: "Success rate for this robot and environment suite.",
		},
	},
	"simpler-env-widowx-vm": {
		metric: "success_rate",
		benchmark: {
			key: "simpler-env-widowx-vm",
			name: "SimplerEnv · WidowX VM",
			kind: "sim",
			comparabilityNotes: "Success rate for this robot and environment suite.",
		},
	},
	robochallenge: {
		metric: "success_rate",
		benchmark: {
			key: "robochallenge",
			name: "RoboChallenge Table30",
			kind: "real",
			comparabilityNotes: "Original Table30 protocol. V2 uses a different set of tasks and scoring.",
		},
	},
	"robochallenge-table30-v2": {
		metric: "success_rate",
		benchmark: {
			key: "robochallenge-table30-v2",
			name: "RoboChallenge Table30 V2",
			kind: "real",
			comparabilityNotes: "Table30 V2 uses an updated set of tasks, robots and scoring protocol.",
		},
	},
	roboarena: {
		metric: "elo",
		benchmark: {
			key: "roboarena",
			name: "RoboArena",
			kind: "real",
			comparabilityNotes: "Pairwise policy ranking on real DROID robots; rating and success percentage measure different things.",
		},
	},
};

const BENCHMARK_ALIASES: Record<string, string> = {
	libero: "libero",
	calvin: "calvin",
	maniskill: "maniskill2",
	maniskill2: "maniskill2",
	"simpler-env-google-robot-vm": "simpler-env-google-robot-vm",
	"simpler-env-google-robot-va": "simpler-env-google-robot-va",
	"simpler-env-widowx-vm": "simpler-env-widowx-vm",
	robochallenge: "robochallenge",
	"robochallenge-table30": "robochallenge",
	"robochallenge-table30-v2": "robochallenge-table30-v2",
	roboarena: "roboarena",
};

function resolveKnownBenchmarkKey(rawKey: string): string | null {
	const normalized = rawKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
	return BENCHMARK_ALIASES[normalized] ?? null;
}

/**
 * Classify a paper: two-sentence summary, embodiment, tasks, benchmarks.
 * Grounded strictly in the title + abstract — the judge later rejects any
 * benchmark/task not supported by the abstract.
 */
export async function classifyPaper(
	env: LlmEnv,
	paper: Pick<Paper, "title" | "abstract">,
): Promise<PaperClassification | null> {
	return generateStructured(env, {
		schema: PaperClassification,
		system:
			"You classify robot-learning / embodied-AI papers. Use ONLY the provided title and abstract — never invent benchmarks or tasks not mentioned. Known benchmarks include: LIBERO, SimplerEnv, CALVIN, ManiSkill, RoboArena, RoboChallenge. Embodiment is the robot body (e.g. franka, aloha, humanoid, so100, multi).",
		user: `Title: ${paper.title}\n\nAbstract: ${paper.abstract}\n\nReturn JSON: {"summaryTwoSentence": string (exactly two sentences), "embodiment": string|null, "tasks": string[], "benchmarks": string[] (only ones explicitly named)}`,
	});
}

export interface ExtractedPaperResult {
	benchmark: Benchmark;
	model: Model;
	entry: LeaderboardEntry;
}

/**
 * Extract quantitative benchmark results reported in a paper's title/abstract.
 * Enforces strict grounding: exact known benchmark key, numeric range check,
 * verbatim excerpt substring check, and numeric presence check. All rows are
 * marked `verified: false` until confirmed by an official leaderboard source.
 */
export async function extractPaperResults(
	env: LlmEnv,
	paper: Pick<Paper, "arxivId" | "title" | "abstract" | "publishedAt">,
): Promise<ExtractedPaperResult[]> {
	const extracted = await generateStructured(env, {
		schema: ResultExtraction,
		system:
			"You extract quantitative robot-policy benchmark results ONLY when explicitly stated in the title or abstract. Allowed benchmarkKey values: libero, calvin, maniskill2, simpler-env-google-robot-vm, simpler-env-google-robot-va, simpler-env-widowx-vm, robochallenge, robochallenge-table30-v2, roboarena. verbatimExcerpt MUST be an exact verbatim substring from the input text containing the reported number. If no explicit numeric benchmark result is stated, return {\"rows\":[]}.",
		user: `Title: ${paper.title}\n\nAbstract: ${paper.abstract}\n\nReturn JSON: {"rows":[{"modelSlug":string,"benchmarkKey":string,"metric":string,"score":number|null,"successRate":number|null,"verbatimExcerpt":string,"confidence":number}]}`,
	});
	if (!extracted) return [];

	const sourceText = `${paper.title} ${paper.abstract}`;
	const fetchedAt = new Date().toISOString();
	const evaluatedAt = paper.publishedAt.slice(0, 10);
	const url = `https://arxiv.org/abs/${paper.arxivId}`;
	const seen = new Set<string>();
	const results: ExtractedPaperResult[] = [];

	for (const row of extracted.rows) {
		const benchKey = resolveKnownBenchmarkKey(row.benchmarkKey);
		if (!benchKey) continue;
		const spec = KNOWN_BENCHMARKS[benchKey];
		if (!spec) continue;

		let score: number | null = null;
		let successRate: number | null = null;
		if (spec.metric === "success_rate") {
			const candidate = row.successRate ?? (row.metric === "success_rate" ? row.score : null);
			if (candidate == null || !Number.isFinite(candidate) || candidate < 0 || candidate > 100) {
				continue;
			}
			successRate = candidate;
		} else if (spec.metric === "avg_len") {
			const candidate = row.score;
			if (candidate == null || !Number.isFinite(candidate) || candidate < 0 || candidate > 5) {
				continue;
			}
			score = candidate;
		} else {
			const candidate = row.score;
			if (candidate == null || !Number.isFinite(candidate)) {
				continue;
			}
			score = candidate;
		}

		if (!excerptAppearsInSource(row.verbatimExcerpt, sourceText)) {
			continue;
		}

		const resolved = resolveCanonicalModel({
			source: "arxiv",
			rawId: row.modelSlug,
			displayName: row.modelSlug,
			paperArxivId: paper.arxivId,
		});
		if (!resolved.slug) continue;

		const dedupeKey = `${spec.benchmark.key}:${resolved.slug}:${spec.metric}`;
		if (seen.has(dedupeKey)) continue;

		const entry: LeaderboardEntry = {
			benchmarkKey: spec.benchmark.key,
			modelSlug: resolved.slug,
			metric: spec.metric,
			score,
			successRate,
			rank: null,
			evaluatedAt,
			comparabilityFlag: "Extracted from arXiv abstract — unverified pending official benchmark confirmation.",
			provenance: {
				sourceKey: "arxiv-vla",
				url,
				fetchedAt,
				verbatimExcerpt: row.verbatimExcerpt.trim(),
				confidence: Math.min(row.confidence, 0.7),
				verified: false,
			},
		};
		if (!numberAppearsInExcerpt(entry)) {
			continue;
		}

		seen.add(dedupeKey);
		results.push({
			benchmark: spec.benchmark,
			model: {
				slug: resolved.slug,
				name: resolved.name,
				family: resolved.family,
				org: resolved.org,
				paperArxivId: resolved.paperArxivId,
				specs: { source: url },
				updatedAt: evaluatedAt,
			},
			entry,
		});
	}

	return results;
}

/**
 * Draft a short weekly digest paragraph from the week's highlights. A separate
 * judge pass gates it before publish.
 */
export async function draftDigest(
	env: LlmEnv,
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

export async function draftDigestZh(env: LlmEnv, input: { papers: string[]; events: string[] }): Promise<string | null> {
	const provider = getProvider(env);
	try {
		const text = await provider.complete({
			system: "你是具身智能行业编辑。只根据给定来源写简洁、中性、事实准确的中文每日简报，3到4句，不添加来源中没有的数字或判断。",
			user: `论文:\n${input.papers.join("\n")}\n\n动态:\n${input.events.join("\n")}\n\n写中文简报。`,
		});
		return text.trim() || null;
	} catch (err) { console.warn("draftDigestZh failed", err); return null; }
}

/**
 * Judge an LLM-drafted summary for hallucination against its source text.
 * Returns true only if the LLM judge confirms every claim is supported.
 * Used as the second-pass QC before any summary/digest is published.
 */
export async function judgeGrounding(
	env: LlmEnv,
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
 * Verify that an LLM-cited verbatim excerpt actually appears in the source
 * text after collapsing whitespace.
 */
export function excerptAppearsInSource(excerpt: string, source: string): boolean {
	const cleanExcerpt = excerpt.replace(/\s+/g, " ").trim().toLowerCase();
	if (cleanExcerpt.length < 4) return false;
	const cleanSource = source.replace(/\s+/g, " ").trim().toLowerCase();
	return cleanSource.includes(cleanExcerpt);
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
