import { TIER_THRESHOLDS, type NewsCategory, type SourceTier } from "../../shared/schema";
import { EMBODIED_NEWS_FEEDS, type EmbodiedFeedSpec } from "../sources/news";
import type { NewsSlot } from "./telemetry";

export type SourceStatus = "active" | "throttled" | "paused";

export interface SourceRegistryRow {
	sourceKey: string;
	sourceName: string;
	feedUrl: string;
	sourceTier: SourceTier;
	defaultCategory: NewsCategory;
	requireKeyword: boolean;
	useItemSource: boolean;
	fetchLimit: number;
	isDynamic: boolean;
	status: SourceStatus;
	qualityScore: number;
	thresholdDelta: number;
	effectiveThreshold: number;
	lockedByAdmin: boolean;
	sampleCount30d: number;
	featuredRate30d: number;
	consecutiveFails: number;
	lastFetchAt: string | null;
	lastFetchStatus: string | null;
	updatedAt: string;
}

/** Prior mean quality score per tier (used for Bayesian shrinkage when sample count is small). */
export const TIER_PRIOR_MEAN: Record<SourceTier, number> = {
	T1: 78,
	T1_5: 73,
	T2: 67,
};

/** Prior pseudocount m=12: low-frequency sources stay anchored near their tier prior. */
export const BAYESIAN_PRIOR_STRENGTH = 12;

/** Expected baseline CTR per UI slot for position-bias normalization. */
export const SLOT_EXPECTED_CTR: Record<NewsSlot, number> = {
	spotlight_lead: 0.085,
	spotlight_runnerup: 0.045,
	stream_top5: 0.03,
	stream_rest: 0.014,
	hot_lead: 0.07,
	hot_rest: 0.025,
	topic: 0.025,
	detail: 0.06,
};

export interface SourceObservation {
	aiScore: number;
	isFeatured: boolean;
	ageDays: number;
	/** Position-normalized engagement lift in [0, 100], or null when impressions are insufficient. */
	engagementScore: number | null;
}

/**
 * Compute position-normalized engagement score in `[0, 100]` for an article.
 * Returns `null` when impressions < 5 so unexposed items never penalize a source.
 */
export function computePositionNormalizedEngagement(
	slots: Array<{ slot: NewsSlot; impressions: number; uniqueClicks: number }>,
): number | null {
	let totalImp = 0;
	let expectedClicks = 0;
	let actualClicks = 0;
	for (const s of slots) {
		if (s.impressions <= 0) continue;
		const expCtr = SLOT_EXPECTED_CTR[s.slot] ?? 0.02;
		totalImp += s.impressions;
		expectedClicks += s.impressions * expCtr;
		actualClicks += s.uniqueClicks;
	}
	if (totalImp < 5) return null;
	// Smoothed lift ratio centered at 1.0 (50 = meets slot expectation, >50 = beats slot expectation)
	const lift = (actualClicks + 0.5) / (expectedClicks + 0.5);
	return Math.max(20, Math.min(98, Math.round(50 + 28 * Math.log2(Math.max(0.25, lift)))));
}

/**
 * Pure mathematical core of the Bayesian Self-Tuning Engine:
 * - Exponential time decay (half-life = 14 days) smooths out weekend lulls & transient spikes.
 * - Progressive engagement activation: human clicks scale from 0% -> 30% weight only as global 14d clicks approach 150.
 * - Bayesian shrinkage (`m = 12`) protects low-volume official/niche sources from small-sample noise.
 * - Slew-rate limiter caps `thresholdDelta` movement to at most `±1` per daily run.
 * - Hard T1 floor guarantees `T1` sources never receive a positive penalty (`thresholdDelta <= 0`) and never throttle.
 */
