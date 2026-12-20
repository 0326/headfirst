import { describe, expect, it } from "vitest";
import { listLeaderboard, listLeaderboardForModel } from "./index";

const old = "2026-11-28T07:34:11.314726Z";
const current = "2026-12-20T05:30:23.956603Z";

function row(slug: string, evaluatedAt = current, overrides: Record<string, unknown> = {}) {
	return {
		model_slug: slug, model_name: slug, evaluated_at: evaluatedAt,
		benchmark_key: "roboarena", benchmark_kind: "real", metric: "elo",
		prov_source: "roboarena", prov_verified: 1, rank: 2, score: 1735, ...overrides,
	};
}

function database(...rows: ReturnType<typeof row>[]): D1Database {
	return {
		prepare: (sql: string) => ({
			bind: (...values: string[]) => ({
				all: async () => ({
					results: rows.filter((entry) =>
						(!sql.includes("b.kind = ?") || entry.benchmark_kind === values[0]) &&
						(!sql.includes("le.model_slug = ?") || entry.model_slug === values.at(-1)),
					),
				}),
			}),
		}),
	} as unknown as D1Database;
}

describe("current RoboArena leaderboard", () => {
	const alias = row("roboarena-dreaming-zebra", old);
	const replacement = row("dreamzero");
	it("hides just the two superseded aliases in real and aggregate views, preserving order and ranks", async () => {
		const cosmos = row("cosmos3-nano-policy", current, { rank: 22, score: 1299 });
		const tie = row("unrelated", current, { model_name: "dreamzero" });
		const db = database(alias, replacement, tie, cosmos, row("roboarena-cosmos3-nano-policy", current));
		for (const options of [{}, { kind: "real" as const }]) {
			expect((await listLeaderboard(db, options)).map((entry) => [entry.modelSlug, entry.rank, entry.score])).toEqual([
				["dreamzero", 2, 1735], ["unrelated", 2, 1735], ["cosmos3-nano-policy", 22, 1299],
			]);
		}
		expect(await listLeaderboardForModel(db, alias.model_slug)).toMatchObject([{ modelSlug: alias.model_slug }]);
	});
	it("keeps the legacy entry without an equally recent verified same-source counterpart", async () => {
		for (const other of [
			[], [row("dreamzero", "2026-11-27")], [row("dreamzero", "bad-date")],
			[row("dreamzero", current, { prov_source: "arxiv" })],
			[row("dreamzero", current, { prov_verified: 0 })],
			[row("dreamzero", current, { benchmark_key: "other" })],
			[row("dreamzero", current, { metric: "success_rate" })],
		]) {
			const rows = await listLeaderboard(database(alias, ...other));
			expect(rows.some((entry) => entry.modelSlug === alias.model_slug)).toBe(true);
		}
	});
	it("preserves separate unverified or differently scoped results", async () => {
		const cases = [
			row(alias.model_slug, old, { prov_source: "arxiv", prov_verified: 0 }),
			row(alias.model_slug, old, { benchmark_key: "other" }),
			row(alias.model_slug, old, { metric: "success_rate" }),
		];
		for (const entry of cases) expect(await listLeaderboard(database(entry, replacement))).toHaveLength(2);
	});
});
