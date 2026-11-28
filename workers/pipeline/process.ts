import { IngestRecord } from "../../shared/schema";
import {
	prepareDatasetUpsert,
	prepareModelUpsert,
	preparePaperUpsert,
	prepareLeaderboardUpsert,
	prepareEventInsert,
} from "../db";
import { enrichRecord } from "./enrich";

/**
 * Process a single normalized record: validate against the Zod schema (drop
 * malformed), run LLM enrichment + provenance guardrails, then upsert into D1.
 *
 * Returns statements to be committed together by the ingestion pipeline.
 */
export async function prepareRecord(
	raw: unknown,
	env: Env,
): Promise<D1PreparedStatement[] | null> {
	const parsed = IngestRecord.safeParse(raw);
	if (!parsed.success) {
		console.warn("dropping malformed ingest record", parsed.error.message);
		return null;
	}
	const record = await enrichRecord(parsed.data, env);
	return prepareStatements(record, env.DB);
}

function prepareStatements(record: IngestRecord, db: D1Database): D1PreparedStatement[] {
	switch (record.type) {
		case "dataset":
			return [prepareDatasetUpsert(db, record.data)];
		case "paper":
			return [preparePaperUpsert(db, record.data)];
		case "model":
			return [prepareModelUpsert(db, record.data)];
		case "leaderboard":
			return prepareLeaderboardUpsert(db, record.data);
		case "event":
			return [prepareEventInsert(db, record.data)];
	}
}
