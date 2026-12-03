import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
	ExternalNewsPushItem,
	NewsCategory,
	SourceTier,
} from "../shared/schema";
import {
	countAll,
	countNewsStats,
	countOpenIssueReports,
	listDatasets,
	listHotStories,
	listIssueReports,
	listLeaderboard,
	listModels,
	listNewsItems,
	listPapers,
	patchAdminNewsItem,
	setIssueReportResolved,
} from "./db";
import {
	verifyCloudflareAccess,
	type AccessEnv,
} from "./auth/access";
import { getLlmStatus, type LlmEnv } from "./llm";
import { runIngestion } from "./pipeline/ingest";
import { generateDigest, getLatestDigest } from "./pipeline/digest";
import { enrichPendingNews, ingestExternalNewsItems } from "./pipeline/news";
import { notifyDailyBriefing, type NotifyEnv } from "./pipeline/notify";
import { ingestTelemetryBatch, TelemetryBatchPayload } from "./pipeline/telemetry";
import { patchSourceRegistry, runDailyBayesianSourceTuning } from "./pipeline/tuner";
import {
	dismissSourceCandidate,
	promoteSourceCandidate,
	runSourceDiscoveryRadar,
} from "./pipeline/radar";
import { buildIntelligenceSnapshot } from "./pipeline/intelligence";
import { ADAPTERS } from "./sources";

/**
 * Hono app for /api/* and /data/*.
 * /data/* serves the open-data dumps (CC-BY) — both an openness commitment and a
 * GEO surface (structured, dated, sourced facts AI assistants can cite).
 */
type ApiEnv = {
	Bindings: LlmEnv &
		NotifyEnv &
		AccessEnv & {
			ADMIN_TOKEN?: string;
			INGEST_TOKEN?: string;
			TELEMETRY_SALT?: string;
		};
};

export const api = new Hono<ApiEnv>();

function tokenMatches(authorization: string | undefined, expected: string | undefined): boolean {
	if (!authorization || !expected?.trim()) return false;
	return timingSafeEqual(
		createHash("sha256").update(authorization).digest(),
		createHash("sha256").update(`Bearer ${expected}`).digest(),
	);
}

const requireAdmin: MiddlewareHandler<ApiEnv> = async (c, next) => {
	// 1. Primary (browser / Zero Trust): cryptographically verified Cloudflare Access JWT
	const accessUser = await verifyCloudflareAccess(c.req.raw, c.env);
	if (accessUser) {
		await next();
		return;
	}
	// 2. Optional programmatic fallback: Bearer ADMIN_TOKEN (can be disabled via ADMIN_DISABLE_BEARER=true or removing ADMIN_TOKEN)
	const bearerAllowed = c.env.ADMIN_DISABLE_BEARER?.trim().toLowerCase() !== "true";
	if (bearerAllowed && tokenMatches(c.req.header("Authorization"), c.env.ADMIN_TOKEN)) {
		await next();
		return;
	}
	return c.json({ error: "Unauthorized" }, 401, {
		"WWW-Authenticate": "Bearer",
	});
};

const requireIngest: MiddlewareHandler<ApiEnv> = async (c, next) => {
	const accessUser = await verifyCloudflareAccess(c.req.raw, c.env);
	if (accessUser) {
		await next();
		return;
	}
	const auth = c.req.header("Authorization");
	const bearerAdminAllowed = c.env.ADMIN_DISABLE_BEARER?.trim().toLowerCase() !== "true";
	const ok =
		tokenMatches(auth, c.env.INGEST_TOKEN) ||
		(bearerAdminAllowed && tokenMatches(auth, c.env.ADMIN_TOKEN));
	if (!ok) {
		return c.json({ error: "Unauthorized" }, 401, {
			"WWW-Authenticate": "Bearer",
		});
	}
	await next();
};

api.get("/api/health", (c) =>
	c.json({
		ok: true,
		service: "headfirst.tech",
		brandZh: "头号前沿",
		slogan: "具身智能第一站",
	}),
);

