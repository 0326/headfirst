import { describe, expect, it } from "vitest";
import { listNewsItems } from "./index";

describe("listNewsItems", () => {
	it("loads and deduplicates large feeds within D1's bound parameter limit", async () => {
		const items = Array.from({ length: 161 }, (_, i) => ({
			id: i,
			url_hash: `item-${i}`,
			story_key: `story-${i}`,
			is_featured: 1,
			ai_score: 80,
			published_at: "2026-12-04T10:00:00.000Z",
		}));
		const related = { ...items[120], id: 500, url_hash: "related", ai_score: 70 };
		const batchSizes: number[] = [];
		const db = {
			prepare(sql: string) {
				return {
					bind(...values: unknown[]) {
						const byStory = sql.includes("story_key IN");
						if (byStory) {
							if (values.length > 100) throw new Error("D1: too many SQL variables");
							batchSizes.push(values.length);
						}
						return {
							all: async () => ({
								results: byStory
									? [...items, related].filter((row) => values.includes(row.story_key))
									: items,
							}),
						};
					},
				};
			},
		} as unknown as D1Database;

		const result = await listNewsItems(db, { limit: 150 });
		expect(batchSizes).toEqual([100, 61]);
		expect(result).toHaveLength(150);
		expect(result[120]).toMatchObject({ urlHash: "item-120", relatedCount: 1 });
		expect(result[120].relatedItems[0].id).toBe(500);
	});
});
