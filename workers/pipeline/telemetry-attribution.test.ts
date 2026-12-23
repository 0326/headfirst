import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildIntelligenceSnapshot } from "./intelligence";
import { ingestTelemetryBatch, TelemetryBatchPayload } from "./telemetry";

const { DatabaseSync: SQLiteDatabase } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

// Execute the production SQL against the actual migration with a minimal D1 adapter.
function asD1(sqlite: DatabaseSync): D1Database {
	interface Statement {
		bind(...values: SQLInputValue[]): Statement;
		run(): Promise<{ meta: { changes: number } }>;
		first(): Promise<Record<string, unknown> | null>;
		all(): Promise<{ results: Record<string, unknown>[] }>;
	}
	function prepare(sql: string): Statement {
		const statement = sqlite.prepare(sql);
		let params: SQLInputValue[] = [];
		return {
			bind(...values: SQLInputValue[]): Statement {
				params = values;
				return this;
			},
			async run() {
				return { meta: { changes: Number(statement.run(...params).changes) } };
			},
			async first() {
				return statement.get(...params) ?? null;
			},
			async all() {
				return { results: statement.all(...params) };
			},
		};
	}
	return {
		prepare,
		async batch(statements: Statement[]) {
			return Promise.all(statements.map((statement) => statement.run()));
		},
	} as unknown as D1Database;
}

const request = new Request("https://headfirst.tech/api/v1/telemetry", {
	headers: {
		"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/128.0 Safari/537.36",
		"CF-Connecting-IP": "203.0.113.42",
	},
});
const day = new Date("2026-12-22T11:00:00Z");

describe("document landing attribution (v2)", () => {
	let sqlite: DatabaseSync;
	let db: D1Database;
	beforeEach(() => {
		sqlite = new SQLiteDatabase(":memory:");
		sqlite.exec(readFileSync(new URL("../../migrations/0005_intelligence_loop.sql", import.meta.url), "utf8"));
		db = asD1(sqlite);
	});
	afterEach(() => sqlite.close());

	function row(kind: string, target: string) {
		const result = sqlite.prepare("SELECT impressions, uv_count FROM telemetry_daily_metrics WHERE day = ? AND metric_kind = ? AND target_key = ?").get("2026-12-22", kind, target);
		return result ? { ...result } : undefined;
	}

	it("counts a Google arrival and two SPA views as 3 PV but only 1 Google landing", async () => {
		const events = TelemetryBatchPayload.parse({ events: [
			{ kind: "pageview", target: "/", landing: true, referrer: "https://www.google.com/" },
			{ kind: "pageview", target: "/models" },
			{ kind: "pageview", target: "/news/abc" },
		] }).events;
		expect((await ingestTelemetryBatch(db, request, events, { now: day })).accepted).toBe(3);
		expect(row("route", "__all__")).toEqual({ impressions: 3, uv_count: 1 });
		expect(row("referrer_landing_v2", "google")).toEqual({ impressions: 1, uv_count: 1 });
		expect(row("referrer_landing_v2", "unknown")).toBeUndefined();
		expect(row("referrer", "direct")).toBeUndefined();
	});

	it("counts only marked no-referrer landings as unknown and omits internal and legacy events", async () => {
		await ingestTelemetryBatch(db, request, TelemetryBatchPayload.parse({ events: [
			{ kind: "pageview", target: "/", landing: true },
			{ kind: "pageview", target: "/topics", landing: true, referrer: "https://en.headfirst.tech/" },
			{ kind: "pageview", target: "/models", referrer: "https://www.google.com/" },
			{ kind: "pageview", target: "/papers", landing: false, referrer: "https://www.bing.com/" },
			{ kind: "pageview", target: "/about" },
		] }).events, { now: day });
		expect(row("route", "__all__")).toEqual({ impressions: 5, uv_count: 1 });
		expect(row("referrer_landing_v2", "unknown")).toEqual({ impressions: 1, uv_count: 1 });
		expect(row("referrer_landing_v2", "google")).toBeUndefined();
		expect(row("referrer_landing_v2", "bing")).toBeUndefined();
	});

	it("keeps daily channel deduplication while counting distinct landing events", async () => {
		const event = { kind: "pageview" as const, target: "/", landing: true, referrer: "https://www.google.com/" };
		await ingestTelemetryBatch(db, request, [event, event], { now: day });
		expect(row("referrer_landing_v2", "google")).toEqual({ impressions: 2, uv_count: 1 });
	});

	it("reports complete UTC days only and excludes the old attribution series", async () => {
		const insert = sqlite.prepare("INSERT INTO telemetry_daily_metrics (day, metric_kind, target_key, impressions, uv_count, clicks) VALUES (?, ?, ?, ?, ?, 0)");
		for (const [date, pv] of [["2026-12-15", 3], ["2026-12-16", 5], ["2026-12-22", 7], ["2026-12-23", 100]] as const) {
			insert.run(date, "route", "__all__", pv, pv);
			insert.run(date, "route", "/", pv, pv);
			insert.run(date, "referrer_landing_v2", "google", pv, pv);
		}
		insert.run("2026-12-22", "referrer", "direct", 500, 500);
		insert.run("2026-12-23", "module", "today", 999, 999);
		insert.run("2026-12-23", "zero_query", "today", 999, 999);
		const snapshot = await buildIntelligenceSnapshot(db, new Date("2026-12-23T13:12:00Z"));
		expect(snapshot.traffic.uv7d).toBe(12);
		expect(snapshot.traffic.prevUv7d).toBe(3);
		expect(snapshot.traffic.topRoutes).toEqual([{ route: "/", pv: 12, uv: 12 }]);
		expect(snapshot.traffic.referrers).toEqual([{ channel: "google", pv: 12, uv: 12, sharePct: 100 }]);
		expect(snapshot.modules).toEqual([]);
		expect(snapshot.zeroQueries).toEqual([]);
	});
});
