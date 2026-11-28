import { afterEach, expect, it, vi } from "vitest";
import { adaptersForBucket, type SourceAdapter } from "../sources";
import { runIngestion } from "./ingest";
import { prepareRecord } from "./process";

vi.mock("../sources", () => ({ adaptersForBucket: vi.fn() }));
vi.mock("./process", () => ({ prepareRecord: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

it("reports source errors, empty results and partial writes without dropping later sources", async () => {
	const raw = { url: "https://example.com/results", body: "[]", fetchedAt: "2026-11-28T00:00:00Z" };
	const record = {
		type: "event",
		data: { kind: "news", title: "Example", body: null, occurredAt: raw.fetchedAt, sourceKey: "fixture", url: raw.url },
	} as const;
	const makeAdapter = (key: string, count: number): SourceAdapter => ({
		key, cadence: "daily", fetchRaw: async () => [raw],
		normalize: () => Array.from({ length: count }, () => record),
	});
	vi.mocked(adaptersForBucket).mockReturnValue([
		{ ...makeAdapter("unavailable", 0), fetchRaw: async () => { throw new Error("HTTP 404"); } },
		makeAdapter("empty", 0),
		{ ...makeAdapter("partial", 1), fetchRaw: async () => [raw, raw] },
		makeAdapter("written", 1),
	]);
	vi.mocked(prepareRecord).mockResolvedValue([{} as D1PreparedStatement]);
	const batch = vi.fn()
		.mockResolvedValueOnce([])
		.mockRejectedValueOnce(new Error("D1 write failed"))
		.mockResolvedValueOnce([]);
	const cache = { put: vi.fn() };
	const snapshots = { put: vi.fn() };
	vi.spyOn(console, "error").mockImplementation(() => {});
	const summary = await runIngestion("daily", { CACHE: cache, SNAPSHOTS: snapshots, DB: { batch } } as unknown as Env);
	expect(summary).toMatchObject([
		{ source: "unavailable", status: "failed", documents: 0, records: 0, error: { stage: "fetch", message: "HTTP 404" } },
		{ source: "empty", status: "empty", documents: 1, normalized: 0, records: 0 },
		{ source: "partial", status: "failed", documents: 2, normalized: 2, records: 1, error: { stage: "write" } },
		{ source: "written", status: "written", documents: 1, normalized: 1, records: 1 },
	]);
	expect(cache.put.mock.calls.map(([key]) => key)).toEqual(["source:lastrun:empty", "source:lastrun:written"]);
});
