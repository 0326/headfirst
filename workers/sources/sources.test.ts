import { describe, expect, it } from "vitest";
import { arxivAdapter } from "./arxiv";
import { hfDatasetsAdapter } from "./hf";
import { IngestRecord } from "../../shared/schema";

describe("arxiv adapter normalize", () => {
	const xml = `<?xml version="1.0"?><feed>
	<entry>
		<id>http://arxiv.org/abs/2510.17950v1</id>
		<title>RoboChallenge: A Real-Robot Benchmark</title>
		<summary>We introduce a committee-governed real-robot suite.</summary>
		<published>2025-10-20T00:00:00Z</published>
	</entry>
	<entry>
		<id>http://arxiv.org/abs/2506.18123v2</id>
		<title>RoboArena</title>
		<summary>Crowd-sourced real-world evaluation.</summary>
		<published>2025-06-22T00:00:00Z</published>
	</entry></feed>`;

	it("parses Atom entries into paper IngestRecords", () => {
		const records = arxivAdapter.normalize({
			url: "x",
			body: xml,
			fetchedAt: "2026-06-01T00:00:00Z",
		});
		expect(records).toHaveLength(2);
		expect(records[0].type).toBe("paper");
		if (records[0].type === "paper") {
			expect(records[0].data.arxivId).toBe("2510.17950");
			expect(records[0].data.title).toContain("RoboChallenge");
			expect(records[0].data.classifiedAt).toBeNull();
		}
	});

	it("emits records that satisfy the IngestRecord schema", () => {
		const records = arxivAdapter.normalize({
			url: "x",
			body: xml,
			fetchedAt: "2026-06-01T00:00:00Z",
		});
		for (const r of records) {
			expect(IngestRecord.safeParse(r).success).toBe(true);
		}
	});
});

describe("hf adapter normalize", () => {
	it("maps Hub metadata to Dataset records", () => {
		const body = JSON.stringify([
			{
				id: "lerobot/droid",
				downloads: 88000,
				lastModified: "2026-04-20T00:00:00Z",
				tags: ["robot:franka"],
				cardData: { fps: 15, license: "mit", total_episodes: 76000 },
			},
		]);
		const records = hfDatasetsAdapter.normalize({
			url: "x",
			body,
			fetchedAt: "2026-06-01T00:00:00Z",
		});
		expect(records).toHaveLength(1);
		if (records[0].type === "dataset") {
			expect(records[0].data.hubId).toBe("lerobot/droid");
			expect(records[0].data.robotType).toBe("franka");
			expect(records[0].data.fps).toBe(15);
			expect(records[0].data.episodes).toBe(76000);
			expect(records[0].data.downloads).toBe(88000);
		}
		expect(IngestRecord.safeParse(records[0]).success).toBe(true);
	});
});
