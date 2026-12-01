import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { generateDigest } from "./pipeline/digest";
import { runIngestion } from "./pipeline/ingest";

vi.mock("./pipeline/ingest", () => ({ runIngestion: vi.fn(async () => []) }));
vi.mock("./pipeline/digest", () => ({
	generateDigest: vi.fn(async () => null),
	getLatestDigest: vi.fn(async () => ({
		text: "Latest summary",
		generatedAt: "2026-11-28T06:00:00Z",
		judged: true,
		week: "2026-11-23",
	})),
}));

afterEach(() => {
	vi.clearAllMocks();
	vi.restoreAllMocks();
});

describe.each([
	{ path: "/api/ingest/hourly", result: { bucket: "hourly", summary: [] } },
	{ path: "/api/digest/generate", result: { digest: null } },
])("$path", ({ path, result }) => {
	it.each([
		{ adminToken: undefined, authorization: "Bearer local-test-token" },
		{ adminToken: " ", authorization: "Bearer local-test-token" },
		{ adminToken: "local-test-token", authorization: undefined },
		{ adminToken: "local-test-token", authorization: "Bearer different-token" },
	])("rejects absent or incorrect credentials (%j)", async ({ adminToken, authorization }) => {
		const headers = authorization ? { Authorization: authorization } : undefined;
		const response = await api.request(path, { method: "POST", headers }, {
			ADMIN_TOKEN: adminToken,
		});
		expect(response.status).toBe(401);
		expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
		expect(runIngestion).not.toHaveBeenCalled();
		expect(generateDigest).not.toHaveBeenCalled();
	});

	it("runs the handler with a valid token", async () => {
		const response = await api.request(path, {
			method: "POST",
			headers: { Authorization: "Bearer local-test-token" },
		}, { ADMIN_TOKEN: "local-test-token" });
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual(result);
	});
});

describe("/data", () => {
	it.each(["datasets", "models", "papers", "leaderboard"])(
		"returns a non-cacheable JSON 503 when the %s query fails",
		async (name) => {
			const error = new Error("D1_ERROR: no such table");
			const all = vi.fn().mockRejectedValue(error);
			const statement = { all, bind: () => ({ all }) };
			const env = { DB: { prepare: () => statement } };
			const log = vi.spyOn(console, "error").mockImplementation(() => {});
			const path = `/data/${name}.json`;
			const response = await api.request(path, {}, env);
			expect(response.status).toBe(503);
			expect(response.headers.get("Cache-Control")).toBe("no-store");
			expect(await response.json()).toEqual({ error: "Data temporarily unavailable" });
			expect(log).toHaveBeenCalledWith("Data export failed", path, error);
		},
	);

	it("serves a cacheable empty dump when the query succeeds", async () => {
		const env = { DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) } };
		const response = await api.request("/data/datasets.json", {}, env);
		expect(response.status).toBe(200);
		expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
		expect(await response.json()).toEqual({ license: "CC-BY-4.0", count: 0, datasets: [] });
	});
});

