import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord, LeaderboardEntry } from "../../shared/schema";

/**
 * RoboChallenge (Dexmal + Hugging Face) — real-robot Table30 suite.
 * Defensive adapter: fetches the public results endpoint and parses JSON if the
 * shape is recognized, otherwise returns [] so the hand-initialized mirror
 * (scripts/seed.sql) stands. Confirm the endpoint before relying on live data.
 */
const RESULTS_URL = "https://robochallenge.ai/api/leaderboard";

export const robochallengeAdapter: SourceAdapter = {
	key: "robochallenge",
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
		let rows: RoboChallengeRow[];
		try {
			const parsed = JSON.parse(raw.body);
			rows = Array.isArray(parsed) ? parsed : (parsed.entries ?? []);
		} catch {
			return [];
		}
		return rows
			.filter((r) => r.model && (r.success_rate != null || r.score != null))
			.map((r): IngestRecord => {
				const entry: LeaderboardEntry = {
					benchmarkKey: "robochallenge",
					modelSlug: slug(r.model),
					metric: "success_rate",
					score: r.score ?? null,
					successRate: r.success_rate ?? null,
					rank: r.rank ?? null,
					evaluatedAt: r.date ?? raw.fetchedAt,
					comparabilityFlag:
						"Real-robot Table30; not comparable to simulation scores.",
					provenance: {
						sourceKey: "robochallenge",
						url: raw.url,
						fetchedAt: raw.fetchedAt,
						verbatimExcerpt: `${r.model}: ${r.success_rate ?? r.score}`,
						confidence: 0.9,
						verified: true,
					},
				};
				return { type: "leaderboard", data: entry };
			});
	},
};

interface RoboChallengeRow {
	model: string;
	success_rate?: number;
	score?: number;
	rank?: number;
	date?: string;
}

function slug(s: string): string {
	return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
