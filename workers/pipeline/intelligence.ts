import { listSourceCandidates, type SourceCandidateRow } from "./radar";
import { listSourceRegistry, type SourceRegistryRow } from "./tuner";

export interface RouteTrafficRow {
	route: string;
	pv: number;
	uv: number;
}

export interface ReferrerRow {
	channel: string;
	pv: number;
	uv: number;
	sharePct: number;
}

export interface ModuleCtrRow {
	module: string;
	impressions: number;
	clicks: number;
	ctrPct: number;
}

export interface ZeroQueryRow {
	query: string;
	count: number;
}

export interface ProductRecommendation {
	severity: "info" | "opportunity" | "action";
	area: "funnel" | "ux_module" | "source_quality" | "radar";
	title: string;
	detail: string;
}

export interface IntelligenceSnapshot {
	generatedAt: string;
	windowDays: number;
	traffic: {
		uv7d: number;
		pv7d: number;
		prevUv7d: number;
		prevPv7d: number;
		uvDeltaPct: number | null;
		topRoutes: RouteTrafficRow[];
		referrers: ReferrerRow[];
	};
	modules: ModuleCtrRow[];
	zeroQueries: ZeroQueryRow[];
	sources: {
		total: number;
		active: number;
		throttled: number;
		dynamicCount: number;
		topRewarded: SourceRegistryRow[];
		throttledOrNoisy: SourceRegistryRow[];
		all: SourceRegistryRow[];
	};
	radar: {
		readyCount: number;
		pendingCount: number;
		candidates: SourceCandidateRow[];
	};
	recommendations: ProductRecommendation[];
}

/**
 * Build the complete 7d vs prior-7d funnel, UI module CTR, Bayesian source health,
 * Source Discovery Radar, and statistically-gated UX/editorial recommendations.
 */