// ---- Public v1 News & Hot API (for Agents, widgets, and external consumers) ----

api.get("/api/v1/news", async (c) => {
	const mode = c.req.query("mode") === "all" ? "all" : "featured";
	const rawCat = c.req.query("category");
	const catParsed = rawCat && rawCat !== "all" ? NewsCategory.safeParse(rawCat) : null;
	if (catParsed && !catParsed.success) {
		return c.json({ error: "Invalid category" }, 400);
	}
	const rawLimit = c.req.query("limit");
	const limit = rawLimit ? Math.min(Math.max(Math.trunc(Number(rawLimit) || 30), 1), 100) : 30;
	const q = c.req.query("q") ?? undefined;
	const items = await listNewsItems(c.env.DB, {
		mode,
		category: catParsed ? catParsed.data : "all",
		query: q,
		limit,
	});
	return c.json({ mode, count: items.length, items }, 200, {
		"Cache-Control": "public, max-age=120",
	});
});

api.get("/api/v1/hot", async (c) => {
	const rawLimit = c.req.query("limit");
	const limit = rawLimit ? Math.min(Math.max(Math.trunc(Number(rawLimit) || 15), 1), 50) : 15;
	const stories = await listHotStories(c.env.DB, { limit });
	return c.json({ count: stories.length, stories }, 200, {
		"Cache-Control": "public, max-age=120",
	});
});

// ---- External Push Ingestion API (WeChat OA / X / RSSHub / n8n) ----

const pushBodySchema = z.union([
	ExternalNewsPushItem.transform((item) => [item]),
	z.array(ExternalNewsPushItem).min(1).max(50),
	z.object({ items: z.array(ExternalNewsPushItem).min(1).max(50) }).transform((o) => o.items),
]);

const pushPayloadLimit = bodyLimit({
	maxSize: 256_000,
	onError: (c) => c.json({ error: "Payload too large" }, 413),
});

const handlePushItems: MiddlewareHandler<ApiEnv> = async (c) => {
	const parsed = pushBodySchema.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) {
		return c.json({ error: "Invalid news item payload", details: parsed.error.issues.slice(0, 3) }, 400);
	}
	const enrich = c.req.query("enrich") === "1" || c.req.query("enrich") === "true";
	const result = await ingestExternalNewsItems(c.env, parsed.data, { enrich });
	return c.json({ ok: true, ...result });
};

const handleTriggerIngest: MiddlewareHandler<ApiEnv> = async (c) => {
	const bucket = c.req.param("bucket");
	if (bucket !== "hourly" && bucket !== "daily") return c.json({ error: "Unknown ingestion bucket" }, 400);
	const source = c.req.query("source");
	const summary = await runIngestion(bucket, c.env, source);
	if (source && !summary.length) return c.json({ error: "Unknown source for this bucket" }, 404);
	return c.json({ bucket, summary });
};

const handleEnrichNews: MiddlewareHandler<ApiEnv> = async (c) => {
	const rawLimit = c.req.query("limit");
	const limit = rawLimit ? Math.min(Math.max(Math.trunc(Number(rawLimit) || 10), 1), 30) : 10;
	const summary = await enrichPendingNews(c.env, limit);
	return c.json({ ok: true, summary });
};

const handleGenerateDigest: MiddlewareHandler<ApiEnv> = async (c) => {
	const digest = await generateDigest(c.env);
	return c.json({ digest });
};

const handleNotifyDaily: MiddlewareHandler<ApiEnv> = async (c) => {
	const result = await notifyDailyBriefing(c.env);
	return c.json({ ok: true, result });
};

// Headless external push endpoint (WeChat OA / X / RSSHub / n8n via INGEST_TOKEN — NOT gated by browser Access login)
api.post("/api/ingest/items", requireIngest, pushPayloadLimit, handlePushItems);

