import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord, LeaderboardEntry } from "../../shared/schema";

/**
 * RoboArena — crowd-sourced real-world pairwise robot-policy comparisons on
 * DROID ("Chatbot Arena for robots"). Reports Elo-style rankings rather than
 * success rates. Defensive adapter; returns [] on unrecognized shape.
 */
const RESULTS_URL = "https://robo-arena.github.io/data/leaderboard.json";

export const roboarenaAdapter: SourceAdapter = {
	key: "roboarena",
	cadence: "daily",

	async fetchRaw(): Promise<RawDoc[]> {
		try {
			const res = await fetch(RESULTS_URL, {
				headers: { "User-Agent": "headfirst.tech/1.0" },
			});
			if (!res.ok) return [];
			return [{ url: RESULTS_URL, body: await res.text(), fetchedAt: new Date().toISOString() }];
		} catch {
			return [];
		}
	},

	normalize(raw: RawDoc): IngestRecord[] {
		let rows: RoboArenaRow[];
		try {
			const parsed = JSON.parse(raw.body);
			rows = Array.isArray(parsed) ? parsed : (parsed.leaderboard ?? []);
		} catch {
			return [];
		}
		return rows
			.filter((r) => r.model && r.elo != null)
			.map((r): IngestRecord => {
				const entry: LeaderboardEntry = {
					benchmarkKey: "roboarena",
					modelSlug: slug(r.model),
					metric: "elo",
					score: r.elo ?? null,
					successRate: null,
					rank: r.rank ?? null,
					evaluatedAt: r.date ?? raw.fetchedAt,
					comparabilityFlag:
						"Real-world Elo from pairwise battles; not comparable to success-rate benchmarks.",
					provenance: {
						sourceKey: "roboarena",
						url: raw.url,
						fetchedAt: raw.fetchedAt,
						verbatimExcerpt: `${r.model} Elo ${r.elo}`,
						confidence: 0.85,
						verified: true,
					},
				};
				return { type: "leaderboard", data: entry };
			});
	},
};

interface RoboArenaRow {
	model: string;
	elo?: number;
	rank?: number;
	date?: string;
}

function slug(s: string): string {
	return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
