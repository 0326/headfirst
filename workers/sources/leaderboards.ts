import { z } from "zod";
import type { SourceAdapter } from "./index";
import type { Benchmark, IngestRecord } from "../../shared/schema";
import { robochallengeAdapter } from "./robochallenge";
import { roboarenaAdapter } from "./roboarena";
import { resolveCanonicalModel } from "./models";
import { readScores } from "./scores";

// GitHub serves the content of this Git LFS file from media.githubusercontent.com.
const ALLENAI_DATA = "https://media.githubusercontent.com/media/allenai/vla-evaluation-harness/main/leaderboard/data/leaderboard.json";
const ALLENAI_BOARD = "https://allenai.github.io/vla-evaluation-harness/leaderboard/";
const RESULTS_PER_BOARD = 10;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const documentSchema = z.object({ last_updated: date, results: z.array(z.unknown()) });
const resultSchema = z.object({
	model: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/i),
	display_name: z.string().min(1),
	benchmark: z.string(),
	overall_score: z.number().nullish(),
	date_added: date,
	model_paper: z.string().url().nullish(),
	suite_scores: z.record(z.number()).optional(),
});
type SimulationBoard = {
	upstream: string;
	suite?: string;
	metric: "success_rate" | "avg_len";
	benchmark: Benchmark;
};

const simulationBoards: SimulationBoard[] = [
	{ upstream: "libero", metric: "success_rate", benchmark: {
		key: "libero", name: "LIBERO", kind: "sim",
		comparabilityNotes: "Standard four-suite average (spatial, object, goal, 10).",
	} },
	{ upstream: "calvin", metric: "avg_len", benchmark: {
		key: "calvin", name: "CALVIN", kind: "sim",
		comparabilityNotes: "ABC→D split. The score is average completed subtasks out of five.",
	} },
	{ upstream: "maniskill2", metric: "success_rate", benchmark: {
		key: "maniskill2", name: "ManiSkill2", kind: "sim",
		comparabilityNotes: "Success rate for the standard ManiSkill2 aggregate.",
	} },
	...[["google_robot_vm", "Google Robot VM"], ["google_robot_va", "Google Robot VA"], ["widowx_vm", "WidowX VM"]].map(
		([suite, label]): SimulationBoard => ({
			upstream: "simpler_env", suite, metric: "success_rate", benchmark: {
				key: `simpler-env-${suite.replaceAll("_", "-")}`, name: `SimplerEnv · ${label}`, kind: "sim",
				comparabilityNotes: "Success rate for this robot and environment suite.",
			},
		}),
	),
];
const scoreFields = ["overall_score", ...simulationBoards.flatMap((board) => board.suite ? [board.suite] : [])];

export const allenaiAdapter: SourceAdapter = {
	key: "allenai-vla",
	cadence: "daily",
	benchmarks: simulationBoards.map((board) => board.benchmark),

	async fetchRaw() {
		const res = await fetch(ALLENAI_DATA, {
			headers: { "User-Agent": "headfirst.tech/1.0 (+https://headfirst.tech)" },
			signal: AbortSignal.timeout(18_000),
		});
		if (!res.ok) throw new Error(`AllenAI leaderboard HTTP ${res.status}`);
		return [{ url: ALLENAI_DATA, body: await res.text(), fetchedAt: new Date().toISOString() }];
	},

	normalize(raw): IngestRecord[] {
		const { document, scoreToken } = readScores(raw.body, scoreFields);
		const { results } = documentSchema.parse(document);
		const eligible = results.flatMap((item) => {
			const parsed = resultSchema.safeParse(item);
			if (!parsed.success) return [];
			return [{ row: parsed.data, original: item as { suite_scores?: object } }];
		}).sort((a, b) => b.row.date_added.localeCompare(a.row.date_added));
		const models = new Map<string, IngestRecord>();
		const entries: IngestRecord[] = [];
		for (const { upstream, suite, metric, benchmark } of simulationBoards) {
			const selected = new Set<string>();
			for (const { row, original } of eligible) {
				if (row.benchmark !== upstream) continue;
				const value = suite ? row.suite_scores?.[suite] : row.overall_score;
				if (value == null || value < 0 || value > (metric === "avg_len" ? 5 : 100)) continue;
				const paperId = row.model_paper?.match(/^https?:\/\/arxiv\.org\/abs\/([^?#]+)$/)?.[1];
				const resolved = resolveCanonicalModel({
					source: "allenai",
					rawId: row.model,
					displayName: row.display_name,
					paperArxivId: paperId ?? null,
				});
				const modelSlug = resolved.slug;
				if (selected.has(modelSlug)) continue;
				const excerpt = suite && original.suite_scores
					? scoreToken(original.suite_scores, suite)
					: scoreToken(original, "overall_score");
				selected.add(modelSlug);
				if (!models.has(modelSlug)) {
					models.set(modelSlug, {
						type: "model",
						data: {
							slug: modelSlug, name: resolved.name, family: resolved.family, org: resolved.org,
							paperArxivId: resolved.paperArxivId, specs: { source: ALLENAI_BOARD }, updatedAt: row.date_added,
						},
					});
				}
				entries.push({
					type: "leaderboard",
					data: {
						benchmarkKey: benchmark.key, modelSlug, metric,
						score: metric === "avg_len" ? value : null,
						successRate: metric === "success_rate" ? value : null,
						rank: null, evaluatedAt: row.date_added,
						comparabilityFlag: `${benchmark.comparabilityNotes} The date is when AllenAI added the result.`,
						provenance: {
							sourceKey: "allenai-vla", url: ALLENAI_BOARD, fetchedAt: raw.fetchedAt,
							verbatimExcerpt: excerpt, confidence: 0.9, verified: true,
						},
					},
				});
				if (selected.size === RESULTS_PER_BOARD) break;
			}
		}
		return [...models.values(), ...entries];
	},
};

export const leaderboardAdapters: SourceAdapter[] = [allenaiAdapter, robochallengeAdapter, roboarenaAdapter];
