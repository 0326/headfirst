import { afterEach, describe, expect, it, vi } from "vitest";
import { arxivAdapter } from "./arxiv";
import { hfDatasetsAdapter } from "./hf";
import { IngestRecord } from "../../shared/schema";
import { allenaiAdapter } from "./leaderboards";
import { roboarenaAdapter } from "./roboarena";
import { robochallengeAdapter } from "./robochallenge";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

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

describe("leaderboard adapters", () => {
	const raw = (body: string) => ({ url: "https://example.com/results", body, fetchedAt: "2026-11-28T00:00:00Z" });

	it("preserves the source score and CALVIN’s distinct scoring unit", () => {
		const body = `{"last_updated":"2026-10-20","results":[
			{"model":"calvin-model","display_name":"CALVIN model","benchmark":"calvin","overall_score":2.94,"date_added":"2026-10-03"},
			{"model":"libero_model","display_name":"LIBERO model","benchmark":"libero","overall_score":95.80,"date_added":"2026-10-02"},
			{"model":"null-model","display_name":"Nonstandard","benchmark":"libero","overall_score":null,"date_added":"2026-10-01"},
			{"model":"libero_model","display_name":"Older row","benchmark":"libero","overall_score":95,"date_added":"2026-10-01"}
		]}`;
		const records = allenaiAdapter.normalize(raw(body));
		expect(records).toHaveLength(4);
		expect(records[0]).toMatchObject({ type: "model", data: { slug: "allenai-libero_model", name: "LIBERO model" } });
		expect(records[2]).toMatchObject({
			type: "leaderboard",
			data: {
				benchmarkKey: "libero", successRate: 95.8, rank: null,
				provenance: { verbatimExcerpt: "95.80" },
			},
		});
		expect(records[3]).toMatchObject({ type: "leaderboard", data: { metric: "avg_len", score: 2.94, successRate: null } });
		expect(records.every((record) => IngestRecord.safeParse(record).success)).toBe(true);
	});

	it.each([allenaiAdapter, roboarenaAdapter, robochallengeAdapter])(
		"surfaces an upstream HTTP error from $key",
		async (adapter) => {
			vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
			await expect(adapter.fetchRaw({} as Env)).rejects.toThrow("HTTP 404");
		},
	);

	it("distinguishes an empty RoboArena board from a malformed response", () => {
		expect(roboarenaAdapter.normalize(raw('{"board":[]}'))).toEqual([]);
		expect(() => roboarenaAdapter.normalize(raw("{}"))).toThrow();
	});

	it("captures exact RoboChallenge score tokens and converts the success ratio", () => {
		const document = {
			...raw('[{"display_name":"Test","user_name":"Test org","score":56.80,"success_ratio":0.4333}]'),
			url: "https://robochallenge.ai/api/v2/leaderboard/leaderboard_table30_v2.json",
		};
		expect(robochallengeAdapter.normalize(document)[1]).toMatchObject({
			type: "leaderboard",
			data: {
				benchmarkKey: "robochallenge-table30-v2", score: 56.8, successRate: 43.33,
				provenance: { verbatimExcerpt: "56.80" },
			},
		});
	});

	it("reads the official arXiv abstract page when the Atom query is rate-limited", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		vi.stubGlobal("fetch", vi.fn(async (url: string) => {
			if (url.includes("export.arxiv.org")) return new Response(null, { status: 429 });
			if (url.includes("/list/")) return new Response(
				'<dl id="articles"><dt><a href="/abs/2611.34936" title="Abstract">arXiv</a></dt>' +
				'<dd><div class="list-title mathjax">Dexterous robot policies</div></dd></dl>',
			);
			return new Response(`<meta name="citation_arxiv_id" content="2611.34936">
				<meta name="citation_date" content="2026/11/25">
				<meta name="citation_title" content="Robotics &amp; learning">
				<meta name="citation_abstract" content="An upstream abstract.">`);
		}));
		const docs = await arxivAdapter.fetchRaw({} as Env);
		expect(docs).toHaveLength(1);
		expect(arxivAdapter.normalize(docs[0])[0]).toMatchObject({
			type: "paper", data: { arxivId: "2611.34936", title: "Robotics & learning", publishedAt: "2026-11-25" },
		});
	});
});

describe("hf adapter normalize", () => {
	it("retains LeRobot dimensions, counts and the original metadata URL", () => {
		const url = "https://huggingface.co/datasets/lerobot/libero/resolve/main/meta/info.json";
		const records = hfDatasetsAdapter.normalize({
			url, fetchedAt: "2026-11-28T00:00:00Z", context: { id: "lerobot/libero", downloads: 10 },
			body: JSON.stringify({
				fps: 30, total_episodes: 100, total_frames: 3000, robot_type: "panda", codebase_version: "v3.0",
				features: {
					"observation.images.camera": { dtype: "video", shape: [240, 320, 3], names: ["height", "width", "channel"] },
					action: { shape: [7] },
				},
			}),
		});
		expect(records[0]).toMatchObject({
			type: "dataset", data: {
				fps: 30, episodes: 100, cameras: 1, robotType: "panda", downloads: 10,
				metadata: { url, totalFrames: 3000, actionDim: 7, cameraResolutions: [{ width: 320, height: 240 }] },
			},
		});
		expect(IngestRecord.safeParse(records[0]).success).toBe(true);
	});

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