export function computeBayesianSourceUpdate(input: {
	tier: SourceTier;
	prevDelta: number;
	prevStatus: SourceStatus;
	consecutiveFails: number;
	observations: SourceObservation[];
	globalClicks14d: number;
}): {
	qualityScore: number;
	nextDelta: number;
	nextStatus: SourceStatus;
	sampleCount30d: number;
	featuredRate30d: number;
} {
	const priorMean = TIER_PRIOR_MEAN[input.tier];
	const engagementWeight = Math.min(0.3, (0.3 * Math.max(0, input.globalClicks14d)) / 150);
	const halfLifeDays = 14;

	let decayedWeightSum = 0;
	let weightedSignalSum = 0;
	let rawCount = 0;
	let featuredCount = 0;

	for (const obs of input.observations) {
		if (obs.ageDays > 30) continue;
		rawCount++;
		if (obs.isFeatured) featuredCount++;
		const w = Math.pow(0.5, Math.max(0, obs.ageDays) / halfLifeDays);
		const itemSignal =
			obs.engagementScore != null && engagementWeight > 0
				? (1 - engagementWeight) * obs.aiScore + engagementWeight * obs.engagementScore
				: obs.aiScore;
		decayedWeightSum += w;
		weightedSignalSum += w * itemSignal;
	}

	const posteriorQuality =
		(weightedSignalSum + BAYESIAN_PRIOR_STRENGTH * priorMean) /
		(decayedWeightSum + BAYESIAN_PRIOR_STRENGTH);
	const qualityScore = Math.round(posteriorQuality * 10) / 10;
	const featuredRate30d = rawCount > 0 ? Math.round((featuredCount / rawCount) * 1000) / 1000 : 0;

	// Target threshold offset: higher posterior quality -> lower threshold (reward up to -4);
	// lower posterior quality -> higher threshold (penalty up to +8 for non-T1).
	let targetDelta = Math.round((priorMean - qualityScore) * 0.45);
	if (input.tier === "T1") {
		targetDelta = Math.min(0, Math.max(-4, targetDelta));
	} else {
		targetDelta = Math.min(8, Math.max(-4, targetDelta));
	}

	// Slew-rate limiter: change by at most ±1 point per daily tuning cycle
	let nextDelta = input.prevDelta;
	if (targetDelta > input.prevDelta) nextDelta = input.prevDelta + 1;
	else if (targetDelta < input.prevDelta) nextDelta = input.prevDelta - 1;

	if (input.tier === "T1") {
		nextDelta = Math.min(0, Math.max(-4, nextDelta));
	} else {
		nextDelta = Math.min(8, Math.max(-4, nextDelta));
	}

	// Canary throttling state machine (never pauses completely; T1 never throttles)
	let nextStatus: SourceStatus = input.prevStatus === "paused" ? "paused" : "active";
	if (input.prevStatus !== "paused" && input.tier !== "T1") {
		const persistentFetchFailure = input.consecutiveFails >= 8;
		const provenLowSignal = rawCount >= 25 && featuredRate30d < 0.03 && qualityScore < priorMean - 8;
		if (persistentFetchFailure || provenLowSignal) {
			nextStatus = "throttled";
		} else if (
			input.prevStatus === "throttled" &&
			input.consecutiveFails === 0 &&
			(rawCount < 25 || featuredRate30d >= 0.06 || qualityScore >= priorMean - 4)
		) {
			// Auto-recovery once canary probes succeed or quality rebounds
			nextStatus = "active";
		} else if (input.prevStatus === "throttled") {
			nextStatus = "throttled";
		}
	}

	return {
		qualityScore,
		nextDelta,
		nextStatus,
		sampleCount30d: rawCount,
		featuredRate30d,
	};
}

