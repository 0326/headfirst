import { adaptersForBucket } from "../sources";
import type { RawDoc } from "../sources";
import { upsertBenchmark } from "../db";
import { prepareRecord } from "./process";

const RECORDS_PER_BATCH = 20;

interface IngestionReport {
	source: string;
	records: number;
	documents: number;
	normalized: number;
	rejected: number;
	ok: boolean;
	status: "written" | "empty" | "failed";
	error?: { stage: "fetch" | "archive" | "normalize" | "write" | "cache"; message: string };
}

/**
 * Orchestrates a scrape cadence: for each adapter in the bucket, fetch raw docs,
 * archive each to R2 (provenance), normalize to IngestRecords, then enrich +
 * persist each record inline. Adapters that throw degrade gracefully (one
 * failing source never blocks the others).
 */
export async function runIngestion(
	bucket: "hourly" | "daily",
	env: Env,
	source?: string,
): Promise<IngestionReport[]> {
	const adapters = adaptersForBucket(bucket).filter((adapter) => !source || adapter.key === source);
	const summary: IngestionReport[] = [];

	for (const adapter of adapters) {
		const report: IngestionReport = {
			source: adapter.key, records: 0, documents: 0, normalized: 0,
			rejected: 0, ok: false, status: "failed",
		};
		let stage: NonNullable<IngestionReport["error"]>["stage"] = "fetch";
		let registeredBenchmarks = false;
		try {
			const raws = await adapter.fetchRaw(env);
			report.documents = raws.length;
			for (const raw of raws) {
				stage = "archive";
				const snapshotKey = await archiveSnapshot(env, adapter.key, raw);
				stage = "normalize";
				const records = adapter.normalize(raw);
				report.normalized += records.length;
				stage = "write";
				if (!registeredBenchmarks && records.some((record) => record.type === "leaderboard")) {
					for (const benchmark of adapter.benchmarks ?? []) await upsertBenchmark(env.DB, benchmark);
					registeredBenchmarks = true;
				}
				for (let start = 0; start < records.length; start += RECORDS_PER_BATCH) {
					const statements: D1PreparedStatement[] = [];
					let accepted = 0;
					for (const record of records.slice(start, start + RECORDS_PER_BATCH)) {
						const stamped = record.type === "leaderboard"
							? { ...record, data: { ...record.data, provenance: { ...record.data.provenance, snapshotKey } } }
							: record;
						const prepared = await prepareRecord(stamped, env);
						if (prepared) {
							statements.push(...prepared);
							accepted++;
						} else report.rejected++;
					}
					if (statements.length) {
						await env.DB.batch(statements);
						report.records += accepted;
					}
				}
			}
			if (report.normalized > 0 && report.rejected === report.normalized) {
				throw new Error("Every normalized record failed validation");
			}
			stage = "cache";
			await env.CACHE.put(
				`source:lastrun:${adapter.key}`,
				new Date().toISOString(),
			);
			report.ok = true;
			report.status = report.records > 0 ? "written" : "empty";
		} catch (err) {
			console.error(`adapter ${adapter.key} failed`, err);
			report.error = { stage, message: err instanceof Error ? err.message : String(err) };
		}
		summary.push(report);
	}
	return summary;
}

async function archiveSnapshot(
	env: Env,
	sourceKey: string,
	raw: RawDoc,
): Promise<string> {
	const key = `${sourceKey}/${raw.fetchedAt}-${hash(raw.url)}.txt`;
	await env.SNAPSHOTS.put(key, raw.body, {
		httpMetadata: { contentType: "text/plain" },
		customMetadata: { url: raw.url, fetchedAt: raw.fetchedAt },
	});
	return key;
}

function hash(s: string): string {
	let h = 0;
	for (let i = 0; i < s.length; i++) {
		h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
	}
	return (h >>> 0).toString(36);
}
