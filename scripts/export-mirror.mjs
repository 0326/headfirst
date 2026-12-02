#!/usr/bin/env node
// Export the open-data dumps and generate a human-readable Markdown scoreboard
// into ./open-data/ (overrideable via OUT_DIR). Pulls live /data/*.json and
// /api/v1/hot endpoints, writes dated CC-BY-4.0 JSON snapshots + open-data/README.md.
//
//   BASE_URL=https://headfirst.tech node scripts/export-mirror.mjs
//
// Defaults to the local dev server. CC-BY-4.0.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:5173").replace(/\/+$/, "");
const SITE_URL = (process.env.SITE_URL ?? "https://headfirst.tech").replace(/\/+$/, "");
const OUT = join(process.cwd(), process.env.OUT_DIR ?? "open-data");

async function main() {
	await mkdir(OUT, { recursive: true });
	const index = await fetchJson(`${BASE_URL}/data/index.json`);
	const generatedAt = new Date().toISOString();
	const manifest = {
		generatedAt,
		siteUrl: SITE_URL,
		license: "CC-BY-4.0",
		files: [],
	};

	const payloads = {};

	for (const dump of index.dumps ?? []) {
		const data = await fetchJson(dump.url);
		const file = `${dump.name}.json`;
		await writeFile(join(OUT, file), `${JSON.stringify(data, null, 2)}\n`);
		payloads[dump.name] = data;
		manifest.files.push({
			name: dump.name,
			file,
			count: data.count ?? null,
		});
		console.log(`wrote ${file} (${data.count ?? "?"} rows)`);
	}

	let hotStories = [];
	try {
		const hot = await fetchJson(`${BASE_URL}/api/v1/hot?limit=10`);
		if (Array.isArray(hot.stories)) {
			hotStories = hot.stories;
			await writeFile(join(OUT, "hot.json"), `${JSON.stringify(hot, null, 2)}\n`);
			manifest.files.push({ name: "hot", file: "hot.json", count: hotStories.length });
			console.log(`wrote hot.json (${hotStories.length} stories)`);
		}
	} catch (err) {
		console.warn(`skipped /api/v1/hot: ${err instanceof Error ? err.message : String(err)}`);
	}

	await writeFile(join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
	const readme = renderReadme({ generatedAt, payloads, hotStories, manifest });
	await writeFile(join(OUT, "README.md"), readme);
	console.log(`wrote open-data/manifest.json & open-data/README.md (${manifest.files.length} dumps)`);
}

function esc(value) {
	if (value == null) return "—";
	return String(value)
		.replace(/\r?\n+/g, " ")
		.replace(/\|/g, "\\|")
		.trim() || "—";
}

function fmtNum(n) {
	if (n == null || !Number.isFinite(Number(n))) return "—";
	return Number(n).toLocaleString("en-US");
}

function fmtMetric(entry) {
	if (entry.successRate != null) {
		const v = Number(entry.successRate);
		const pct = v <= 1 ? (v * 100).toFixed(1) : v.toFixed(1);
		return `${pct}%`;
	}
	if (entry.score != null) return String(Number(entry.score).toFixed(2));
	return "—";
}

function renderLeaderboardSection(entries) {
	if (!entries.length) return "_No leaderboard entries in this snapshot._\n";

	const byBenchmark = new Map();
	for (const row of entries) {
		const key = row.benchmarkKey ?? "unknown";
		if (!byBenchmark.has(key)) {
			byBenchmark.set(key, {
				name: row.benchmarkName ?? key,
				kind: row.benchmarkKind ?? "real",
				rows: [],
			});
		}
		byBenchmark.get(key).rows.push(row);
	}

	const sections = [];
	const groups = [...byBenchmark.values()].sort((a, b) => {
		if (a.kind !== b.kind) return a.kind === "real" ? -1 : 1;
		return a.name.localeCompare(b.name);
	});

	for (const group of groups) {
		const kindLabel = group.kind === "real" ? "Real-World" : "Simulation";
		const top = group.rows.slice(0, 8);
		const lines = [
			`### ${esc(group.name)} (\`${kindLabel}\`)`,
			"",
			"| Rank | Model | Metric | Score / SR | Evaluated | Source |",
			"| ---: | :--- | :--- | ---: | :--- | :--- |",
		];
		for (const row of top) {
			const rank = row.rank != null ? `#${row.rank}` : "—";
			const modelLink = `[${esc(row.modelName ?? row.modelSlug)}](${SITE_URL}/models/${encodeURIComponent(row.modelSlug)})`;
			const verified = row.provenance?.verified === false ? " *(unverified)*" : "";
			const srcUrl = row.provenance?.url;
			const src = srcUrl ? `[Link](${srcUrl})` : "—";
			const date = (row.evaluatedAt ?? "").slice(0, 10) || "—";
			lines.push(
				`| ${rank} | ${modelLink}${verified} | ${esc(row.metric)} | ${fmtMetric(row)} | ${date} | ${src} |`,
			);
		}
		sections.push(lines.join("\n"));
	}

	return `${sections.join("\n\n")}\n`;
}

function renderHotSection(stories) {
	if (!stories.length) return "_No hot stories in this snapshot._\n";
	const lines = [
		"| # | Story | Sources | Score | Date |",
		"| ---: | :--- | ---: | ---: | :--- |",
	];
	stories.slice(0, 10).forEach((story, idx) => {
		const lead = story.lead ?? {};
		const title = esc(lead.titleZh || lead.rawTitle || story.storyKey);
		const url = lead.url ? `[${title}](${lead.url})` : title;
		const date = (story.latestPublishedAt ?? lead.publishedAt ?? "").slice(0, 10) || "—";
		lines.push(
			`| ${idx + 1} | ${url} | ${story.sourceCount ?? 1} | ${story.maxScore ?? "—"} | ${date} |`,
		);
	});
	return `${lines.join("\n")}\n`;
}

function renderDatasetsSection(datasets) {
	if (!datasets.length) return "_No datasets in this snapshot._\n";
	const sorted = [...datasets]
		.sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1))
		.slice(0, 10);
	const lines = [
		"| Dataset | Robot | Episodes | FPS | Downloads | License |",
		"| :--- | :--- | ---: | ---: | ---: | :--- |",
	];
	for (const d of sorted) {
		const url = d.metadata?.url ?? `https://huggingface.co/datasets/${d.hubId}`;
		lines.push(
			`| [${esc(d.name || d.hubId)}](${url}) | ${esc(d.robotType)} | ${fmtNum(d.episodes)} | ${d.fps ?? "—"} | ${fmtNum(d.downloads)} | ${esc(d.license)} |`,
		);
	}
	return `${lines.join("\n")}\n`;
}