function rowToRegistry(r: Record<string, unknown>): SourceRegistryRow {
	const tier = ((r.source_tier as SourceTier) || "T2");
	const delta = Number(r.threshold_delta ?? 0);
	const clamped = tier === "T1" ? Math.min(0, Math.max(-4, delta)) : Math.min(8, Math.max(-4, delta));
	return {
		sourceKey: String(r.source_key),
		sourceName: String(r.source_name),
		feedUrl: String(r.feed_url),
		sourceTier: tier,
		defaultCategory: ((r.default_category as NewsCategory) || "industry"),
		requireKeyword: Boolean(r.require_keyword),
		useItemSource: Boolean(r.use_item_source),
		fetchLimit: Number(r.fetch_limit ?? 5),
		isDynamic: Boolean(r.is_dynamic),
		status: ((r.status as SourceStatus) || "active"),
		qualityScore: Number(r.quality_score ?? TIER_PRIOR_MEAN[tier]),
		thresholdDelta: clamped,
		effectiveThreshold: TIER_THRESHOLDS[tier] + clamped,
		lockedByAdmin: Boolean(r.locked_by_admin),
		sampleCount30d: Number(r.sample_count_30d ?? 0),
		featuredRate30d: Number(r.featured_rate_30d ?? 0),
		consecutiveFails: Number(r.consecutive_fails ?? 0),
		lastFetchAt: (r.last_fetch_at as string) ?? null,
		lastFetchStatus: (r.last_fetch_status as string) ?? null,
		updatedAt: String(r.updated_at),
	};
}

/**
 * Sync the 30 built-in feeds into `source_registry_state` idempotently without
 * overwriting learned quality scores, threshold deltas, or admin locks.
 */
export async function syncBuiltinSources(db: D1Database): Promise<void> {
	const now = new Date().toISOString();
	const stmts = EMBODIED_NEWS_FEEDS.map((f) =>
		db
			.prepare(
				`INSERT INTO source_registry_state (
					source_key, source_name, feed_url, source_tier, default_category,
					require_keyword, use_item_source, fetch_limit, is_dynamic,
					status, quality_score, threshold_delta, updated_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', ?, 0, ?)
				ON CONFLICT(source_key) DO UPDATE SET
					source_name = CASE WHEN source_registry_state.is_dynamic = 0 THEN excluded.source_name ELSE source_registry_state.source_name END,
					feed_url = CASE WHEN source_registry_state.is_dynamic = 0 THEN excluded.feed_url ELSE source_registry_state.feed_url END,
					source_tier = CASE WHEN source_registry_state.locked_by_admin = 0 AND source_registry_state.is_dynamic = 0 THEN excluded.source_tier ELSE source_registry_state.source_tier END,
					default_category = CASE WHEN source_registry_state.is_dynamic = 0 THEN excluded.default_category ELSE source_registry_state.default_category END,
					require_keyword = CASE WHEN source_registry_state.is_dynamic = 0 THEN excluded.require_keyword ELSE source_registry_state.require_keyword END,
					use_item_source = CASE WHEN source_registry_state.is_dynamic = 0 THEN excluded.use_item_source ELSE source_registry_state.use_item_source END`,
			)
			.bind(
				f.key,
				f.sourceName,
				f.url,
				f.tier,
				f.defaultCategory,
				f.requireKeyword ? 1 : 0,
				f.useItemSource ? 1 : 0,
				f.limit,
				TIER_PRIOR_MEAN[f.tier],
				now,
			),
	);
	if (stmts.length > 0) {
		await db.batch(stmts);
	}
}

/**
 * Load active + canary-throttled feeds for hourly ingestion (including dynamic Option-A promoted feeds).
 * Throttled feeds stay alive with `limit = 1` canary sampling so they can auto-recover!
 * Gracefully falls back to static `EMBODIED_NEWS_FEEDS` if migration 0005 is not yet applied.
 */
export async function loadRuntimeNewsFeeds(db?: D1Database): Promise<EmbodiedFeedSpec[]> {
	if (!db) return [...EMBODIED_NEWS_FEEDS];
	try {
		await syncBuiltinSources(db);
		const { results } = await db
			.prepare("SELECT * FROM source_registry_state WHERE status != 'paused' ORDER BY quality_score DESC")
			.all();
		if (!results.length) return [...EMBODIED_NEWS_FEEDS];
		return results.map((r) => {
			const row = rowToRegistry(r as Record<string, unknown>);
			return {
				key: row.sourceKey,
				url: row.feedUrl,
				sourceName: row.sourceName,
				tier: row.sourceTier,
				defaultCategory: row.defaultCategory,
				requireKeyword: row.requireKeyword,
				useItemSource: row.useItemSource,
				// Canary sampling: throttled sources still sample 1 item/run so recovery is automatic
				limit: row.status === "throttled" ? 1 : row.fetchLimit,
			};
		});
	} catch {
		return [...EMBODIED_NEWS_FEEDS];
	}
}

