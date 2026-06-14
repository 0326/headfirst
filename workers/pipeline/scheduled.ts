import { runIngestion } from "./ingest";
import { generateDigest } from "./digest";

/**
 * Cron entry. wrangler.json schedules two crons:
 *   "0 * * * *" (hourly) -> fast sources (github stars/releases)
 *   "0 6 * * *" (daily)  -> heavy sources (HF datasets, arXiv, leaderboards)
 *                           + regenerate the judged weekly digest.
 * We branch on event.cron so each cadence only runs its bucket.
 */
export async function handleScheduled(
	event: ScheduledController,
	env: Env,
): Promise<void> {
	const bucket = event.cron === "0 * * * *" ? "hourly" : "daily";
	await runIngestion(bucket, env);
	if (bucket === "daily") {
		// Enrichment runs async via the queue; the digest reads whatever is
		// currently in D1, so a slightly-stale draft is acceptable here.
		await generateDigest(env).catch((err) =>
			console.error("digest generation failed", err),
		);
	}
}
