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
 * Queue consumer: each message is a normalized IngestRecord emitted by a source
 * adapter. We validate against the Zod schema (drop malformed), optionally run
 * LLM enrichment + provenance guardrails, then upsert into D1.
 */
export async function handleQueueBatch(
	batch: MessageBatch<IngestRecord>,
	env: Env,
): Promise<void> {
	for (const msg of batch.messages) {
		try {
			const parsed = IngestRecord.safeParse(msg.body);
			if (!parsed.success) {
				console.warn("dropping malformed ingest record", parsed.error.message);
				msg.ack();
				continue;
			}
			const record = await enrichRecord(parsed.data, env);
			await writeRecord(record, env.DB);
			msg.ack();
		} catch (err) {
			console.error("ingest failed, will retry", err);
			msg.retry();
		}
	}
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
