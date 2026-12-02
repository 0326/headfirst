#!/usr/bin/env node
// Export the open-data dumps and generate bilingual Markdown scoreboards
// (open-data/README.md in English + open-data/README.zh-CN.md in Chinese).
// Pulls live /data/*.json and /api/v1/hot endpoints and writes dated CC-BY-4.0 snapshots.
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
	await writeFile(
		join(OUT, "README.md"),
		renderReadme({ lang: "en", generatedAt, payloads, hotStories, manifest }),
	);
	await writeFile(
		join(OUT, "README.zh-CN.md"),
		renderReadme({ lang: "zh", generatedAt, payloads, hotStories, manifest }),
	);
	console.log(`wrote open-data/manifest.json, README.md & README.zh-CN.md (${manifest.files.length} dumps)`);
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

function renderLeaderboardSection(entries, lang) {
	const zh = lang === "zh";
	if (!entries.length) {
		return zh ? "_当前快照暂无榜单数据。_\n" : "_No leaderboard entries in this snapshot._\n";
	}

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
		const kindLabel = group.kind === "real"
			? (zh ? "真实世界" : "Real-World")
			: (zh ? "仿真环境" : "Simulation");
		const top = group.rows.slice(0, 8);
		const header = zh
			? "| 排名 | 模型 | 指标 | 分数 / 成功率 | 评测日期 | 来源 |"
			: "| Rank | Model | Metric | Score / SR | Evaluated | Source |";
		const lines = [
			`### ${esc(group.name)} (\`${kindLabel}\`)`,
			"",
			header,
			"| ---: | :--- | :--- | ---: | :--- | :--- |",
		];
		for (const row of top) {
			const rank = row.rank != null ? `#${row.rank}` : "—";
			const modelLink = `[${esc(row.modelName ?? row.modelSlug)}](${SITE_URL}/models/${encodeURIComponent(row.modelSlug)})`;
			const verified = row.provenance?.verified === false
				? (zh ? " *(待核实)*" : " *(unverified)*")
				: "";
			const srcUrl = row.provenance?.url;
			const src = srcUrl ? `[${zh ? "出处" : "Link"}](${srcUrl})` : "—";
			const date = (row.evaluatedAt ?? "").slice(0, 10) || "—";
			lines.push(
				`| ${rank} | ${modelLink}${verified} | ${esc(row.metric)} | ${fmtMetric(row)} | ${date} | ${src} |`,
			);
		}
		sections.push(lines.join("\n"));
	}

	return `${sections.join("\n\n")}\n`;
}

function renderHotSection(stories, lang) {
	const zh = lang === "zh";
	if (!stories.length) {
		return zh ? "_当前快照暂无热点事件。_\n" : "_No hot stories in this snapshot._\n";
	}
	const header = zh
		? "| # | 热点事件 | 信源数 | AI 评分 | 日期 |"
		: "| # | Story | Sources | AI Score | Date |";
	const lines = [header, "| ---: | :--- | ---: | ---: | :--- |"];
	stories.slice(0, 10).forEach((story, idx) => {
		const lead = story.lead ?? {};
		const title = zh
			? esc(lead.titleZh || lead.rawTitle || story.storyKey)
			: esc(lead.titleEn || lead.rawTitle || lead.titleZh || story.storyKey);
		const url = lead.url ? `[${title}](${lead.url})` : title;
		const date = (story.latestPublishedAt ?? lead.publishedAt ?? "").slice(0, 10) || "—";
		lines.push(
			`| ${idx + 1} | ${url} | ${story.sourceCount ?? 1} | ${story.maxScore ?? "—"} | ${date} |`,
		);
	});
	return `${lines.join("\n")}\n`;
}

function renderDatasetsSection(datasets, lang) {
	const zh = lang === "zh";
	if (!datasets.length) {
		return zh ? "_当前快照暂无数据集记录。_\n" : "_No datasets in this snapshot._\n";
	}
	const sorted = [...datasets]
		.sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1))
		.slice(0, 10);
	const header = zh
		? "| 数据集 | 本体类型 | Episodes | FPS | 下载量 | 协议 |"
		: "| Dataset | Robot | Episodes | FPS | Downloads | License |";
	const lines = [header, "| :--- | :--- | ---: | ---: | ---: | :--- |"];
	for (const d of sorted) {
		const url = d.metadata?.url ?? `https://huggingface.co/datasets/${d.hubId}`;
		lines.push(
			`| [${esc(d.name || d.hubId)}](${url}) | ${esc(d.robotType)} | ${fmtNum(d.episodes)} | ${d.fps ?? "—"} | ${fmtNum(d.downloads)} | ${esc(d.license)} |`,
		);
	}
	return `${lines.join("\n")}\n`;
}