/** Record per-feed HTTP fetch outcome so chronic broken feeds enter canary mode and healthy ones recover. */
export async function recordFeedFetchOutcomes(
	db: D1Database | undefined,
	outcomes: Array<{ key: string; ok: boolean; statusText: string }>,
): Promise<void> {
	if (!db || outcomes.length === 0) return;
	try {
		const now = new Date().toISOString();
		const stmts = outcomes.map((o) =>
			o.ok
				? db
						.prepare(
							`UPDATE source_registry_state
							 SET consecutive_fails = 0, last_fetch_at = ?, last_fetch_status = 'ok'
							 WHERE source_key = ?`,
						)
						.bind(now, o.key)
				: db
						.prepare(
							`UPDATE source_registry_state
							 SET consecutive_fails = consecutive_fails + 1, last_fetch_at = ?, last_fetch_status = ?
							 WHERE source_key = ?`,
						)
						.bind(now, o.statusText.slice(0, 80), o.key),
		);
		await db.batch(stmts);
	} catch {
		// Non-fatal if table not migrated yet in unit test mocks
	}
}

/** Load source quality & threshold delta map used by `enrichPendingNews` for budget priority & dynamic thresholds. */
export async function getSourceTuningMap(
	db: D1Database,
): Promise<Map<string, { qualityScore: number; thresholdDelta: number }>> {
	const map = new Map<string, { qualityScore: number; thresholdDelta: number }>();
	try {
		const { results } = await db
			.prepare("SELECT source_key, quality_score, threshold_delta FROM source_registry_state")
			.all();
		for (const r of results) {
			map.set(String(r.source_key), {
				qualityScore: Number(r.quality_score ?? 68),
				thresholdDelta: Number(r.threshold_delta ?? 0),
			});
		}
	} catch {
		// Ignore when unmigrated
	}
	return map;
}

/** Run the daily Bayesian source tuning pass across all registered sources. */
export async function runDailyBayesianSourceTuning(
	db: D1Database,
	now = new Date(),
): Promise<{ updated: number; throttled: number; rewarded: number }> {
	await syncBuiltinSources(db);
	const cutoff30d = new Date(now.getTime() - 30 * 86_400_000).toISOString();
	const cutoff14dDay = new Date(now.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);
	const cutoff30dDay = cutoff30d.slice(0, 10);

	const [sourcesRes, newsRes, engRes, globalClicksRes] = await Promise.all([
		db.prepare("SELECT * FROM source_registry_state").all(),
		db
			.prepare(
				`SELECT url_hash, source_key, ai_score, is_featured, published_at
				 FROM news_items
				 WHERE enriched_at IS NOT NULL AND ai_score IS NOT NULL AND published_at >= ?`,
			)
			.bind(cutoff30d)
			.all(),
		db
			.prepare(
				`SELECT url_hash, slot, SUM(impressions) AS imp, SUM(unique_clicks) AS clk
				 FROM news_engagement_daily
				 WHERE day >= ?
				 GROUP BY url_hash, slot`,
			)
			.bind(cutoff30dDay)
			.all(),
		db
			.prepare("SELECT COALESCE(SUM(unique_clicks), 0) AS n FROM news_engagement_daily WHERE day >= ?")
			.bind(cutoff14dDay)
			.first(),
	]);

	const globalClicks14d = Number(globalClicksRes?.n ?? 0);
	const slotsByHash = new Map<string, Array<{ slot: NewsSlot; impressions: number; uniqueClicks: number }>>();
	for (const r of engRes.results) {
		const hash = String(r.url_hash);
		const list = slotsByHash.get(hash) ?? [];
		list.push({
			slot: (r.slot as NewsSlot) || "stream_rest",
			impressions: Number(r.imp ?? 0),
			uniqueClicks: Number(r.clk ?? 0),
		});
		slotsByHash.set(hash, list);
	}

	const obsBySource = new Map<string, SourceObservation[]>();
	const nowMs = now.getTime();
	for (const r of newsRes.results) {
		const sourceKey = String(r.source_key);
		const hash = String(r.url_hash);
		const pubMs = Date.parse(String(r.published_at));
		const ageDays = Number.isFinite(pubMs) ? Math.max(0, (nowMs - pubMs) / 86_400_000) : 15;
		const engagementScore = computePositionNormalizedEngagement(slotsByHash.get(hash) ?? []);
		const list = obsBySource.get(sourceKey) ?? [];
		list.push({
			aiScore: Number(r.ai_score ?? 50),
			isFeatured: Boolean(r.is_featured),
			ageDays,
			engagementScore,
		});
		obsBySource.set(sourceKey, list);
	}

	const stmts: D1PreparedStatement[] = [];
	const updatedIso = now.toISOString();
	let throttled = 0;
	let rewarded = 0;

	for (const rawRow of sourcesRes.results) {
		const src = rowToRegistry(rawRow as Record<string, unknown>);
		if (src.lockedByAdmin) continue;

		const update = computeBayesianSourceUpdate({
			tier: src.sourceTier,
			prevDelta: src.thresholdDelta,
			prevStatus: src.status,
			consecutiveFails: src.consecutiveFails,
			observations: obsBySource.get(src.sourceKey) ?? [],
			globalClicks14d,
		});
		if (update.nextStatus === "throttled") throttled++;
		if (update.nextDelta < 0) rewarded++;

		stmts.push(
			db
				.prepare(
					`UPDATE source_registry_state
					 SET quality_score = ?, threshold_delta = ?, status = ?,
					     sample_count_30d = ?, featured_rate_30d = ?, updated_at = ?
					 WHERE source_key = ? AND locked_by_admin = 0`,
				)
				.bind(
					update.qualityScore,
					update.nextDelta,
					update.nextStatus,
					update.sampleCount30d,
					update.featuredRate30d,
					updatedIso,
					src.sourceKey,
				),
		);
	}

	if (stmts.length > 0) {
		await db.batch(stmts);
	}
	return { updated: stmts.length, throttled, rewarded };
}

