import { createContext, createElement, useContext, useState, type ReactNode } from "react";
import { useRouteLoaderData } from "react-router";

/**
 * Minimal, dependency-free i18n. Language is resolved server-side from a `lang`
 * query param or `lang` cookie (defaulting to Chinese for 头号前沿 · 具身智能第一站)
 * so SSR renders the right language for SEO/GEO.
 */
export const LANGS = ["zh", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "zh";

type Entry = Record<Lang, string>;

const dict = {
	// brand + nav + chrome
	"logo.name": { en: "headfirst.tech", zh: "头号前沿" },
	"logo.slogan": { en: "First in Embodied AI", zh: "具身智能第一站" },
	"nav.feed": { en: "Feed", zh: "精选" },
	"nav.hot": { en: "Hot", zh: "热点" },
	"nav.digest": { en: "Daily", zh: "日报" },
	"nav.leaderboards": { en: "Leaderboards", zh: "榜单" },
	"nav.datasets": { en: "Datasets", zh: "数据集" },
	"nav.models": { en: "Models", zh: "模型" },
	"nav.papers": { en: "Papers", zh: "论文" },
	"nav.simulators": { en: "Simulators", zh: "仿真器" },
	"nav.glossary": { en: "Glossary", zh: "术语" },
	"footer.tagline": {
		en: "headfirst.tech — First in Embodied AI. Curated daily robotics intelligence, cross-benchmark leaderboards, and open datasets.",
		zh: "头号前沿（headfirst.tech）— 具身智能第一站。AI 自动追踪的具身智能热点资讯、每日精选、跨基准机器人榜单与开放数据图谱。",
	},
	"footer.about": { en: "About & Method", zh: "关于与方法" },
	"footer.openData": { en: "Open Data", zh: "开放数据" },
	"footer.rss": { en: "RSS", zh: "RSS 订阅" },
	"footer.agent": { en: "Agent / llms.txt", zh: "Agent 接入" },
	"footer.admin": { en: "Admin", zh: "后台" },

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
	"common.paper": { en: "Paper", zh: "论文" },
	"common.project": { en: "Project", zh: "项目" },
	"common.seeAlso": { en: "See also:", zh: "另见：" },
	"common.search": { en: "Search headlines, summaries, models…", zh: "搜索标题、摘要、模型或公司…" },
	"common.clear": { en: "Clear", zh: "清空" },

	// news feed & tiers & categories
	"news.mode.featured": { en: "Featured", zh: "精选" },
	"news.mode.all": { en: "All", zh: "全部" },
	"news.cat.all": { en: "All", zh: "全部" },
	"news.cat.consumer": { en: "Consumer", zh: "消费" },
	"news.cat.firsthand": { en: "Official", zh: "一手" },
	"news.cat.model": { en: "Models", zh: "模型" },
	"news.cat.hardware": { en: "Hardware", zh: "硬件" },
	"news.cat.industry": { en: "Industry", zh: "行业" },
	"news.cat.paper": { en: "Papers", zh: "论文" },
	"news.cat.opensource": { en: "Open Source", zh: "开源" },
	"news.tier.T1": { en: "T1", zh: "一手" },
	"news.tier.T1_5": { en: "Core", zh: "开源" },
	"news.tier.T2": { en: "Media", zh: "媒体" },
	"news.score": { en: "Score", zh: "评分" },
	"news.reason": { en: "AI Note", zh: "AI 点评" },
	"news.moreCoverage": { en: "+{n} more sources", zh: "另外 {n} 家报道" },
	"news.readSource": { en: "Source ↗", zh: "原文 ↗" },
	"news.empty": {
		en: "No matching embodied-AI news yet. Try switching to All or clearing filters.",
		zh: "当前筛选下暂无资讯，试试切换到「全部」或清空筛选。",
	},
	"news.fallbackHint": {
		en: "Showing latest items while AI scoring runs.",
		zh: "精选评分队列处理中，当前展示最新入库资讯。",
	},

	// hot board
	"hot.title": { en: "Hot Board", zh: "具身热点榜" },
	"hot.lede": {
		en: "Multi-source embodied-AI stories ranked by real-time heat and first-hand weight.",
		zh: "按独立信源数、官方一手权重与时效实时排序的具身智能焦点事件。",
	},
	"hot.top5": { en: "Focus Today", zh: "今日焦点" },
	"hot.fullBoard": { en: "Hot Board →", zh: "全部热点 →" },
	"hot.heat": { en: "heat", zh: "热度" },
	"hot.sourcesCount": { en: "{n} sources", zh: "{n} 家报道" },
	"hot.coverageTimeline": { en: "{n} sources", zh: "展开 {n} 篇报道" },
	"hot.empty": {
		en: "Hot stories populate automatically once news feeds are ingested.",
		zh: "热点事件将在信源抓取与聚簇后自动生成。",
	},

	// home
	"home.title": {
		en: "First in Embodied AI.",
		zh: "具身智能第一站。",
	},
	"home.lede": {
		en: "AI-curated robotics news, clustered hot stories, daily briefings, and cross-benchmark leaderboards.",
		zh: "AI 精选具身智能资讯、事件热点与跨基准机器人榜单。",
	},
	"home.stat.today": { en: "Featured", zh: "精选" },
	"home.stat.datasets": { en: "Datasets", zh: "数据集" },
	"home.stat.models": { en: "Models", zh: "模型" },
	"home.stat.papers": { en: "Papers", zh: "论文" },
	"home.stat.benchmarks": { en: "Benchmarks", zh: "基准" },
	"home.sota": { en: "Real-world SOTA", zh: "真机榜单 SOTA" },
	"home.sotaMore": { en: "All →", zh: "完整榜单 →" },
	"home.dailyCard": { en: "Daily Briefing", zh: "具身日报" },
	"home.dailyMore": { en: "Archive →", zh: "查看全文 →" },
	"home.atlasCard": { en: "Embodied Atlas", zh: "具身图谱" },
	"home.empty.sota": {
		en: "Leaderboard mirror seeds on first ingest.",
		zh: "榜单镜像将在首次抓取时填充。",
	},

	// leaderboards
	"lb.title": { en: "Leaderboards", zh: "具身模型榜单" },
	"lb.lede": {
		en: "Real-world and simulation robot-policy benchmarks side by side, with honest comparability notes.",
		zh: "跨厂商真机与仿真机器人策略榜单，标注口径差异，不做虚假单一总榜。",
	},
	"lb.honesty": { en: "honesty layer", zh: "口径说明" },
	"lb.view.real": { en: "Real-world", zh: "真实世界" },
	"lb.view.sim": { en: "Simulation", zh: "仿真" },
	"lb.view.aggregate": { en: "Aggregate", zh: "聚合" },
	"lb.aggregateWarning": {
		en: "⚠ Aggregate view mixes benchmarks with different protocols. Use for a rough cross-section, not a single ranking.",
		zh: "⚠ 聚合视图混合了协议各异的基准，仅供横向参考，并非单一总排名。",
	},
	"lb.col.model": { en: "Model", zh: "模型" },
	"lb.col.benchmark": { en: "Benchmark", zh: "基准" },
	"lb.col.rank": { en: "Rank", zh: "排名" },
	"lb.col.success": { en: "Success", zh: "成功率" },
	"lb.col.score": { en: "Score", zh: "分数" },
	"lb.col.source": { en: "Source", zh: "来源" },
	"lb.scatter.title": { en: "Sim vs. Real", zh: "仿真 vs 真机" },
	"lb.scatter.lede": {
		en: "Points below the diagonal highlight the sim-to-real performance gap.",
		zh: "低于对角线的模型直观反映仿真到真机的落差。",
	},
	"lb.empty": {
		en: "No results for the selected benchmarks.",
		zh: "所选基准暂无结果。",
	},

	// datasets
	"ds.title": { en: "Datasets", zh: "具身数据集" },
	"ds.lede": {
		en: "Live index of robotics datasets synced from Hugging Face Hub, filterable by embodiment and FPS.",
		zh: "同步自 Hugging Face Hub 的机器人数据集实时索引，按本体与帧率筛选。",
	},
	"ds.growth": { en: "Dataset growth", zh: "数据集增长趋势" },
	"ds.col.dataset": { en: "Dataset", zh: "数据集" },
	"ds.col.robot": { en: "Robot", zh: "机器人" },
	"ds.col.episodes": { en: "Episodes", zh: "回合数" },
	"ds.col.fps": { en: "FPS", zh: "帧率" },
	"ds.col.cameras": { en: "Cameras", zh: "相机" },
	"ds.minFps": { en: "Min FPS", zh: "最低帧率" },
	"ds.minCameras": { en: "Min cameras", zh: "最少相机" },
	"ds.metadata": { en: "LeRobot meta", zh: "元数据" },
	"ds.col.downloads": { en: "Downloads", zh: "下载量" },
	"ds.col.license": { en: "License", zh: "协议" },
	"ds.showing": { en: "{n} datasets · updated {d}", zh: "共 {n} 个数据集 · 更新于 {d}" },
	"ds.empty": {
		en: "Dataset index populates from the Hugging Face Hub API.",
		zh: "数据集索引来自 Hugging Face Hub API。",
	},

	// papers
	"pp.title": { en: "Papers", zh: "前沿论文" },
	"pp.lede": {
		en: "Daily arXiv cs.RO VLA & embodied-AI papers, auto-summarized and tagged by benchmark.",
		zh: "每日同步 arXiv cs.RO 具身与 VLA 论文，自动提炼摘要并按基准分类。",
	},
	"pp.unclassified": { en: "unclassified", zh: "待分类" },
	"pp.embodiment": { en: "Embodiment", zh: "本体" },
	"pp.empty": {
		en: "Paper stream populates from arXiv cs.RO daily.",
		zh: "论文流每日来自 arXiv cs.RO。",
	},

	// models
	"md.title": { en: "Models", zh: "具身模型库" },
	"md.lede": {
		en: "VLA models and robot policies linked to their papers and benchmark scores.",
		zh: "主流 VLA 与机器人策略模型索引，关联论文与实测榜单。",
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
	"sim.title": { en: "Simulators", zh: "具身仿真器" },
	"sim.lede": {
		en: "Side-by-side overview of mainstream robot-learning physics simulators.",
		zh: "主流机器人物理仿真器横向对比。",
	},

	// glossary
	"gl.title": { en: "Glossary", zh: "具身术语表" },
	"gl.lede": {
		en: "Concise definitions of core embodied-AI concepts.",
		zh: "具身智能核心概念简明词典。",
	},

	// digest
	"dg.title": { en: "Daily Briefing", zh: "具身日报" },
	"dg.lede": {
		en: "Daily fact-checked briefing of top embodied-AI news and papers.",
		zh: "每日经事实核验的具身智能重磅速递与论文精选。",
	},
	"dg.badge": { en: "AI-drafted · judge-verified", zh: "AI 编排 · 事实核验" },
	"dg.sources": { en: "Source roundup", zh: "来源速览" },
	"dg.archive": { en: "Previous editions", zh: "往期日报存档" },
	"dg.rss": { en: "Subscribe via RSS", zh: "订阅日报 RSS" },
	"dg.newsRss": { en: "Featured News RSS", zh: "订阅精选资讯 RSS" },
	"dg.generated": { en: "Generated", zh: "生成于" },
	"dg.none": {
		en: "No published briefing yet.",
		zh: "暂无已发布日报。",
	},
	"dg.topNews": { en: "Top Curated News", zh: "今日重磅资讯" },
	"dg.notablePapers": { en: "Notable papers", zh: "值得关注的论文" },
	"dg.momentum": { en: "Momentum & releases", zh: "开源与生态动态" },

	// about
	"ab.title": { en: "About & Method", zh: "关于头号前沿" },
	"ab.lede": {
		en: "headfirst.tech — First in Embodied AI. An AI-curated embodied intelligence news hub, scoreboard, and open data atlas.",
		zh: "头号前沿（headfirst.tech）— 具身智能第一站。由 AI 自动追踪、精选与核验的具身智能资讯站与数据图谱。",
	},
	"ab.neutrality.h": { en: "Editorial neutrality & source tiers", zh: "中立原则与信源分级" },
	"ab.neutrality.p": {
		en: "headfirst.tech tracks first-hand robotics labs (T1), core open-source repositories & papers (T1.5), and specialist media (T2). Every item is scored on real technical/industry signal rather than PR hype, alongside cross-vendor leaderboards (RoboArena, RoboChallenge, AllenAI VLA).",
		zh: "头号前沿坚持跨厂商中立，按 T1（官方一手）、T1.5（前沿开源与研究）、T2（行业媒体与社区）三级信源追踪全球具身智能动态；同时整合 RoboArena、RoboChallenge、AllenAI VLA 等跨厂商榜单与数据集图谱。",
	},
	"ab.provenance.h": { en: "Provenance & anti-hallucination guardrails", zh: "溯源与防幻觉护栏" },
	"ab.provenance.p": {
		en: "Every news item links back to its original source and carries an AI score plus recommendation reason. Extracted benchmark numbers carry a source URL and verbatim excerpt, and daily briefings pass a second-stage grounding judge before publication.",
		zh: "每条资讯都保留原始信源链接与发布时间，并标明 AI 评分与推荐理由；榜单数值严格校验原文摘录；每日简报经第二轮事实核验裁判后发布。",
	},
	"ab.comparability.h": { en: "Comparability", zh: "榜单可比性声明" },
	"ab.comparability.p": {
		en: "Scores across benchmarks are not the same yardstick. We show the per-benchmark truth plus a clearly-labeled aggregate, and surface known shortcut-solvability and protocol-mismatch issues.",
		zh: "跨基准的分数并非同一把尺。我们呈现逐基准的真相，外加清晰标注的聚合视图，并把已知的捷径可解性与协议不匹配问题摆在明处。",
	},
	"ab.openData.h": { en: "Open data & Agent access", zh: "开放数据与 Agent 接入" },
	"ab.openData.p": {
		en: "Normalized data and feeds are open for both humans and AI agents:",
		zh: "归一化数据、精选资讯与接口同时向读者与 AI Agent 开放：",
	},
	"ab.report.h": { en: "Report an issue", zh: "反馈与纠错" },
	"ab.report.p": {
		en: "Spotted a wrong row or want to recommend a robotics source? Use the report link on any leaderboard row, or POST to /api/report-issue.",
		zh: "发现数据有误或想推荐优质具身信源？可使用页面上的纠错入口，或 POST 至 /api/report-issue。",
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

/** Resolve language from `?lang=` query param, then `lang` cookie, else DEFAULT_LANG (zh). */
export function getLang(request: Request): Lang {
	try {
		const url = new URL(request.url);
		const q = url.searchParams.get("lang");
		if (q === "en" || q === "zh") return q;
	} catch {
		// ignore malformed URL
	}
	const cookie = request.headers.get("Cookie") ?? "";
	const m = cookie.match(/(?:^|;\s*)lang=(en|zh)/);
	if (m) return m[1] as Lang;
	return DEFAULT_LANG;
}

interface RootData {
	lang: Lang;
}

interface LangContextValue {
	lang: Lang;
	setLang: (next: Lang) => void;
}

const LangContext = createContext<LangContextValue | null>(null);

function persistLangPreference(next: Lang) {
	if (typeof document === "undefined") return;
	document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
	document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
}

/**
 * Holds active UI language in client React state initialized from SSR root loader.
 * Switching 中 / EN updates state + cookie + <html lang> in 0ms without re-fetching
 * any loaders, and prevents prefetched/cached route payloads from reverting language.
 */
export function LangProvider({
	initialLang,
	children,
}: {
	initialLang: Lang;
	children: ReactNode;
}) {
	const [lang, setLangState] = useState<Lang>(initialLang);

	function setLang(next: Lang) {
		if (next === lang) return;
		setLangState(next);
		persistLangPreference(next);
	}

	return createElement(LangContext.Provider, { value: { lang, setLang } }, children);
}

/** Hook: returns the active language, instant setter `setLang`, and typed translate function `t`. */
export function useT(): {
	lang: Lang;
	setLang: (next: Lang) => void;
	t: (key: I18nKey, params?: Record<string, string | number>) => string;
} {
	const ctx = useContext(LangContext);
	const data = useRouteLoaderData("root") as RootData | undefined;
	const lang = ctx?.lang ?? data?.lang ?? DEFAULT_LANG;
	const setLang = ctx?.setLang ?? persistLangPreference;
	return { lang, setLang, t: (key, params) => translate(lang, key, params) };
}
