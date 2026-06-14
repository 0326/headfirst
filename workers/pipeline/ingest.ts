import { adaptersForBucket } from "../sources";
import type { RawDoc } from "../sources";
import { processRecord } from "./process";

/**
 * Orchestrates a scrape cadence: for each adapter in the bucket, fetch raw docs,
 * archive each to R2 (provenance), normalize to IngestRecords, then enrich +
 * persist each record inline. Adapters that throw degrade gracefully (one
 * failing source never blocks the others).
 */
export async function runIngestion(
	bucket: "hourly" | "daily",
	env: Env,
): Promise<{ source: string; records: number; ok: boolean }[]> {
	const adapters = adaptersForBucket(bucket);
	const summary: { source: string; records: number; ok: boolean }[] = [];

	for (const adapter of adapters) {
		try {
			const raws = await adapter.fetchRaw(env);
			let count = 0;
			for (const raw of raws) {
				const snapshotKey = await archiveSnapshot(env, adapter.key, raw);
				const records = adapter.normalize(raw).map((r) => ({
					...r,
					// stamp the R2 snapshot key onto leaderboard provenance
					...(r.type === "leaderboard"
						? {
								data: {
									...r.data,
									provenance: { ...r.data.provenance, snapshotKey },
								},
							}
						: {}),
				}));
				for (const record of records) {
					if (await processRecord(record, env)) count++;
				}
			}
			await env.CACHE.put(
				`source:lastrun:${adapter.key}`,
				new Date().toISOString(),
			);
			summary.push({ source: adapter.key, records: count, ok: true });
		} catch (err) {
			console.error(`adapter ${adapter.key} failed`, err);
			summary.push({ source: adapter.key, records: 0, ok: false });
		}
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
