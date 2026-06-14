import { IngestRecord } from "../../shared/schema";
import {
	upsertDataset,
	upsertModel,
	upsertPaper,
	upsertLeaderboardEntry,
	insertEvent,
} from "../db";
import { enrichRecord } from "./enrich";

/**
 * Process a single normalized record: validate against the Zod schema (drop
 * malformed), run LLM enrichment + provenance guardrails, then upsert into D1.
 *
 * Called inline by the ingestion run (no message queue — keeps the project
 * deployable on the Workers free plan). Returns true if the record was written.
 */
export async function processRecord(
	raw: unknown,
	env: Env,
): Promise<boolean> {
	const parsed = IngestRecord.safeParse(raw);
	if (!parsed.success) {
		console.warn("dropping malformed ingest record", parsed.error.message);
		return false;
	}
	const record = await enrichRecord(parsed.data, env);
	await writeRecord(record, env.DB);
	return true;
}

async function writeRecord(record: IngestRecord, db: D1Database): Promise<void> {
	switch (record.type) {
		case "dataset":
			return upsertDataset(db, record.data);
		case "paper":
			return upsertPaper(db, record.data);
		case "model":
			return upsertModel(db, record.data);
		case "leaderboard":
			return upsertLeaderboardEntry(db, record.data);
		case "event":
			return insertEvent(db, record.data);
	}
}
