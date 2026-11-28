import { useRouteLoaderData } from "react-router";

/**
 * Minimal, dependency-free i18n. Language is resolved server-side from a `lang`
 * cookie (falling back to Accept-Language) so SSR renders the right language for
 * GEO. Dynamic data (dataset names, paper titles, scores) stays in its source
 * language — only the UI chrome is translated.
 */
export const LANGS = ["en", "zh"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "en";

type Entry = Record<Lang, string>;

const dict = {
	// nav + chrome
	"logo.name": { en: "headfirst", zh: "前头科技网" },
	"nav.dashboard": { en: "Dashboard", zh: "总览" },
	"nav.leaderboards": { en: "Leaderboards", zh: "榜单" },
	"nav.datasets": { en: "Datasets", zh: "数据集" },
	"nav.models": { en: "Models", zh: "模型" },
	"nav.papers": { en: "Papers", zh: "论文" },
	"nav.simulators": { en: "Simulators", zh: "仿真器" },
	"nav.glossary": { en: "Glossary", zh: "术语" },
	"nav.digest": { en: "Digest", zh: "周报" },
	"footer.tagline": {
		en: "A neutral, AI-maintained scoreboard for embodied intelligence. Every fact carries a source and a date.",
		zh: "一个中立、由 AI 维护的具身智能计分板。每条事实都附带来源与日期。",
	},
	"footer.about": { en: "About & Method", zh: "关于与方法" },
	"footer.openData": { en: "Open Data", zh: "开放数据" },

	// common
	"common.lastUpdated": { en: "Last updated", zh: "最后更新" },
	"common.openData": { en: "open data", zh: "开放数据" },
	"common.unverified": { en: "unverified", zh: "未核实" },
	"common.reportIssue": { en: "Report an issue", zh: "报告问题" },
	"common.reportPlaceholder": {
		en: "What's wrong with this row?",
		zh: "这一行哪里有问题？",
	},
	"common.send": { en: "Send", zh: "发送" },
	"common.reported": { en: "Thanks — reported.", zh: "已收到，谢谢。" },
	"common.failed": { en: "Failed — retry", zh: "失败，请重试" },
	"common.all": { en: "All", zh: "全部" },
	"common.filter": { en: "Filter", zh: "筛选" },
	"common.paper": { en: "Paper →", zh: "论文 →" },
	"common.project": { en: "Project →", zh: "项目 →" },
	"common.seeAlso": { en: "See also:", zh: "另见：" },

	// home
	"home.title": {
		en: "The live state of embodied intelligence.",
		zh: "具身智能的实时全景。",
	},
	"home.lede": {
		en: "A neutral, automatically-updated scoreboard + atlas: cross-benchmark robot-policy leaderboards, a live dataset index, and a classified paper stream. Every number carries a source and a date.",
		zh: "一个中立、自动更新的计分板与图谱：跨基准的机器人策略榜单、实时数据集索引、已分类的论文流。每个数字都附带来源与日期。",
	},
	"home.stat.datasets": { en: "Datasets tracked", zh: "追踪数据集" },
	"home.stat.models": { en: "Models indexed", zh: "收录模型" },
	"home.stat.papers": { en: "Papers", zh: "论文" },
	"home.stat.benchmarks": { en: "Benchmarks", zh: "基准" },
	"home.sota": { en: "Real-world SOTA", zh: "真实世界 SOTA" },
	"home.activity": { en: "Latest activity", zh: "最新动态" },
	"home.recentPapers": { en: "Recent papers", zh: "最新论文" },
	"home.empty.sota": {
		en: "Leaderboard mirror seeds on first ingest.",
		zh: "榜单镜像将在首次抓取时填充。",
	},
	"home.empty.activity": {
		en: "Activity feed populates from GitHub & news sources.",
		zh: "动态来自 GitHub 与新闻源。",
	},
	"home.empty.papers": {
		en: "Paper stream populates from arXiv cs.RO.",
		zh: "论文流来自 arXiv cs.RO。",
	},

	// leaderboards
	"lb.title": { en: "Leaderboards", zh: "榜单" },
	"lb.lede": {
		en: "Real-world and simulation robot-policy results in one neutral place. Scores across benchmarks are not the same yardstick — we show the per-benchmark truth plus a clearly-labeled aggregate.",
		zh: "把真实世界与仿真的机器人策略结果汇于一处。跨基准的分数并非同一把尺——我们呈现逐基准的真相，外加清晰标注的聚合视图。",
	},
	"lb.honesty": { en: "honesty layer", zh: "诚实层" },
	"lb.view.real": { en: "Real-world", zh: "真实世界" },
	"lb.view.sim": { en: "Simulation", zh: "仿真" },
	"lb.view.aggregate": { en: "Aggregate", zh: "聚合" },
	"lb.aggregateWarning": {
		en: "⚠ Aggregate view mixes benchmarks with different protocols and reward shaping. Use it for a rough cross-section, not a single true ranking. Known shortcut-solvability issues (e.g. LIBERO) are noted per row.",
		zh: "⚠ 聚合视图混合了协议与奖励设计各异的基准。仅供粗略横向参考，并非单一真实排名。已知的捷径可解性问题（如 LIBERO）已逐行标注。",
	},
	"lb.col.model": { en: "Model", zh: "模型" },
	"lb.col.benchmark": { en: "Benchmark", zh: "基准" },
	"lb.col.rank": { en: "Source rank", zh: "来源排名" },
	"lb.col.success": { en: "Success", zh: "成功率" },
	"lb.col.score": { en: "Score", zh: "分数" },
	"lb.col.source": { en: "Source", zh: "来源" },
	"lb.scatter.title": { en: "Simulation vs. real-world", zh: "仿真 vs 真实世界" },
	"lb.scatter.lede": {
		en: "Models often score high in sim and drop in the real world. Points far below the diagonal reveal the sim-to-real gap.",
		zh: "模型常在仿真中得分很高，到真实世界却下滑。远低于对角线的点揭示了仿真到真实的鸿沟。",
	},
	"lb.empty": {
		en: "No results for the selected benchmarks.",
		zh: "所选基准暂无结果。",
	},

	// datasets
	"ds.title": { en: "Datasets", zh: "数据集" },
	"ds.lede": {
		en: "The robotics dataset landscape, indexed and visualized. Filter by robot type; sorted by downloads. Metadata pulled from the Hugging Face Hub API.",
		zh: "机器人数据集全景，已索引并可视化。按机器人类型筛选、按下载量排序，元数据来自 Hugging Face Hub API。",
	},
	"ds.growth": { en: "Dataset additions over time", zh: "数据集新增趋势" },
	"ds.col.dataset": { en: "Dataset", zh: "数据集" },
	"ds.col.robot": { en: "Robot", zh: "机器人" },
	"ds.col.episodes": { en: "Episodes", zh: "回合数" },
	"ds.col.fps": { en: "FPS", zh: "帧率" },
	"ds.col.cameras": { en: "Cameras", zh: "相机" },
	"ds.minFps": { en: "Minimum FPS", zh: "最低帧率" },
	"ds.minCameras": { en: "Minimum cameras", zh: "最少相机数" },
	"ds.metadata": { en: "LeRobot metadata", zh: "LeRobot 元数据" },
	"ds.col.downloads": { en: "Downloads", zh: "下载量" },
	"ds.col.license": { en: "License", zh: "许可证" },
	"ds.showing": { en: "Showing {n} datasets · updated {d}", zh: "共 {n} 个数据集 · 更新于 {d}" },
	"ds.empty": {
		en: "Dataset index populates from the Hugging Face Hub API.",
		zh: "数据集索引来自 Hugging Face Hub API。",
	},

	// papers
	"pp.title": { en: "Papers", zh: "论文" },
	"pp.lede": {
		en: "The VLA & embodied-AI literature, auto-classified. Each paper gets a two-sentence summary and is tagged by benchmark, embodiment and task — filter to find the ones that touch a given benchmark.",
		zh: "VLA 与具身智能文献，自动分类。每篇论文配有两句话摘要，并按基准、本体与任务打标——可筛选出涉及某一基准的论文。",
	},
	"pp.unclassified": { en: "unclassified", zh: "未分类" },
	"pp.embodiment": { en: "Embodiment", zh: "本体" },
	"pp.empty": {
		en: "Paper stream populates from arXiv cs.RO daily.",
		zh: "论文流每日来自 arXiv cs.RO。",
	},

	// models
	"md.title": { en: "Models", zh: "模型" },
	"md.lede": {
		en: "VLA models and robot policies, indexed with org, family, specs and links to their papers and benchmark results.",
		zh: "VLA 模型与机器人策略，按机构、系列、规格索引，并链接到论文与基准结果。",
	},
	"md.empty": {
		en: "Model index seeds from the policy registry.",
		zh: "模型索引由策略登记册填充。",
	},
	"md.specs": { en: "Specs", zh: "规格" },
	"md.results": { en: "Benchmark results", zh: "基准结果" },
	"md.allModels": { en: "← All models", zh: "← 全部模型" },
	"md.noResults": {
		en: "No benchmark results indexed for this model yet.",
		zh: "该模型暂无已索引的基准结果。",
	},

	// simulators
	"sim.title": { en: "Simulators", zh: "仿真器" },
	"sim.lede": {
		en: "A neutral gallery of robot-learning simulators. Speed claims are reported as claims — verify against your own setup.",
		zh: "机器人学习仿真器的中立画廊。速度宣称仅作为宣称呈现——请以你自己的环境为准。",
	},

	// glossary
	"gl.title": { en: "Glossary", zh: "术语表" },
	"gl.lede": {
		en: "A learning center for embodied intelligence. Clear, citable definitions of the field's core terms.",
		zh: "具身智能学习中心。对该领域核心术语给出清晰、可引用的定义。",
	},

	// digest
	"dg.title": { en: "Weekly Digest", zh: "每周摘要" },
	"dg.lede": {
		en: "Recent papers and activity from the index. AI drafts are checked against their sources before publication.",
		zh: "汇总索引中的近期论文和动态。AI 草稿经来源核验后发布。",
	},
	"dg.badge": { en: "AI-drafted · judge-verified", zh: "AI 起草 · 裁判核验" },
	"dg.sources": { en: "Source roundup", zh: "来源速览" },
	"dg.archive": { en: "Previous editions", zh: "往期摘要" },
	"dg.rss": { en: "Subscribe via RSS", zh: "通过 RSS 订阅" },
	"dg.generated": { en: "Generated", zh: "生成于" },
	"dg.none": {
		en: "No published digest yet.",
		zh: "暂无已发布摘要。",
	},
	"dg.notablePapers": { en: "Notable papers", zh: "值得关注的论文" },
	"dg.momentum": { en: "Momentum & releases", zh: "动态与发布" },

	// about
	"ab.title": { en: "About & Method", zh: "关于与方法" },
	"ab.lede": {
		en: "A neutral, automatically-updated scoreboard and atlas for embodied intelligence.",
		zh: "一个中立、自动更新的具身智能计分板与图谱。",
	},
	"ab.neutrality.h": { en: "Neutrality", zh: "中立" },
	"ab.neutrality.p": {
		en: "headfirst.tech is cross-vendor and has no commercial bias. It unifies what is otherwise siloed across vendor and lab leaderboards — RoboArena, RoboChallenge, the AllenAI VLA harness, LIBERO, SimplerEnv, CALVIN, ManiSkill — plus a live dataset, model and paper index.",
		zh: "前头科技网跨厂商、无商业偏向。它把原本割裂在各厂商与实验室榜单中的内容统一起来——RoboArena、RoboChallenge、AllenAI VLA 评测套件、LIBERO、SimplerEnv、CALVIN、ManiSkill——并提供实时的数据集、模型与论文索引。",
	},
	"ab.provenance.h": { en: "Provenance & guardrails", zh: "溯源与护栏" },
	"ab.provenance.p": {
		en: "Every extracted number carries a source URL and a verbatim excerpt. Numeric values are cross-checked by schema validation; low-confidence rows are flagged unverified rather than published as fact. A second LLM pass acts as a judge before any summary or digest ships. Each data point shows a \"last updated\" date and a source.",
		zh: "每个抽取的数字都附带来源 URL 与逐字摘录。数值经 schema 校验交叉核对；低置信度的行标记为未核实，而非当作事实发布。任何摘要或周报发布前都由第二轮 LLM 充当裁判。每个数据点都显示「最后更新」日期与来源。",
	},
	"ab.comparability.h": { en: "Comparability", zh: "可比性" },
	"ab.comparability.p": {
		en: "Scores across benchmarks are not the same yardstick. We show the per-benchmark truth plus a clearly-labeled aggregate, and surface known shortcut-solvability and protocol-mismatch issues.",
		zh: "跨基准的分数并非同一把尺。我们呈现逐基准的真相，外加清晰标注的聚合视图，并把已知的捷径可解性与协议不匹配问题摆在明处。",
	},
	"ab.openData.h": { en: "Open data", zh: "开放数据" },
	"ab.openData.p": {
		en: "Normalized data is published as CC-BY JSON dumps:",
		zh: "归一化数据以 CC-BY JSON 转储形式发布：",
	},
	"ab.report.h": { en: "Report an issue", zh: "报告问题" },
	"ab.report.p": {
		en: "Spotted a wrong row? Use the report link on any leaderboard row, or POST to /api/report-issue. Community corrections are how the data stays honest.",
		zh: "发现错误的行？可用任意榜单行上的报告链接，或 POST 到 /api/report-issue。社区纠正是数据保持诚实的方式。",
	},
} satisfies Record<string, Entry>;

export type I18nKey = keyof typeof dict;

export function translate(
	lang: Lang,
	key: I18nKey,
	params?: Record<string, string | number>,
): string {
	let s = dict[key][lang] ?? dict[key][DEFAULT_LANG];
	if (params) {
		for (const [k, v] of Object.entries(params)) {
			s = s.replace(`{${k}}`, String(v));
		}
	}
	return s;
}

/** Resolve language from the `lang` cookie, then Accept-Language, else default. */
export function getLang(request: Request): Lang {
	const cookie = request.headers.get("Cookie") ?? "";
	const m = cookie.match(/(?:^|;\s*)lang=(en|zh)/);
	if (m) return m[1] as Lang;
	const accept = request.headers.get("Accept-Language") ?? "";
	if (/\bzh\b/i.test(accept)) return "zh";
	return DEFAULT_LANG;
}

interface RootData {
	lang: Lang;
}

/** Hook: returns the active language + a typed translate function `t`. */
export function useT(): {
	lang: Lang;
	t: (key: I18nKey, params?: Record<string, string | number>) => string;
} {
	const data = useRouteLoaderData("root") as RootData | undefined;
	const lang = data?.lang ?? DEFAULT_LANG;
	return { lang, t: (key, params) => translate(lang, key, params) };
}