function renderPapersSection(papers) {
	if (!papers.length) return "_No papers in this snapshot._\n";
	const lines = [
		"| Date | Paper | Embodiment | Benchmarks |",
		"| :--- | :--- | :--- | :--- |",
	];
	for (const p of papers.slice(0, 10)) {
		const date = (p.publishedAt ?? "").slice(0, 10) || "—";
		const url = `https://arxiv.org/abs/${encodeURIComponent(p.arxivId)}`;
		const benches = Array.isArray(p.benchmarks) && p.benchmarks.length ? p.benchmarks.join(", ") : "—";
		lines.push(
			`| ${date} | [${esc(p.title)}](${url}) | ${esc(p.embodiment)} | ${esc(benches)} |`,
		);
	}
	return `${lines.join("\n")}\n`;
}

function renderReadme({ generatedAt, payloads, hotStories, manifest }) {
	const leaderboard = payloads.leaderboard?.entries ?? [];
	const datasets = payloads.datasets?.datasets ?? [];
	const models = payloads.models?.models ?? [];
	const papers = payloads.papers?.papers ?? [];
	const dateStr = generatedAt.slice(0, 10);

	const fileRows = manifest.files
		.map((f) => `| [\`${f.file}\`](./${f.file}) | ${f.name} | ${fmtNum(f.count)} |`)
		.join("\n");

	return `# 头号前沿 · Embodied AI Open Data & Scoreboard

> Auto-updated daily snapshot from **[headfirst.tech](${SITE_URL})** (具身智能第一站 · First in Embodied AI).
>
> **Last updated:** \`${dateStr}\` (\`${generatedAt}\`) · **License:** CC-BY-4.0 · **Interactive Explorer:** [${SITE_URL}/leaderboards](${SITE_URL}/leaderboards)

- **Tracked:** ${fmtNum(leaderboard.length)} benchmark rows · ${fmtNum(models.length)} models · ${fmtNum(datasets.length)} datasets · ${fmtNum(papers.length)} papers
- **Live Feeds & Agent Discovery:** [\`/llms.txt\`](${SITE_URL}/llms.txt) · [\`/api/v1/hot\`](${SITE_URL}/api/v1/hot) · [\`/api/v1/news\`](${SITE_URL}/api/v1/news) · [\`/feed.xml\`](${SITE_URL}/feed.xml)
- **Found a wrong score or missing model?** Open a GitHub Issue or use the report button on [headfirst.tech](${SITE_URL}/leaderboards).

---

## Hot Embodied AI Stories

${renderHotSection(hotStories)}
> Full clustered feed & daily digest: **[headfirst.tech/hot](${SITE_URL}/hot)** · **[headfirst.tech/digest](${SITE_URL}/digest)**

---

## Cross-Benchmark Leaderboards

> **Honesty note:** Scores across different benchmarks and evaluation protocols are **not directly comparable**. Every row carries provenance metadata in [\`leaderboard.json\`](./leaderboard.json).

${renderLeaderboardSection(leaderboard)}
---

## Top Robotics / LeRobot Datasets

${renderDatasetsSection(datasets)}
> Filter by robot type, FPS, cameras & episodes: **[headfirst.tech/datasets](${SITE_URL}/datasets)**

---

## Latest Embodied AI & VLA Papers

${renderPapersSection(papers)}
> Full auto-classified paper stream: **[headfirst.tech/papers](${SITE_URL}/papers)**

---

## Open Data Files (CC-BY-4.0)

| File | Dump | Rows |
| :--- | :--- | ---: |
${fileRows}
| [\`manifest.json\`](./manifest.json) | Snapshot manifest | — |
`;
}

async function fetchJson(url) {
	const res = await fetch(url, {
		headers: { Accept: "application/json", "User-Agent": "headfirst-open-data-mirror/1.0" },
	});
	if (!res.ok) throw new Error(`${url} -> ${res.status}`);
	return res.json();
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