describe("admin endpoints", () => {
	const authHeaders = { Authorization: "Bearer secret-token" };

	it("requires admin bearer token for /api/admin/* routes", async () => {
		for (const [method, path] of [
			["GET", "/api/admin/issues"],
			["PATCH", "/api/admin/issues/1"],
			["GET", "/api/admin/status"],
		] as const) {
			const res = await api.request(path, { method }, { ADMIN_TOKEN: "secret-token" });
			expect(res.status).toBe(401);
		}
	});

	it("validates query filters and lists issue reports on GET /api/admin/issues", async () => {
		const badStatus = await api.request("/api/admin/issues?status=bogus", { headers: authHeaders }, {
			ADMIN_TOKEN: "secret-token",
		});
		expect(badStatus.status).toBe(400);

		const badLimit = await api.request("/api/admin/issues?limit=abc", { headers: authHeaders }, {
			ADMIN_TOKEN: "secret-token",
		});
		expect(badLimit.status).toBe(400);

		const all = vi.fn(async () => ({
			results: [{
				id: 3,
				entity_type: "leaderboard_entry",
				entity_ref: "libero:pi0",
				message: "Score typo",
				reporter: null,
				created_at: "2026-11-28T00:00:00Z",
				resolved: 0,
			}],
		}));
		const env = { ADMIN_TOKEN: "secret-token", DB: { prepare: () => ({ bind: () => ({ all }) }) } };
		const res = await api.request("/api/admin/issues?status=open&limit=10", { headers: authHeaders }, env);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			count: 1,
			issues: [{
				id: 3,
				entityType: "leaderboard_entry",
				entityRef: "libero:pi0",
				message: "Score typo",
				reporter: null,
				createdAt: "2026-11-28T00:00:00Z",
				resolved: false,
			}],
		});
	});

	it("validates id/body and toggles resolved state on PATCH /api/admin/issues/:id", async () => {
		const badId = await api.request("/api/admin/issues/abc", {
			method: "PATCH",
			headers: { ...authHeaders, "Content-Type": "application/json" },
			body: JSON.stringify({ resolved: true }),
		}, { ADMIN_TOKEN: "secret-token" });
		expect(badId.status).toBe(400);

		const badBody = await api.request("/api/admin/issues/1", {
			method: "PATCH",
			headers: { ...authHeaders, "Content-Type": "application/json" },
			body: JSON.stringify({ resolved: "yes" }),
		}, { ADMIN_TOKEN: "secret-token" });
		expect(badBody.status).toBe(400);

		const missingEnv = {
			ADMIN_TOKEN: "secret-token",
			DB: { prepare: () => ({ bind: () => ({ first: async () => null }) }) },
		};
		const missing = await api.request("/api/admin/issues/99", {
			method: "PATCH",
			headers: { ...authHeaders, "Content-Type": "application/json" },
			body: JSON.stringify({ resolved: true }),
		}, missingEnv);
		expect(missing.status).toBe(404);

		const foundEnv = {
			ADMIN_TOKEN: "secret-token",
			DB: {
				prepare: () => ({
					bind: () => ({
						first: async () => ({
							id: 5,
							entity_type: "leaderboard_entry",
							entity_ref: "libero:pi0",
							message: "Fixed",
							reporter: "alice",
							created_at: "2026-11-28T00:00:00Z",
							resolved: 1,
						}),
					}),
				}),
			},
		};
		const ok = await api.request("/api/admin/issues/5", {
			method: "PATCH",
			headers: { ...authHeaders, "Content-Type": "application/json" },
			body: JSON.stringify({ resolved: true }),
		}, foundEnv);
		expect(ok.status).toBe(200);
		expect(await ok.json()).toEqual({
			ok: true,
			issue: {
				id: 5,
				entityType: "leaderboard_entry",
				entityRef: "libero:pi0",
				message: "Fixed",
				reporter: "alice",
				createdAt: "2026-11-28T00:00:00Z",
				resolved: true,
			},
		});
	});

	it("returns DB counts, openIssues, latestDigest, and source lastRunAt on GET /api/admin/status", async () => {
		const env = {
			ADMIN_TOKEN: "secret-token",
			DB: {
				batch: async () => [
					{ results: [{ n: 12 }] },
					{ results: [{ n: 8 }] },
					{ results: [{ n: 5 }] },
					{ results: [{ n: 6 }] },
					{ results: [{ t: "2026-11-28T06:00:00Z" }] },
				],
				prepare: () => ({ first: async () => ({ n: 2 }) }),
			},
			CACHE: {
				get: vi.fn(async (key: string) =>
					key === "source:lastrun:robotics-rss" ? "2026-11-28T06:05:00Z" : null),
			},
		};
		const res = await api.request("/api/admin/status", { headers: authHeaders }, env);
		expect(res.status).toBe(200);
		const json = (await res.json()) as {
			counts: Record<string, unknown>;
			openIssues: number;
			latestDigest: { week?: string } | null;
			sources: Array<{ key: string; cadence: string; lastRunAt: string | null }>;
		};
		expect(json.counts).toEqual({
			datasets: 12,
			models: 8,
			papers: 5,
			benchmarks: 6,
			lastUpdated: "2026-11-28T06:00:00Z",
		});
		expect(json.openIssues).toBe(2);
		expect(json.latestDigest?.week).toBe("2026-11-23");
		expect(json.sources).toContainEqual({
			key: "robotics-rss",
			cadence: "daily",
			lastRunAt: "2026-11-28T06:05:00Z",
		});
	});
});

describe("news hub APIs", () => {
	it("requires INGEST_TOKEN or ADMIN_TOKEN on POST /api/ingest/items and accepts pushed items", async () => {
		const unauth = await api.request("/api/ingest/items", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ url: "https://example.com/a", title: "Test", sourceName: "WeChat" }),
		}, { INGEST_TOKEN: "push-secret" });
		expect(unauth.status).toBe(401);

		const batch = vi.fn(async () => []);
		const env = {
			INGEST_TOKEN: "push-secret",
			DB: {
				prepare: () => ({ bind: (...args: unknown[]) => ({ args }) }),
				batch,
			},
		};
		const res = await api.request("/api/ingest/items", {
			method: "POST",
			headers: {
				Authorization: "Bearer push-secret",
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				url: "https://mp.weixin.qq.com/s/test-unitree",
				title: "宇树科技发布新一代人形机器人",
				sourceName: "宇树科技公众号",
				sourceTier: "T1",
			}),
		}, env);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, accepted: 1 });
		expect(batch).toHaveBeenCalledTimes(1);
	});

	it("validates category on GET /api/v1/news", async () => {
		const bad = await api.request("/api/v1/news?category=invalid", {}, {});
		expect(bad.status).toBe(400);

		const env = {
			DB: {
				prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }),
			},
		};
		const ok = await api.request("/api/v1/news?mode=featured&category=model", {}, env);
		expect(ok.status).toBe(200);
		expect(await ok.json()).toEqual({ mode: "featured", count: 0, items: [] });
	});

	it("rejects Bearer ADMIN_TOKEN when ADMIN_DISABLE_BEARER=true (Zero Trust only)", async () => {
		const res = await api.request("/api/admin/status", {
			headers: { Authorization: "Bearer secret-token" },
		}, {
			ADMIN_TOKEN: "secret-token",
			ADMIN_DISABLE_BEARER: "true",
		});
		expect(res.status).toBe(401);
	});
});