// Unified Admin APIs (all under /api/admin/* so Cloudflare Access only needs to protect /admin* and /api/admin*)
api.post("/api/admin/items", requireAdmin, pushPayloadLimit, handlePushItems);
api.post("/api/admin/ingest/:bucket", requireAdmin, handleTriggerIngest);
api.post("/api/admin/news/enrich", requireAdmin, handleEnrichNews);
api.post("/api/admin/digest/generate", requireAdmin, handleGenerateDigest);
api.post("/api/admin/notify/daily", requireAdmin, handleNotifyDaily);

// Legacy CLI aliases (protected by the same requireAdmin guard)
api.post("/api/ingest/:bucket", requireAdmin, handleTriggerIngest);
api.post("/api/news/enrich", requireAdmin, handleEnrichNews);
api.post("/api/digest/generate", requireAdmin, handleGenerateDigest);
api.post("/api/notify/daily", requireAdmin, handleNotifyDaily);

// ---- Admin moderation endpoints ----

const issueStatusSchema = z.enum(["open", "resolved", "all"]);
const issueResolutionSchema = z.object({ resolved: z.boolean() });
const adminNewsPatchSchema = z.object({
	aiScore: z.number().int().min(0).max(100).optional(),
	isFeatured: z.boolean().optional(),
	category: NewsCategory.optional(),
	titleZh: z.string().trim().min(1).max(300).optional(),
	summaryZh: z.string().trim().min(1).max(1200).optional(),
	reasonZh: z.string().trim().min(1).max(400).optional(),
	storyKey: z.string().trim().min(1).max(80).optional(),
});

api.get("/api/admin/news", requireAdmin, async (c) => {
	const mode = c.req.query("mode") === "featured" ? "featured" : "all";
	const rawLimit = c.req.query("limit");
	const limit = rawLimit ? Math.min(Math.max(Math.trunc(Number(rawLimit) || 40), 1), 150) : 40;
	const items = await listNewsItems(c.env.DB, { mode, limit, dedupeStories: false });
	return c.json({ count: items.length, items });
});

api.patch("/api/admin/news/:id", requireAdmin, async (c) => {
	const rawId = c.req.param("id");
	if (!/^\d+$/.test(rawId)) return c.json({ error: "Invalid news id" }, 400);
	const id = Number(rawId);
	if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: "Invalid news id" }, 400);
	const parsed = adminNewsPatchSchema.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) return c.json({ error: "Invalid news patch payload" }, 400);
	const item = await patchAdminNewsItem(c.env.DB, id, parsed.data);
	if (!item) return c.json({ error: "News item not found" }, 404);
	return c.json({ ok: true, item });
});

api.get("/api/admin/issues", requireAdmin, async (c) => {
	const parsedStatus = issueStatusSchema.safeParse(c.req.query("status") ?? "open");
	if (!parsedStatus.success) {
		return c.json({ error: "Invalid status filter" }, 400);
	}
	const rawLimit = c.req.query("limit");
	const parsedLimit = rawLimit == null ? 50 : Number(rawLimit);
	if (!Number.isFinite(parsedLimit) || parsedLimit < 1) {
		return c.json({ error: "Invalid limit" }, 400);
	}
	const issues = await listIssueReports(c.env.DB, {
		status: parsedStatus.data,
		limit: Math.min(Math.trunc(parsedLimit), 200),
	});
	return c.json({ count: issues.length, issues });
});

api.patch("/api/admin/issues/:id", requireAdmin, async (c) => {
	const rawId = c.req.param("id");
	if (!/^\d+$/.test(rawId)) {
		return c.json({ error: "Invalid issue id" }, 400);
	}
	const id = Number(rawId);
	if (!Number.isSafeInteger(id) || id < 1) {
		return c.json({ error: "Invalid issue id" }, 400);
	}
	const parsedBody = issueResolutionSchema.safeParse(await c.req.json().catch(() => null));
	if (!parsedBody.success) {
		return c.json({ error: "Boolean resolved field required" }, 400);
	}
	const issue = await setIssueReportResolved(c.env.DB, id, parsedBody.data.resolved);
	if (!issue) {
		return c.json({ error: "Issue not found" }, 404);
	}
	return c.json({ ok: true, issue });
});

