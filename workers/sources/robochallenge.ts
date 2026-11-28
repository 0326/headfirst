import { z } from "zod";
import type { SourceAdapter } from "./index";
import type { Benchmark, IngestRecord } from "../../shared/schema";
import { resolveCanonicalModel } from "./models";
import { readScores } from "./scores";

const PUBLIC_BOARD = "https://robochallenge.ai/challenges";
const boardSource: { url: string; benchmark: Benchmark }[] = [
	{
		url: "https://robochallenge.ai/api/v2/leaderboard/leaderboard_table30_v2.json",
		benchmark: { key: "robochallenge-table30-v2", name: "RoboChallenge Table30 V2", kind: "real", comparabilityNotes: "Table30 V2 uses an updated set of tasks, robots and scoring protocol." },
	},
	{
		url: "https://robochallenge.ai/api/v1/leaderboard/leaderboard_all.json",
		benchmark: { key: "robochallenge", name: "RoboChallenge Table30", kind: "real", comparabilityNotes: "Original Table30 protocol. V2 uses a different set of tasks and scoring." },
	},
];
const rowSchema = z.array(z.object({
	display_name: z.string().min(1),
	user_name: z.string().min(1),
	score: z.number().finite(),
	success_ratio: z.number().min(0).max(100),
	model_type: z.string().nullish(),
	last_running_end_time: z.string().nullish(),
}));

export const robochallengeAdapter: SourceAdapter = {
	key: "robochallenge",
	cadence: "daily",
	benchmarks: boardSource.map((source) => source.benchmark),

	async fetchRaw() {
		return Promise.all(boardSource.map(async ({ url }) => {
			const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
			if (!res.ok) throw new Error(`RoboChallenge leaderboard HTTP ${res.status}: ${new URL(url).pathname}`);
			return { url, body: await res.text(), fetchedAt: new Date().toISOString() };
		}));
	},

	normalize(raw): IngestRecord[] {
		const source = boardSource.find(({ url }) => raw.url === url);
		if (!source) throw new Error("Unrecognized RoboChallenge protocol");
		const { document, scoreToken } = readScores(raw.body, ["score"]);
		const original = document as object[];
		const results = rowSchema.parse(document)
			.map((row, index) => ({ row, index, rate: row.success_ratio <= 1 ? row.success_ratio * 100 : row.success_ratio }))
			.sort((a, b) => b.rate - a.rate || b.row.score - a.row.score);
		return results.slice(0, 100).flatMap(({ row, index, rate }, rank): IngestRecord[] => {
			const resolved = resolveCanonicalModel({
				source: "robochallenge",
				rawId: `${row.user_name}/${row.display_name}`,
				displayName: row.display_name,
				org: row.user_name,
				family: row.model_type ?? null,
			});
			// The official API omits the evaluation date for older Table30 entries.
			const evaluatedAt = row.last_running_end_time?.slice(0, 10) || raw.fetchedAt;
			return [{
				type: "model",
				data: {
					slug: resolved.slug, name: resolved.name, org: resolved.org, family: resolved.family,
					paperArxivId: resolved.paperArxivId, specs: {}, updatedAt: evaluatedAt,
				},
			}, {
				type: "leaderboard",
				data: {
					benchmarkKey: source.benchmark.key, modelSlug: resolved.slug, metric: "success_rate",
					score: row.score, successRate: Math.round(rate * 100) / 100,
					rank: rank + 1, evaluatedAt,
					comparabilityFlag: source.benchmark.comparabilityNotes,
					provenance: {
						sourceKey: "robochallenge", url: PUBLIC_BOARD, fetchedAt: raw.fetchedAt,
						verbatimExcerpt: scoreToken(original[index], "score"), confidence: 1, verified: true,
					},
				},
			}];
		});
	},
};
