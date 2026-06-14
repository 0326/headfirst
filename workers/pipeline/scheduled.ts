import { runIngestion } from "./ingest";

/**
 * Cron entry. wrangler.json schedules two crons:
 *   "0 * * * *" (hourly) -> fast sources (github stars/releases)
 *   "0 6 * * *" (daily)  -> heavy sources (HF datasets, arXiv, leaderboards)
 * We branch on event.cron so each cadence only runs its bucket.
 */
export async function handleScheduled(
	event: ScheduledController,
	env: Env,
): Promise<void> {
	const bucket = event.cron === "0 * * * *" ? "hourly" : "daily";
	await runIngestion(bucket, env);
}