export async function buildIntelligenceSnapshot(
	db: D1Database,
	now = new Date(),
): Promise<IntelligenceSnapshot> {
	const endExclusive = now.toISOString().slice(0, 10);
	const day7d = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
	const day14d = new Date(now.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);

	const [curGlobal, prevGlobal, routesRes, refsRes, modsRes, zqRes, allSources, candidates] =
		await Promise.all([
			db
				.prepare(
					`SELECT COALESCE(SUM(impressions), 0) AS pv, COALESCE(SUM(uv_count), 0) AS uv
					 FROM telemetry_daily_metrics
					 WHERE metric_kind = 'route' AND target_key = '__all__' AND day >= ? AND day < ?`,
				)
				.bind(day7d, endExclusive)
				.first()
				.catch(() => ({ pv: 0, uv: 0 })),
			db
				.prepare(
					`SELECT COALESCE(SUM(impressions), 0) AS pv, COALESCE(SUM(uv_count), 0) AS uv
					 FROM telemetry_daily_metrics
					 WHERE metric_kind = 'route' AND target_key = '__all__' AND day >= ? AND day < ?`,
				)
				.bind(day14d, day7d)
				.first()
				.catch(() => ({ pv: 0, uv: 0 })),
			db
				.prepare(
					`SELECT target_key, SUM(impressions) AS pv, SUM(uv_count) AS uv
					 FROM telemetry_daily_metrics
					 WHERE metric_kind = 'route' AND target_key != '__all__' AND day >= ? AND day < ?
					 GROUP BY target_key
					 ORDER BY uv DESC, pv DESC
					 LIMIT 12`,
				)
				.bind(day7d, endExclusive)
				.all()
				.catch(() => ({ results: [] })),
			db
				.prepare(
					`SELECT target_key, SUM(impressions) AS pv, SUM(uv_count) AS uv
					 FROM telemetry_daily_metrics
					 WHERE metric_kind = 'referrer_landing_v2' AND day >= ? AND day < ?
					 GROUP BY target_key
					 ORDER BY uv DESC, pv DESC`,
				)
				.bind(day7d, endExclusive)
				.all()
				.catch(() => ({ results: [] })),
			db
				.prepare(
					`SELECT target_key, SUM(impressions) AS imp, SUM(clicks) AS clk
					 FROM telemetry_daily_metrics
					 WHERE metric_kind = 'module' AND day >= ? AND day < ?
					 GROUP BY target_key
					 ORDER BY clk DESC, imp DESC`,
				)
				.bind(day7d, endExclusive)
				.all()
				.catch(() => ({ results: [] })),
			db
				.prepare(
					`SELECT target_key, SUM(uv_count) AS cnt
					 FROM telemetry_daily_metrics
					 WHERE metric_kind = 'zero_query' AND day >= ? AND day < ?
					 GROUP BY target_key
					 ORDER BY cnt DESC
					 LIMIT 10`,
				)
				.bind(day7d, endExclusive)
				.all()
				.catch(() => ({ results: [] })),
			listSourceRegistry(db).catch(() => []),
			listSourceCandidates(db, "pending").catch(() => []),
		]);

	const pv7d = Number(curGlobal?.pv ?? 0);
	const uv7d = Number(curGlobal?.uv ?? 0);
	const prevPv7d = Number(prevGlobal?.pv ?? 0);
	const prevUv7d = Number(prevGlobal?.uv ?? 0);
	const uvDeltaPct =
		prevUv7d >= 10 ? Math.round(((uv7d - prevUv7d) / prevUv7d) * 1000) / 10 : null;

	const topRoutes: RouteTrafficRow[] = routesRes.results.map((r) => ({
		route: String(r.target_key),
		pv: Number(r.pv ?? 0),
		uv: Number(r.uv ?? 0),
	}));

	const totalRefUv = Math.max(
		1,
		refsRes.results.reduce((acc, r) => acc + Number(r.uv ?? 0), 0),
	);
	const referrers: ReferrerRow[] = refsRes.results.map((r) => {
		const uv = Number(r.uv ?? 0);
		return {
			channel: String(r.target_key),
			pv: Number(r.pv ?? 0),
			uv,
			sharePct: Math.round((uv / totalRefUv) * 1000) / 10,
		};
	});

	const modules: ModuleCtrRow[] = modsRes.results.map((r) => {
		const impressions = Number(r.imp ?? 0);
		const clicks = Number(r.clk ?? 0);
		const ctrPct = impressions > 0 ? Math.round((clicks / impressions) * 1000) / 10 : 0;
		return {
			module: String(r.target_key),
			impressions,
			clicks,
			ctrPct,
		};
	});

	const zeroQueries: ZeroQueryRow[] = zqRes.results.map((r) => ({
		query: String(r.target_key),
		count: Number(r.cnt ?? 0),
	}));

	const topRewarded = [...allSources]
		.filter((s) => s.status === "active" && s.sampleCount30d >= 3)
		.sort((a, b) => b.qualityScore - a.qualityScore)
		.slice(0, 6);

	const throttledOrNoisy = [...allSources]
		.filter((s) => s.status === "throttled" || s.thresholdDelta >= 3 || s.consecutiveFails >= 3)
		.sort((a, b) => a.qualityScore - b.qualityScore)
		.slice(0, 6);

	const readyCandidates = candidates.filter((c) => c.probeStatus === "ready_to_promote");

	const recommendations = deriveRecommendations({
		uv7d,
		referrers,
		modules,
		zeroQueries,
		readyCandidates,
		throttledOrNoisy,
	});

	return {
		generatedAt: now.toISOString(),
		windowDays: 7,
		traffic: {
			uv7d,
			pv7d,
			prevUv7d,
			prevPv7d,
			uvDeltaPct,
			topRoutes,
			referrers,
		},
		modules,
		zeroQueries,
		sources: {
			total: allSources.length,
			active: allSources.filter((s) => s.status === "active").length,
			throttled: allSources.filter((s) => s.status === "throttled").length,
			dynamicCount: allSources.filter((s) => s.isDynamic).length,
			topRewarded,
			throttledOrNoisy,
			all: allSources,
		},
		radar: {
			readyCount: readyCandidates.length,
			pendingCount: candidates.length,
			candidates,
		},
		recommendations,
	};
}