export async function listSourceRegistry(db: D1Database): Promise<SourceRegistryRow[]> {
	await syncBuiltinSources(db);
	const { results } = await db
		.prepare(
			`SELECT * FROM source_registry_state
			 ORDER BY CASE source_tier WHEN 'T1' THEN 1 WHEN 'T1_5' THEN 2 ELSE 3 END, quality_score DESC`,
		)
		.all();
	return results.map((r) => rowToRegistry(r as Record<string, unknown>));
}

export async function patchSourceRegistry(
	db: D1Database,
	sourceKey: string,
	patch: {
		status?: SourceStatus;
		thresholdDelta?: number;
		lockedByAdmin?: boolean;
		sourceTier?: SourceTier;
	},
): Promise<SourceRegistryRow | null> {
	const existing = await db
		.prepare("SELECT * FROM source_registry_state WHERE source_key = ?")
		.bind(sourceKey)
		.first();
	if (!existing) return null;
	const cur = rowToRegistry(existing as Record<string, unknown>);
	const nextTier = patch.sourceTier ?? cur.sourceTier;
	const rawDelta = patch.thresholdDelta ?? cur.thresholdDelta;
	const nextDelta =
		nextTier === "T1"
			? Math.min(0, Math.max(-4, Math.trunc(rawDelta)))
			: Math.min(8, Math.max(-4, Math.trunc(rawDelta)));
	const nextStatus = nextTier === "T1" && patch.status === "throttled" ? "active" : (patch.status ?? cur.status);
	const nextLocked = patch.lockedByAdmin ?? true;
	const row = await db
		.prepare(
			`UPDATE source_registry_state
			 SET source_tier = ?, status = ?, threshold_delta = ?, locked_by_admin = ?, updated_at = ?
			 WHERE source_key = ?
			 RETURNING *`,
		)
		.bind(nextTier, nextStatus, nextDelta, nextLocked ? 1 : 0, new Date().toISOString(), sourceKey)
		.first();
	return row ? rowToRegistry(row as Record<string, unknown>) : null;
}
