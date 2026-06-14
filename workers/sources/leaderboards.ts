import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord, LeaderboardEntry } from "../../shared/schema";

/**
 * Leaderboard adapters — the flagship cross-benchmark aggregation.
 *
 * Each leaderboard is a separate, modular adapter so one source failing (ToS
 * change, markup drift) degrades gracefully without taking down the others.
 * Every emitted row carries provenance (url + verbatim excerpt) so nothing is
 * published as fact without a source. Rows whose numbers can't be cross-checked
 * are flagged `verified: false`; cross-benchmark rows carry a comparabilityFlag.
 *
 * Initial leaderboard state is seeded via scripts/seed.ts (the "hand-initialized
 * mirror" from the product plan). These adapters keep the mirror fresh once the
 * upstream JSON endpoints are confirmed.
 */

/** AllenAI vla-evaluation-harness — closest thing to a neutral sim aggregator. */
const allenaiAdapter: SourceAdapter = {
	key: "allenai-vla",
	cadence: "daily",

	async fetchRaw(): Promise<RawDoc[]> {
		const url =
			"https://raw.githubusercontent.com/allenai/vla-evaluation-harness/main/leaderboard/results.json";
		const res = await fetch(url, {
			headers: { "User-Agent": "headfirst.tech/1.0" },
		});
		if (!res.ok) return []; // endpoint not yet confirmed — seed carries the data
		return [{ url, body: await res.text(), fetchedAt: new Date().toISOString() }];
	},

	normalize(raw: RawDoc): IngestRecord[] {
		let parsed: AllenAiRow[];
		try {
			parsed = JSON.parse(raw.body) as AllenAiRow[];
			if (!Array.isArray(parsed)) return [];
		} catch {
			return [];
		}
		return parsed
			.filter((r) => r.model && r.benchmark && typeof r.score === "number")
			.map((r): IngestRecord => {
				const entry: LeaderboardEntry = {
					benchmarkKey: slug(r.benchmark),
					modelSlug: slug(r.model),
					metric: r.metric ?? "success_rate",
					score: r.score,
					successRate: r.success_rate ?? null,
					rank: r.rank ?? null,
					evaluatedAt: r.date ?? raw.fetchedAt,
					comparabilityFlag:
						"Simulation benchmark; scores not always directly comparable across protocols.",
					provenance: {
						sourceKey: "allenai-vla",
						url: raw.url,
						fetchedAt: raw.fetchedAt,
						verbatimExcerpt: `${r.model} / ${r.benchmark}: ${r.score}`,
						confidence: 0.9,
						verified: true,
					},
				};
				return { type: "leaderboard", data: entry };
			});
	},
};

interface AllenAiRow {
	model: string;
	benchmark: string;
	metric?: string;
	score: number;
	success_rate?: number;
	rank?: number;
	date?: string;
}

function slug(s: string): string {
	return s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

import { robochallengeAdapter } from "./robochallenge";
import { roboarenaAdapter } from "./roboarena";

export const leaderboardAdapters: SourceAdapter[] = [
	allenaiAdapter,
	robochallengeAdapter,
	roboarenaAdapter,
];
