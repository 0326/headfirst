import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
	countAll,
	countOpenIssueReports,
	listDatasets,
	listIssueReports,
	listLeaderboard,
	listModels,
	listPapers,
	setIssueReportResolved,
} from "./db";
import { runIngestion } from "./pipeline/ingest";
import { generateDigest, getLatestDigest } from "./pipeline/digest";
import { ADAPTERS } from "./sources";

/**
 * Hono app for /api/* and /data/*.
 * /data/* serves the open-data dumps (CC-BY) — both an openness commitment and a
 * GEO surface (structured, dated, sourced facts AI assistants can cite).
 */
type ApiEnv = { Bindings: Env & { ADMIN_TOKEN?: string } };

export const api = new Hono<ApiEnv>();

const requireAdmin: MiddlewareHandler<ApiEnv> = async (c, next) => {
	const authorization = c.req.header("Authorization");
	const token = c.env.ADMIN_TOKEN;
	if (
		!authorization || !token?.trim() ||
		!timingSafeEqual(
			createHash("sha256").update(authorization).digest(),
			createHash("sha256").update(`Bearer ${token}`).digest(),
		)
	) {
		return c.json({ error: "Unauthorized" }, 401, {
			"WWW-Authenticate": "Bearer",
		});
	}
	await next();
};

api.get("/api/health", (c) => c.json({ ok: true, service: "headfirst.tech" }));

// Manual ingestion trigger (admin/debug) — same path the cron uses.
api.post("/api/ingest/:bucket", requireAdmin, async (c) => {
	const bucket = c.req.param("bucket");
	if (bucket !== "hourly" && bucket !== "daily") return c.json({ error: "Unknown ingestion bucket" }, 400);
	const source = c.req.query("source");
	const summary = await runIngestion(bucket, c.env, source);
	if (source && !summary.length) return c.json({ error: "Unknown source for this bucket" }, 404);
	return c.json({ bucket, summary });
});

// Manually (re)generate the judged weekly digest.
api.post("/api/digest/generate", requireAdmin, async (c) => {
	const digest = await generateDigest(c.env);
	return c.json({ digest });
});

const issueStatusSchema = z.enum(["open", "resolved", "all"]);
const issueResolutionSchema = z.object({ resolved: z.boolean() });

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
	const [counts, openIssues, latestDigest, lastRuns] = await Promise.all([
		countAll(c.env.DB),
		countOpenIssueReports(c.env.DB),
		getLatestDigest(c.env),
		Promise.all(ADAPTERS.map((adapter) => c.env.CACHE.get(`source:lastrun:${adapter.key}`))),
	]);
	const sources = ADAPTERS.map((adapter, index) => ({
		key: adapter.key,
		cadence: adapter.cadence,
		lastRunAt: lastRuns[index] ?? null,
	}));
	return c.json({ counts, openIssues, latestDigest, sources });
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
			{ name: "datasets", url: `${base}/data/datasets.json` },
			{ name: "models", url: `${base}/data/models.json` },
			{ name: "papers", url: `${base}/data/papers.json` },
			{ name: "leaderboard", url: `${base}/data/leaderboard.json` },
		],
	});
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
