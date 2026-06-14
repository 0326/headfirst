import type { IngestRecord } from "../../shared/schema";

/**
 * Modular source adapter contract (one module per data source). The pipeline
 * treats every source identically: fetchRaw -> snapshot to R2 -> normalize ->
 * enqueue. Adding a source = adding a module here and registering it below.
 * Designed so a Claude Code agent can extend ingestion without touching the core.
 */
export interface RawDoc {
	url: string;
	/** Raw payload to archive in R2 for provenance (JSON string or HTML). */
	body: string;
	fetchedAt: string;
}

export interface SourceAdapter {
	key: string;
	/** "hourly" for cheap/fast sources, "daily" for heavy ones. */
	cadence: "hourly" | "daily";
	fetchRaw(env: Env): Promise<RawDoc[]>;
	normalize(raw: RawDoc): IngestRecord[];
}

import { hfDatasetsAdapter } from "./hf";
import { arxivAdapter } from "./arxiv";
import { githubAdapter } from "./github";
import { leaderboardAdapters } from "./leaderboards";

export const ADAPTERS: SourceAdapter[] = [
	hfDatasetsAdapter,
	arxivAdapter,
	githubAdapter,
	...leaderboardAdapters,
];

export function adaptersForBucket(
	bucket: "hourly" | "daily",
): SourceAdapter[] {
	return ADAPTERS.filter((a) => a.cadence === bucket);
}
