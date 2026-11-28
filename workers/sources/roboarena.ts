import { z } from "zod";
import type { SourceAdapter } from "./index";
import type { Benchmark, IngestRecord } from "../../shared/schema";
import { resolveCanonicalModel } from "./models";
import { readScores } from "./scores";

const RESULTS_URL = "https://roboarena-api-domain-name.online/api/leaderboard";
const PUBLIC_BOARD = "https://robo-arena.github.io/leaderboard";
const benchmark: Benchmark = {
	key: "roboarena",
	name: "RoboArena",
	kind: "real",
	comparabilityNotes: "Pairwise policy ranking on real DROID robots; rating and success percentage measure different things.",
};
const board = z.object({
	last_updated: z.string().nullish(),
	board: z.array(z.object({
		policy: z.string().min(1),
		score: z.number().finite(),
		num_evals: z.number().int().nonnegative().optional(),
		open_source: z.boolean().optional(),
	})),
});
const displayNames: Record<string, string> = {
	"j2-vla": "Spirit v1.6",
	dreaming_zebra: "DreamZero",
	"cosmos3-nano-policy": "balsomsoc",
	yckmtchl: "Cosmos3-Nano-Policy",
};

export const roboarenaAdapter: SourceAdapter = {
	key: "roboarena",
	cadence: "daily",
	benchmarks: [benchmark],

	async fetchRaw() {
		const res = await fetch(RESULTS_URL, { signal: AbortSignal.timeout(12_000) });
		if (!res.ok) throw new Error(`RoboArena leaderboard HTTP ${res.status}`);
		return [{ url: RESULTS_URL, body: await res.text(), fetchedAt: new Date().toISOString() }];
	},

	normalize(raw): IngestRecord[] {
		const { document, scoreToken } = readScores(raw.body, ["score"]);
		const results = board.parse(document);
		const original = (document as { board: object[] }).board;
		const updatedAt = results.last_updated && Number.isFinite(Date.parse(results.last_updated))
			? results.last_updated : raw.fetchedAt;
		return results.board.slice(0, 25).flatMap((row, index): IngestRecord[] => {
			const mappedName = displayNames[row.policy] ?? row.policy;
			const resolved = resolveCanonicalModel({
				source: "roboarena",
				rawId: mappedName,
				displayName: mappedName,
			});
			const slug = resolved.slug;
			return [{
				type: "model",
				data: {
					slug, name: resolved.name,
					org: resolved.org, family: resolved.family, paperArxivId: resolved.paperArxivId, updatedAt,
					specs: { policy: row.policy, evaluations: row.num_evals ?? null },
				},
			}, {
				type: "leaderboard",
				data: {
					benchmarkKey: benchmark.key, modelSlug: slug, metric: "elo",
					score: row.score, successRate: null, rank: index + 1, evaluatedAt: updatedAt,
					comparabilityFlag: benchmark.comparabilityNotes,
					provenance: {
						sourceKey: "roboarena", url: PUBLIC_BOARD, fetchedAt: raw.fetchedAt,
						verbatimExcerpt: scoreToken(original[index], "score"), confidence: 1, verified: true,
					},
				},
			}];
		});
	},
};