api.get("/api/admin/status", requireAdmin, async (c) => {
	const [counts, openIssues, latestDigest, lastRuns, newsStats, llm] = await Promise.all([
		countAll(c.env.DB),
		countOpenIssueReports(c.env.DB),
		getLatestDigest(c.env),
		Promise.all(ADAPTERS.map((adapter) => c.env.CACHE.get(`source:lastrun:${adapter.key}`))),
		countNewsStats(c.env.DB).catch(() => ({ total: 0, featured: 0, todayFeatured: 0, pendingEnrich: 0 })),
		getLlmStatus(c.env),
	]);
	const sources = ADAPTERS.map((adapter, index) => ({
		key: adapter.key,
		cadence: adapter.cadence,
		lastRunAt: lastRuns[index] ?? null,
	}));
	return c.json({ counts, openIssues, latestDigest, sources, newsStats, llm });
});

// ---- Self-Evolving Intelligence Loop APIs (Telemetry, Bayesian Tuner & Radar) ----

api.post(
	"/api/v1/telemetry",
	bodyLimit({
		maxSize: 16_000,
		onError: (c) => c.json({ error: "Telemetry payload too large" }, 413),
	}),
	async (c) => {
		const rawText = await c.req.text().catch(() => "");
		let json: unknown = null;
		try {
			json = rawText ? JSON.parse(rawText) : null;
		} catch {
			return c.json({ error: "Invalid JSON" }, 400);
		}
		const parsed = TelemetryBatchPayload.safeParse(json);
		if (!parsed.success) {
			return c.json({ error: "Invalid telemetry batch" }, 400);
		}
		try {
			const res = await ingestTelemetryBatch(c.env.DB, c.req.raw, parsed.data.events, {
				salt: c.env.TELEMETRY_SALT || "hf-edge-v1",
			});
			return c.json({ ok: true, ...res }, 202);
		} catch (err) {
			console.warn("telemetry ingest skipped", err);
			return c.json({ ok: false }, 202);
		}
	},
);

// Headless read-only snapshot for the dedicated GitHub Actions Intelligence Loop reporter (protected by INGEST_TOKEN)
api.get("/api/ingest/intelligence-report", requireIngest, async (c) => {
	const snapshot = await buildIntelligenceSnapshot(c.env.DB);
	return c.json(snapshot);
});

api.get("/api/admin/intelligence", requireAdmin, async (c) => {
	const snapshot = await buildIntelligenceSnapshot(c.env.DB);
	return c.json(snapshot);
});

api.post("/api/admin/intelligence/run", requireAdmin, async (c) => {
	const [tuning, radar] = await Promise.all([
		runDailyBayesianSourceTuning(c.env.DB),
		runSourceDiscoveryRadar(c.env.DB),
	]);
	return c.json({ ok: true, tuning, radar });
});

const sourcePatchSchema = z.object({
	status: z.enum(["active", "throttled", "paused"]).optional(),
	thresholdDelta: z.number().int().min(-4).max(8).optional(),
	lockedByAdmin: z.boolean().optional(),
	sourceTier: SourceTier.optional(),
});

api.patch("/api/admin/sources/:key", requireAdmin, async (c) => {
	const key = c.req.param("key").trim();
	if (!key || key.length > 80) return c.json({ error: "Invalid source key" }, 400);
	const parsed = sourcePatchSchema.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) return c.json({ error: "Invalid source patch payload" }, 400);
	const source = await patchSourceRegistry(c.env.DB, key, parsed.data);
	if (!source) return c.json({ error: "Source not found" }, 404);
	return c.json({ ok: true, source });
});

const promoteCandidateSchema = z.object({
	candidateKey: z.string().trim().min(1).max(120),
	feedUrl: z.string().url().optional(),
	displayName: z.string().trim().min(1).max(60).optional(),
	tier: SourceTier.optional(),
	category: NewsCategory.optional(),
	requireKeyword: z.boolean().optional(),
});

