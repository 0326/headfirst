import { IngestRecord } from "../../shared/schema";
import {
	prepareBenchmarkUpsert,
	prepareDatasetUpsert,
	prepareModelUpsert,
	preparePaperUpsert,
	prepareLeaderboardUpsert,
	prepareEventInsert,
	prepareNewsUpsert,
} from "../db";
import { extractPaperResults } from "../llm/prompts";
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
	const wasUnclassified = parsed.data.type === "paper" && !parsed.data.data.classifiedAt;
	const record = await enrichRecord(parsed.data, env);
	const statements = prepareStatements(record, env.DB);

	if (
		wasUnclassified &&
		record.type === "paper" &&
		record.data.classifiedAt &&
		record.data.benchmarks.length > 0
	) {
		try {
			const extracted = await extractPaperResults(env, record.data);
			for (const item of extracted) {
				statements.push(
					prepareBenchmarkUpsert(env.DB, item.benchmark),
					prepareModelUpsert(env.DB, item.model),
					...prepareLeaderboardUpsert(env.DB, item.entry),
				);
			}
		} catch (err) {
			console.warn("paper result extraction failed", record.data.arxivId, err);
		}
	}

	return statements;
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
		case "news":
			return [prepareNewsUpsert(db, record.data)];
	}
}