function deriveRecommendations(ctx: {
	uv7d: number;
	referrers: ReferrerRow[];
	modules: ModuleCtrRow[];
	zeroQueries: ZeroQueryRow[];
	readyCandidates: SourceCandidateRow[];
	throttledOrNoisy: SourceRegistryRow[];
}): ProductRecommendation[] {
	const recs: ProductRecommendation[] = [];

	if (ctx.readyCandidates.length > 0) {
		const names = ctx.readyCandidates
			.slice(0, 3)
			.map((c) => c.displayName)
			.join("、");
		recs.push({
			severity: "action",
			area: "radar",
			title: `新信源雷达发现 ${ctx.readyCandidates.length} 个可直接转正的具身 RSS/Atom 源`,
			detail: `候选源（${names}）已通过 HTTPS XML 校验与具身关键词评估，可在 /admin 后台一键纳入正式抓取池（无需发版）。`,
		});
	}

	// Category tab preference check (only trigger once total category clicks >= 30 for statistical significance)
	const catClicks = ctx.modules.filter((m) => m.module.startsWith("filter_cat:"));
	const totalCatClicks = catClicks.reduce((s, m) => s + m.clicks, 0);
	if (totalCatClicks >= 30 && catClicks[0]) {
		const topCat = catClicks[0];
		const share = Math.round((topCat.clicks / totalCatClicks) * 100);
		if (share >= 35) {
			recs.push({
				severity: "opportunity",
				area: "ux_module",
				title: `分类偏好显著集中于「${topCat.module.replace("filter_cat:", "")}」（占分类点击 ${share}%）`,
				detail: "建议将该分类对应的专题入口在首页焦点区或顶部导航进一步提权，并增加同类高质量垂直信源配额。",
			});
		}
	}

	// Low-CTR module check (only trigger when module impressions >= 200)
	for (const mod of ctx.modules) {
		if (mod.impressions >= 200 && mod.ctrPct < 0.5 && !mod.module.startsWith("filter_")) {
			recs.push({
				severity: "opportunity",
				area: "ux_module",
				title: `模块「${mod.module}」曝光充足（${mod.impressions} 次）但点击率偏低（${mod.ctrPct}%）`,
				detail: "建议精简该模块的展示面积或优化标题信息密度，将首屏注意力让给高 CTR 区块。",
			});
		}
	}

	// Search gap -> new Topic Hub opportunity
	const frequentGap = ctx.zeroQueries.filter((z) => z.count >= 3);
	if (frequentGap.length > 0) {
		recs.push({
			severity: "opportunity",
			area: "funnel",
			title: `站内搜索缺口词提示新专题机会：${frequentGap.map((z) => `「${z.query}」`).join("、")}`,
			detail: "多位真实访客搜索上述具身关键词但命中不足，建议扩充对应 /topics/:slug 专题页或补充信源关键词。",
		});
	}

	const failingSources = ctx.throttledOrNoisy.filter((s) => s.consecutiveFails >= 5);
	if (failingSources.length > 0) {
		recs.push({
			severity: "info",
			area: "source_quality",
			title: `${failingSources.length} 个信源连续请求异常，已自动切入金丝雀探针模式`,
			detail: `${failingSources.map((s) => s.sourceName).join("、")} 近期返回错误或超时，系统已自动降为每轮 1 条探针采样，待恢复后将自动回归正常配额。`,
		});
	}

	const aiRef = ctx.referrers.find((r) => r.channel === "ai_search");
	if (aiRef && aiRef.uv > 0) {
		recs.push({
			severity: "info",
			area: "funnel",
			title: `近 7 个完整 UTC 日检测到 AI 平台来源落地 ${aiRef.uv} 渠道日去重访问（占比 ${aiRef.sharePct}%）`,
			detail: "仅依据浏览器报告的首次落地来源；不代表已确认被 AI 答案引用。新归因序列可能不足 7 日。",
		});
	}

	if (recs.length === 0) {
		recs.push({
			severity: "info",
			area: "funnel",
			title:
				ctx.uv7d < 30
					? "数据积累冷启动保护期（贝叶斯先验生效中）"
					: "全站漏斗与 30+ 信源运行平稳",
			detail:
				ctx.uv7d < 30
					? "当前样本量尚未达到激进调权门限，贝叶斯收缩（m=12）正保护低频高质信源不被流量波动误伤。"
					: "各模块 CTR 与信源信噪比均在健康区间内，系统将持续按 30 天衰减窗口微调精选门槛。",
		});
	}

	return recs;
}
