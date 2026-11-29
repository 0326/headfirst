import { afterEach, describe, expect, it, vi } from "vitest";
import { arxivAdapter } from "./arxiv";
import { hfDatasetsAdapter } from "./hf";
import { IngestRecord } from "../../shared/schema";
import { allenaiAdapter } from "./leaderboards";
import { roboarenaAdapter } from "./roboarena";
import { robochallengeAdapter } from "./robochallenge";
import { newsRssAdapter } from "./rss";
import { githubAdapter } from "./github";
import { resolveCanonicalModel } from "./models";
import { prepareEventInsert } from "../db";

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

describe("canonical model resolution", () => {
	it("maps live π0.5 variants and strips source prefixes", () => {
		expect(resolveCanonicalModel({ source: "roboarena", rawId: "pi05_droid", displayName: "pi05_droid" }).slug).toBe("pi05");
		expect(resolveCanonicalModel({ source: "roboarena", rawId: "pi0_fast_droid", displayName: "pi0_fast_droid" }).slug).toBe("pi0-fast");
		expect(resolveCanonicalModel({ source: "allenai", rawId: "DOS_W1_PI05", displayName: "DOS_W1_PI05" }).slug).toBe("allenai-dos_w1_pi05");
	});

	it("only emits GitHub star milestones", () => {
		const body = (stars: number) => JSON.stringify({ full_name: "org/repo", stargazers_count: stars, pushed_at: "2026-11-28T00:00:00Z", html_url: "https://github.com/org/repo" });
		expect(githubAdapter.normalize({ url: "x", body: body(686), fetchedAt: "2026-11-28T00:00:00Z" })).toEqual([]);
		expect(githubAdapter.normalize({ url: "x", body: body(1000), fetchedAt: "2026-11-28T00:00:00Z" })).toHaveLength(1);
	});

	it("deduplicates URL-backed events across fetch timestamps", () => {
		let sql = "";
		const db = { prepare(statement: string) { sql = statement; return { bind: (...args: unknown[]) => ({ args }) }; } } as never;
		prepareEventInsert(db, {
			kind: "news", title: "HF Daily Paper — VLA", body: null,
			sourceKey: "community-hot", url: "https://huggingface.co/papers/1",
			occurredAt: "2026-11-29T01:00:00Z",
		} as never);
		expect(sql).toContain("url IS ? AND title = ?");
		expect(sql).not.toContain("occurred_at = ?");
	});
	const raw = (body: string, url = "https://example.com/results") => ({
		url,
		body,
		fetchedAt: "2026-11-28T00:00:00Z",
	});

	it("canonicalizes known policies across AllenAI, RoboChallenge, and RoboArena", () => {
		const allenai = allenaiAdapter.normalize(raw(JSON.stringify({
			last_updated: "2026-11-01",
			results: [
				{ model: "pi0_5", display_name: "π0.5", benchmark: "libero", overall_score: 91.2, date_added: "2026-11-01" },
				{ model: "unlisted_bot", display_name: "Unlisted Bot", benchmark: "libero", overall_score: 70.0, date_added: "2026-11-01" },
			],
		})));
		expect(allenai[0]).toMatchObject({
			type: "model",
			data: { slug: "pi05", name: "π0.5", org: "Physical Intelligence", paperArxivId: "2504.16054" },
		});
		expect(allenai[1]).toMatchObject({
			type: "model",
			data: { slug: "allenai-unlisted_bot", name: "Unlisted Bot" },
		});

		const robochallenge = robochallengeAdapter.normalize({
			...raw(JSON.stringify([
				{ display_name: "pi0.5", user_name: "rc_baseline", score: 61.84, success_ratio: 0.4267 },
				{ display_name: "Spirit v1.5", user_name: "Spirit AI", score: 66.09, success_ratio: 0.5033 },
				{ display_name: "Custom Bot", user_name: "Some Org", score: 40.0, success_ratio: 0.25 },
			])),
			url: "https://robochallenge.ai/api/v1/leaderboard/leaderboard_all.json",
		});
		const rcSlugs = robochallenge.filter((r) => r.type === "model").map((r) => r.data.slug);
		expect(rcSlugs).toEqual(["spirit-v15", "pi05", "robochallenge-some-org-custom-bot"]);
	});

	it("applies RoboArena displayNames before canonicalization without conflating balsomsoc", () => {
		const records = roboarenaAdapter.normalize(raw(JSON.stringify({
			last_updated: "2026-11-01",
			board: [
				{ policy: "j2-vla", score: 1210, num_evals: 40 },
				{ policy: "dreaming_zebra", score: 1180, num_evals: 35 },
				{ policy: "yckmtchl", score: 1150, num_evals: 30 },
				{ policy: "cosmos3-nano-policy", score: 1120, num_evals: 25 },
				{ policy: "mystery-policy", score: 1090, num_evals: 20 },
			],
		})));
		const models = records.filter((r) => r.type === "model").map((r) => ({ slug: r.data.slug, name: r.data.name }));
		expect(models).toEqual([
			{ slug: "spirit-v16", name: "Spirit v1.6" },
			{ slug: "dreamzero", name: "DreamZero" },
			{ slug: "cosmos3-nano-policy", name: "Cosmos3-Nano-Policy" },
			{ slug: "roboarena-balsomsoc", name: "balsomsoc" },
			{ slug: "roboarena-mystery-policy", name: "mystery-policy" },
		]);
	});
});