function renderPapersSection(papers, lang) {
	const zh = lang === "zh";
	if (!papers.length) {
		return zh ? "_当前快照暂无论文记录。_\n" : "_No papers in this snapshot._\n";
	}
	const header = zh
		? "| 日期 | 论文标题 | 本体 | 涉及基准 |"
		: "| Date | Paper | Embodiment | Benchmarks |";
	const lines = [header, "| :--- | :--- | :--- | :--- |"];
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

function renderReadme({ lang, generatedAt, payloads, hotStories, manifest }) {
	const zh = lang === "zh";
	const leaderboard = payloads.leaderboard?.entries ?? [];
	const datasets = payloads.datasets?.datasets ?? [];
	const models = payloads.models?.models ?? [];
	const papers = payloads.papers?.papers ?? [];
	const dateStr = generatedAt.slice(0, 10);

	const fileRows = manifest.files
		.map((f) => `| [\`${f.file}\`](./${f.file}) | ${f.name} | ${fmtNum(f.count)} |`)
		.join("\n");

	if (zh) {
		return `# 头号前沿 · 具身智能开放数据与实时榜单快照

[English](./README.md) · **简体中文** · [返回仓库主页](../README.zh-CN.md) · [访问线上交互版](${SITE_URL}/leaderboards)

> 本目录由 GitHub Actions 每日自动从 **[headfirst.tech](${SITE_URL})（头号前沿 · 具身智能第一站）** 拉取并同步。
>
> **最后更新**：\`${dateStr}\`（\`${generatedAt}\`）· **数据协议**：CC-BY-4.0

- **当前收录**：${fmtNum(leaderboard.length)} 条基准评测 · ${fmtNum(models.length)} 个模型 · ${fmtNum(datasets.length)} 个数据集 · ${fmtNum(papers.length)} 篇论文
- **实时接口与 Agent 发现**：[\`/llms.txt\`](${SITE_URL}/llms.txt) · [\`/api/v1/hot\`](${SITE_URL}/api/v1/hot) · [\`/api/v1/news\`](${SITE_URL}/api/v1/news) · [\`/feed.xml\`](${SITE_URL}/feed.xml)
- **发现分数错误或模型遗漏？** 欢迎提 GitHub Issue，或直接在 [headfirst.tech](${SITE_URL}/leaderboards) 点击纠错按钮。

---

## 今日具身热点事件

${renderHotSection(hotStories, "zh")}
> 完整聚簇热点与每日简报：**[headfirst.tech/hot](${SITE_URL}/hot)** · **[headfirst.tech/digest](${SITE_URL}/digest)**

---

## 跨基准机器人策略榜单

> **可比性说明**：不同基准与评测协议的分数**不可直接横向比较**。每条记录的逐字出处与置信度元数据见 [\`leaderboard.json\`](./leaderboard.json)。

${renderLeaderboardSection(leaderboard, "zh")}
---

## 热门机器人 / LeRobot 数据集

${renderDatasetsSection(datasets, "zh")}
> 按本体类型、FPS、相机数与 Episodes 筛选：**[headfirst.tech/datasets](${SITE_URL}/datasets)**

---

## 最新具身智能与 VLA 论文

${renderPapersSection(papers, "zh")}
> 查看完整自动分类论文流：**[headfirst.tech/papers](${SITE_URL}/papers)**

---

## 开放数据文件清单（CC-BY-4.0）

| 文件 | 数据集 | 记录数 |
| :--- | :--- | ---: |
${fileRows}
| [\`manifest.json\`](./manifest.json) | 快照元信息 | — |
`;
	}

	return `# headfirst.tech · Embodied AI Open Data & Scoreboard

**English** · [简体中文](./README.zh-CN.md) · [Repository Home](../README.md) · [Interactive Explorer](${SITE_URL}/leaderboards)

> Auto-updated daily snapshot from **[headfirst.tech](${SITE_URL})** (*First in Embodied AI*).
>
> **Last updated:** \`${dateStr}\` (\`${generatedAt}\`) · **License:** CC-BY-4.0

- **Tracked:** ${fmtNum(leaderboard.length)} benchmark rows · ${fmtNum(models.length)} models · ${fmtNum(datasets.length)} datasets · ${fmtNum(papers.length)} papers
- **Live Feeds & Agent Discovery:** [\`/llms.txt\`](${SITE_URL}/llms.txt) · [\`/api/v1/hot\`](${SITE_URL}/api/v1/hot) · [\`/api/v1/news\`](${SITE_URL}/api/v1/news) · [\`/feed.xml\`](${SITE_URL}/feed.xml)
- **Found a wrong score or missing model?** Open a GitHub Issue or use the report button on [headfirst.tech](${SITE_URL}/leaderboards).

---

## Hot Embodied AI Stories

${renderHotSection(hotStories, "en")}
> Full clustered feed & daily digest: **[headfirst.tech/hot](${SITE_URL}/hot)** · **[headfirst.tech/digest](${SITE_URL}/digest)**

---

## Cross-Benchmark Leaderboards

> **Honesty note:** Scores across different benchmarks and evaluation protocols are **not directly comparable**. Every row carries provenance metadata in [\`leaderboard.json\`](./leaderboard.json).

${renderLeaderboardSection(leaderboard, "en")}
---

## Top Robotics / LeRobot Datasets

${renderDatasetsSection(datasets, "en")}
> Filter by robot type, FPS, cameras & episodes: **[headfirst.tech/datasets](${SITE_URL}/datasets)**

---

## Latest Embodied AI & VLA Papers

${renderPapersSection(papers, "en")}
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
