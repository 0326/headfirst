import { runIngestion } from "./ingest";
import { generateDigest } from "./digest";
import { enrichPendingNews } from "./news";
import { notifyDailyBriefing } from "./notify";
import { submitIndexNow, type IndexNowEnv } from "./indexnow";
import { submitBaiduPush, type BaiduPushEnv } from "./baidu";
import { pruneOldTelemetryDedup } from "./telemetry";
import { runDailyBayesianSourceTuning } from "./tuner";
import { runSourceDiscoveryRadar } from "./radar";
import { listNewsItems } from "../db";

/**
 * Cron entry. wrangler.json schedules two crons:
 *   "0 * * * *" (hourly) -> embodied news feeds + fast sources + batch AI editorial enrichment
 *   "0 6 * * *" (daily)  -> heavy sources (HF datasets, arXiv, leaderboards)
 *                           + enrich pending news + Bayesian source tuning + Source Discovery Radar
 *                           + regenerate daily briefing + optional webhook push.
 */
export async function handleScheduled(
	event: ScheduledController,
	env: Env,
): Promise<void> {
	const bucket = event.cron === "0 * * * *" ? "hourly" : "daily";
	const summary = await runIngestion(bucket, env);
	const newsEnrich = await enrichPendingNews(env, bucket === "hourly" ? 15 : 24).catch((err) => {
		console.error("news enrichment failed", err);
		return null;
	});
	console.info({ event: "ingestion.completed", bucket, summary, newsEnrich });
	if (bucket === "daily") {
		await pruneOldTelemetryDedup(env.DB).catch((err) =>
			console.warn("telemetry dedup prune failed", err),
		);
		const [tuning, radar] = await Promise.all([
			runDailyBayesianSourceTuning(env.DB).catch((err) => {
				console.error("bayesian source tuning failed", err);
				return null;
			}),
			runSourceDiscoveryRadar(env.DB).catch((err) => {
				console.error("source discovery radar failed", err);
				return null;
			}),
		]);
		console.info({ event: "intelligence.loop.completed", tuning, radar });
		await generateDigest(env).catch((err) =>
			console.error("digest generation failed", err),
		);
		await notifyDailyBriefing(env).catch((err) =>
			console.error("daily webhook notify failed", err),
		);
	}
	if ((newsEnrich?.featured ?? 0) > 0 || bucket === "daily") {
		const latest = await listNewsItems(env.DB, { mode: "featured", limit: 10 }).catch(() => []);
		const paths = [
			"/",
			"/hot",
			"/digest",
			"/topics",
			...latest.map((item) => `/news/${item.urlHash}`),
		];
		await Promise.all([
			submitIndexNow(env as unknown as IndexNowEnv, paths).catch((err) =>
				console.warn("indexnow ping failed", err),
			),
			submitBaiduPush(env as unknown as BaiduPushEnv, paths, bucket === "daily" ? 10 : 5).catch(
				(err) => console.warn("baidu push failed", err),
			),
		]);
	}
}