describe("newsRssAdapter", () => {
	it("parses RSS 2.0 news, filters non-robotics items, and classifies funding/release/news", () => {
		const rss = `<?xml version="1.0" encoding="UTF-8"?>
		<rss version="2.0"><channel>
			<item>
				<title>Startup raises $50 million Series A for humanoid robot policies</title>
				<link>https://example.com/funding</link>
				<pubDate>Tue, 24 Nov 2026 12:00:00 GMT</pubDate>
				<description><![CDATA[<p>Embodied AI team scales <b>manipulation</b>.</p>]]></description>
			</item>
			<item>
				<title>Unrelated cloud database update</title>
				<link>https://example.com/db</link>
				<pubDate>Tue, 24 Nov 2026 10:00:00 GMT</pubDate>
				<description>SQL improvements.</description>
			</item>
			<item>
				<title>Open-source LeRobot v2.1 policy checkpoint</title>
				<link>https://example.com/release</link>
				<pubDate>Mon, 23 Nov 2026 09:00:00 GMT</pubDate>
				<description>New VLA checkpoint for manipulation.</description>
			</item>
			<item>
				<title>Dexterous manipulation benchmarks in 2026</title>
				<link>https://example.com/news</link>
				<pubDate>Sun, 22 Nov 2026 09:00:00 GMT</pubDate>
				<description>Survey of real-robot evals.</description>
			</item>
		</channel></rss>`;

		const records = newsRssAdapter.normalize({
			url: "https://www.therobotreport.com/feed/",
			body: rss,
			fetchedAt: "2026-11-28T00:00:00Z",
		});
		expect(records).toHaveLength(3);
		expect(records.map((r) => r.type === "event" && r.data.kind)).toEqual(["funding", "release", "news"]);
		if (records[0].type === "event") {
			expect(records[0].data.body).toBe("Embodied AI team scales manipulation.");
		}
		expect(records.every((r) => IngestRecord.safeParse(r).success)).toBe(true);
	});

	it("parses GitHub Atom releases and preserves partial fetch resilience", async () => {
		const atom = `<?xml version="1.0" encoding="UTF-8"?>
		<feed xmlns="http://www.w3.org/2005/Atom">
			<entry>
				<title>v0.4.0</title>
				<link rel="alternate" href="/huggingface/lerobot/releases/tag/v0.4.0"/>
				<updated>2026-11-25T10:00:00Z</updated>
				<content type="html">&lt;p&gt;Added SmolVLA support.&lt;/p&gt;</content>
			</entry>
		</feed>`;
		const releaseRecords = newsRssAdapter.normalize({
			url: "https://github.com/huggingface/lerobot/releases.atom",
			body: atom,
			fetchedAt: "2026-11-28T00:00:00Z",
		});
		expect(releaseRecords).toHaveLength(1);
		expect(releaseRecords[0]).toMatchObject({
			type: "event",
			data: {
				kind: "release",
				title: "huggingface/lerobot v0.4.0",
				url: "https://github.com/huggingface/lerobot/releases/tag/v0.4.0",
			},
		});

		vi.spyOn(console, "warn").mockImplementation(() => {});
		vi.stubGlobal("fetch", vi.fn(async (url: string) => {
			if (url.includes("lerobot")) return new Response(atom, { status: 200 });
			return new Response(null, { status: 500 });
		}));
		const docs = await newsRssAdapter.fetchRaw({} as Env);
		expect(docs).toHaveLength(1);
		expect(docs[0].url).toContain("lerobot");
	});
});
