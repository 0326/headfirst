import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { generateDigest } from "./pipeline/digest";
import { runIngestion } from "./pipeline/ingest";

vi.mock("./pipeline/ingest", () => ({ runIngestion: vi.fn(async () => []) }));
vi.mock("./pipeline/digest", () => ({ generateDigest: vi.fn(async () => null) }));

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