api.post("/api/admin/radar/promote", requireAdmin, async (c) => {
	const parsed = promoteCandidateSchema.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) return c.json({ error: "Invalid candidate promotion payload" }, 400);
	const res = await promoteSourceCandidate(c.env.DB, parsed.data.candidateKey, parsed.data);
	if (!res.ok) return c.json({ error: res.error || "Failed to promote candidate" }, 400);
	return c.json({ ok: true, sourceKey: res.sourceKey });
});

const dismissCandidateSchema = z.object({
	candidateKey: z.string().trim().min(1).max(120),
});

api.post("/api/admin/radar/dismiss", requireAdmin, async (c) => {
	const parsed = dismissCandidateSchema.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) return c.json({ error: "Invalid candidate key" }, 400);
	await dismissSourceCandidate(c.env.DB, parsed.data.candidateKey);
	return c.json({ ok: true });
});

// Community QC: anyone can flag a wrong row (free quality control).
const issueReport = z.object({
	entityType: z.string().trim().min(1).max(60),
	entityRef: z.string().trim().min(1).max(300),
	message: z.string().trim().min(1).max(2000),
	reporter: z.string().trim().max(200).nullish(),
});

api.post("/api/report-issue", bodyLimit({
	maxSize: 12_000,
	onError: (c) => c.json({ error: "Issue report is too large" }, 413),
}), async (c) => {
	const parsed = issueReport.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) {
		return c.json({ error: "Valid entityType, entityRef, and message required" }, 400);
	}
	const body = parsed.data;
	await c.env.DB.prepare(
		`INSERT INTO issue_reports (entity_type, entity_ref, message, reporter, created_at)
		 VALUES (?,?,?,?,?)`,
	)
		.bind(
			body.entityType,
			body.entityRef,
			body.message,
			body.reporter ?? null,
			new Date().toISOString(),
		)
		.run();
	return c.json({ ok: true });
});

// ---- /data: open-data dumps ----

const CC_BY = { "X-License": "CC-BY-4.0", "Cache-Control": "public, max-age=3600" };
const dumps = new Hono<ApiEnv>();

dumps.onError((error, c) => {
	console.error("Data export failed", c.req.path, error);
	return c.json({ error: "Data temporarily unavailable" }, 503, {
		"Cache-Control": "no-store",
	});
});

// Discoverable index of the open-data dumps (for humans, agents and the HF mirror).
dumps.get("/index.json", (c) => {
	const base = new URL(c.req.url).origin;
	return c.json({
		license: "CC-BY-4.0",
		dumps: [
			{ name: "news", url: `${base}/data/news.json` },
			{ name: "datasets", url: `${base}/data/datasets.json` },
			{ name: "models", url: `${base}/data/models.json` },
			{ name: "papers", url: `${base}/data/papers.json` },
			{ name: "leaderboard", url: `${base}/data/leaderboard.json` },
		],
	});
});

dumps.get("/news.json", async (c) => {
	const rows = await listNewsItems(c.env.DB, { mode: "all", limit: 150, dedupeStories: false });
	return c.json({ license: "CC-BY-4.0", count: rows.length, news: rows }, 200, CC_BY);
});

dumps.get("/datasets.json", async (c) => {
	const rows = await listDatasets(c.env.DB, { limit: 500 });
	return c.json({ license: "CC-BY-4.0", count: rows.length, datasets: rows }, 200, CC_BY);
});

dumps.get("/papers.json", async (c) => {
	const rows = await listPapers(c.env.DB, { limit: 200 });
	return c.json({ license: "CC-BY-4.0", count: rows.length, papers: rows }, 200, CC_BY);
});

dumps.get("/models.json", async (c) => {
	const rows = await listModels(c.env.DB);
	return c.json({ license: "CC-BY-4.0", count: rows.length, models: rows }, 200, CC_BY);
});

dumps.get("/leaderboard.json", async (c) => {
	const rows = await listLeaderboard(c.env.DB);
	return c.json({ license: "CC-BY-4.0", count: rows.length, entries: rows }, 200, CC_BY);
});

api.route("/data", dumps);

export default api;
