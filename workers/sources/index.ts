import type { Benchmark, IngestRecord } from "../../shared/schema";

/**
 * Modular source adapter contract (one module per data source). The pipeline
 * fetches source documents, archives them to R2, then normalizes their records.
 */
export interface RawDoc {
	url: string;
	/** Raw payload to archive in R2 for provenance (JSON string or HTML). */
	body: string;
	fetchedAt: string;
	context?: unknown; // Request metadata needed for normalization; raw body remains intact.
}

export interface SourceAdapter {
	key: string;
	/** "hourly" for cheap/fast sources, "daily" for heavy ones. */
	cadence: "hourly" | "daily";
	benchmarks?: readonly Benchmark[];
	fetchRaw(env: Env): Promise<RawDoc[]>;
	normalize(raw: RawDoc): IngestRecord[];
}

import { hfDatasetsAdapter } from "./hf";
import { arxivAdapter } from "./arxiv";
import { githubAdapter } from "./github";
import { leaderboardAdapters } from "./leaderboards";
import { newsRssAdapter } from "./rss";
import { communityHotAdapter } from "./community";
import { embodiedNewsAdapter } from "./news";

export const ADAPTERS: SourceAdapter[] = [
	embodiedNewsAdapter,
	hfDatasetsAdapter,
	arxivAdapter,
	githubAdapter,
	newsRssAdapter,
	communityHotAdapter,
	...leaderboardAdapters,
];

export function adaptersForBucket(
	bucket: "hourly" | "daily",
): SourceAdapter[] {
	return ADAPTERS.filter((a) => a.cadence === bucket);
}
