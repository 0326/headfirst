import type { IngestRecord } from "../../shared/schema";

/**
 * LLM enrichment + provenance guardrails.
 *
 * Phase 0/1: pass-through (records already normalized by adapters).
 * Phase 2 wires in the LLM provider to classify papers (two-sentence summary,
 * embodiment, tasks, benchmarks) and to run the judge QC on extracted rows.
 * See workers/pipeline/judge.ts and workers/llm/.
 */
export async function enrichRecord(
	record: IngestRecord,
	_env: Env,
): Promise<IngestRecord> {
	return record;
}
