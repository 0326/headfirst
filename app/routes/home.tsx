import { Form, Link, useSearchParams } from "react-router";
import type { Route } from "./+types/home";
import { NewsCategory, type NewsItemWithRelated } from "../../shared/schema";
import {
	countAll,
	countNewsStats,
	listHotStories,
	listLeaderboard,
	listNewsItems,
	type LeaderboardRow,
} from "../../workers/db";
import { getLatestDigest } from "../../workers/pipeline/digest";
import { NewsCard, formatDayHeading } from "../components/NewsCard";
import { Card, EmptyState } from "../components/ui";
import { fmtNum, fmtPct, relTime, safeQuery } from "../lib/utils";
import { useT, type I18nKey } from "../lib/i18n";

const CATEGORIES: Array<{ key: "all" | NewsCategory; labelKey: I18nKey }> = [
	{ key: "all", labelKey: "news.cat.all" },
	{ key: "firsthand", labelKey: "news.cat.firsthand" },
	{ key: "model", labelKey: "news.cat.model" },
	{ key: "hardware", labelKey: "news.cat.hardware" },
	{ key: "industry", labelKey: "news.cat.industry" },
	{ key: "paper", labelKey: "news.cat.paper" },
	{ key: "opensource", labelKey: "news.cat.opensource" },
];

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "头号前沿 · 具身智能第一站 | headfirst.tech" },
		{
			name: "description",
			content:
				"头号前沿（headfirst.tech）— 具身智能第一站。每日 AI 精选具身智能与机器人热点资讯、多源事件聚簇、具身日报、跨基准真机与仿真榜单及数据集图谱。",
		},
	];
}

export async function loader({ request, context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const db = env.DB;
	const url = new URL(request.url);
	const requestedMode = url.searchParams.get("mode") === "all" ? "all" : "featured";
	const rawCat = url.searchParams.get("category") ?? "all";
	const parsedCat = rawCat === "all" ? "all" : (NewsCategory.safeParse(rawCat).success ? (rawCat as NewsCategory) : "all");
	const query = url.searchParams.get("q")?.trim() ?? "";

	const [newsPrimary, hotStories, newsStats, counts, leaderboard, latestDigest] = await Promise.all([
		safeQuery(
			() =>
				listNewsItems(db, {
					mode: requestedMode,
					category: parsedCat,
					query: query || undefined,
					limit: 60,
				}),
			[],
		),
		safeQuery(() => listHotStories(db, { limit: 5 }), []),
		safeQuery(
			() => countNewsStats(db),
			{ total: 0, featured: 0, todayFeatured: 0, pendingEnrich: 0 },
		),
		safeQuery(
			() => countAll(db),
			{ datasets: 0, models: 0, papers: 0, benchmarks: 0, lastUpdated: null },
		),
		safeQuery(() => listLeaderboard(db, { kind: "real" }), []),
		safeQuery(() => getLatestDigest(env), null),
	]);

	// If Featured is empty on a fresh DB (before AI enrichment), gracefully display latest All items.
	let items = newsPrimary;
	let usedFallback = false;
	if (requestedMode === "featured" && !query && parsedCat === "all" && items.length === 0) {
		items = await safeQuery(() => listNewsItems(db, { mode: "all", limit: 40 }), []);
		usedFallback = items.length > 0;
	}

	return {
		mode: requestedMode,
		category: parsedCat,
		query,
		items,
		usedFallback,
		hotStories,
		newsStats,
		counts,
		sota: pickBalancedSota(leaderboard, 5),
		latestDigest,
	};
}

function pickBalancedSota(rows: LeaderboardRow[], limit: number): LeaderboardRow[] {
	const groups = new Map<string, LeaderboardRow[]>();
	for (const row of rows) {
		const list = groups.get(row.benchmarkKey) ?? [];
		list.push(row);
		groups.set(row.benchmarkKey, list);
	}
	const queues = [...groups.values()];
	const picked: LeaderboardRow[] = [];
	while (picked.length < limit && queues.some((q) => q.length > 0)) {
		for (const q of queues) {
			const next = q.shift();
			if (next) {
				picked.push(next);
				if (picked.length === limit) break;
			}
		}
	}
	return picked;
}

function groupByDay(items: NewsItemWithRelated[]): Array<{ day: string; items: NewsItemWithRelated[] }> {
	const map = new Map<string, NewsItemWithRelated[]>();
	for (const item of items) {
		const day = item.publishedAt.slice(0, 10);
		const list = map.get(day) ?? [];
		list.push(item);
		map.set(day, list);
	}
	return [...map.entries()].map(([day, list]) => ({ day, items: list }));
}

export default function Home({ loaderData }: Route.ComponentProps) {
	const {
		mode,
		category,
		query,
		items,
		usedFallback,
		hotStories,
		newsStats,
		counts,
		sota,
		latestDigest,
	} = loaderData;
	const { t, lang } = useT();
	const [searchParams] = useSearchParams();
	const grouped = groupByDay(items);

	function buildUrl(patch: Record<string, string | null>) {
		const next = new URLSearchParams(searchParams);
		for (const [k, v] of Object.entries(patch)) {
			if (!v || (k === "mode" && v === "featured") || (k === "category" && v === "all")) {
				next.delete(k);
			} else {
				next.set(k, v);
			}
		}
		const qs = next.toString();
		return qs ? `/?${qs}` : "/";
	}

	return (
		<div>
			{/* Compact editorial masthead */}
			<section className="mb-6 flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
				<div>
					<div className="flex items-baseline gap-2.5">
						<h1 className="text-3xl leading-tight text-ink sm:text-4xl">
							{t("logo.name")}
						</h1>
						<span className="rounded-full bg-clay-bg px-2.5 py-0.5 text-xs font-medium text-clay-deep">
							{t("logo.slogan")}
						</span>
					</div>
					<p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
						{t("home.lede")}
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-3 text-xs text-faint">
					<span className="tnum rounded-md border border-border bg-surface px-2.5 py-1">
						{t("home.stat.today")} <strong className="text-ink">{newsStats.featured}</strong>
					</span>
					<Link
						to="/leaderboards"
						className="tnum rounded-md border border-border bg-surface px-2.5 py-1 hover:border-clay hover:text-clay-deep"
					>
						{t("home.stat.benchmarks")} <strong className="text-ink">{counts.benchmarks}</strong>
					</Link>
					<Link
						to="/models"
						className="tnum rounded-md border border-border bg-surface px-2.5 py-1 hover:border-clay hover:text-clay-deep"
					>
						{t("home.stat.models")} <strong className="text-ink">{counts.models}</strong>
					</Link>
				</div>
			</section>

			{/* Trending Hot Top 5 strip (AIHOT style) */}
			{hotStories.length > 0 ? (
				<section className="mb-7 rounded-xl border border-border bg-surface p-4">
					<div className="mb-3 flex items-center justify-between">
						<div className="flex items-center gap-2">
							<span className="inline-block h-2 w-2 rounded-full bg-clay" />
							<h2 className="font-sans text-sm font-semibold text-ink">{t("hot.top5")}</h2>
						</div>
						<Link to="/hot" className="text-xs font-medium text-clay hover:underline">
							{t("hot.fullBoard")}
						</Link>
					</div>
					<ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
						{hotStories.map((story, idx) => (
							<li
								key={story.storyKey}
								className="rounded-lg border border-border/70 bg-canvas/70 p-2.5 transition-colors hover:border-clay/60"
							>
								<a
									href={story.lead.url}
									target="_blank"
									rel="noreferrer"
									className="block"
								>
									<div className="flex items-center justify-between gap-2 text-[11px]">
										<span className="tnum font-semibold text-clay-deep">#{idx + 1}</span>
										<span className="tnum text-faint">
											+{story.heatScore.toLocaleString()} {t("hot.heat")}
										</span>
									</div>
									<p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-ink hover:text-clay-deep">
										{lang === "zh"
											? (story.lead.titleZh ?? story.lead.rawTitle)
											: (story.lead.titleEn ?? story.lead.rawTitle)}
									</p>
									{story.sourceCount > 1 ? (
										<div className="mt-1 text-[11px] text-faint">
											{t("hot.sourcesCount", { n: story.sourceCount })}
										</div>
									) : null}
								</a>
							</li>
						))}
					</ol>
				</section>
			) : null}

			{/* Main 2-column layout: AIHOT feed on left + Embodied intelligence sidebar on right */}
			<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
				<section className="min-w-0">
					{/* Filter & search bar */}
					<div className="mb-5 space-y-3">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-sm">
								<Link
									to={buildUrl({ mode: "featured" })}
									className={
										mode === "featured"
											? "rounded-md bg-ink px-3.5 py-1 font-medium text-canvas"
											: "rounded-md px-3.5 py-1 text-muted hover:text-ink"
									}
								>
									{t("news.mode.featured")}
								</Link>
								<Link
									to={buildUrl({ mode: "all" })}
									className={
										mode === "all"
											? "rounded-md bg-ink px-3.5 py-1 font-medium text-canvas"
											: "rounded-md px-3.5 py-1 text-muted hover:text-ink"
									}
								>
									{t("news.mode.all")}
								</Link>
							</div>

							<Form method="get" action="/" className="flex flex-1 items-center gap-2 sm:max-w-xs">
								{mode === "all" ? <input type="hidden" name="mode" value="all" /> : null}
								{category !== "all" ? <input type="hidden" name="category" value={category} /> : null}
								<input
									type="search"
									name="q"
									defaultValue={query}
									placeholder={t("common.search")}
									className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-faint focus:border-clay focus:outline-none"
								/>
								{query ? (
									<Link
										to={buildUrl({ q: null })}
										className="shrink-0 text-xs text-muted hover:text-ink"
									>
										{t("common.clear")}
									</Link>
								) : null}
							</Form>
						</div>

						<div className="flex flex-wrap items-center gap-1.5">
							{CATEGORIES.map((c) => {
								const active = category === c.key;
								return (
									<Link
										key={c.key}
										to={buildUrl({ category: c.key })}
										className={
											active
												? "rounded-full bg-clay-bg px-3 py-1 text-xs font-medium text-clay-deep"
												: "rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted hover:border-border-strong hover:text-ink"
										}
									>
										{t(c.labelKey)}
									</Link>
								);
							})}
						</div>
					</div>

					{usedFallback ? (
						<p className="mb-4 rounded-lg border border-border bg-surface-soft px-3 py-2 text-xs text-muted">
							{t("news.fallbackHint")}
						</p>
					) : null}

					{/* Day-grouped news stream */}
					{grouped.length > 0 ? (
						<div className="space-y-8">
							{grouped.map((group) => (
								<div key={group.day}>
									<div className="mb-3 flex items-center gap-2">
										<h2 className="font-sans text-sm font-semibold text-ink">
											{formatDayHeading(group.day, lang)}
										</h2>
										<span className="tnum rounded-full bg-surface-soft px-2 py-0.5 text-xs text-faint">
											{group.items.length}
										</span>
									</div>
									<div className="space-y-3">
										{group.items.map((item) => (
											<NewsCard key={item.urlHash} item={item} />
										))}
									</div>
								</div>
							))}
						</div>
					) : (
						<EmptyState>{t("news.empty")}</EmptyState>
					)}
				</section>

				{/* Right sidebar: Embodied AI proprietary data moat */}
				<aside className="space-y-5">
					{/* Latest Daily Briefing card */}
					<Card className="p-4">
						<div className="mb-2 flex items-center justify-between">
							<h2 className="font-sans text-sm font-semibold text-ink">{t("home.dailyCard")}</h2>
							<Link to="/digest" className="text-xs font-medium text-clay hover:underline">
								{t("home.dailyMore")}
							</Link>
						</div>
						{latestDigest ? (
							<>
								<p className="line-clamp-5 whitespace-pre-line text-xs leading-relaxed text-muted">
									{lang === "zh" && latestDigest.textZh ? latestDigest.textZh : latestDigest.text}
								</p>
								<div className="mt-3 flex items-center justify-between text-[11px] text-faint">
									<span>{relTime(latestDigest.generatedAt)}</span>
									<a href="/feed.xml" className="text-clay hover:underline">
										RSS
									</a>
								</div>
							</>
						) : (
							<p className="text-xs text-faint">{t("dg.none")}</p>
						)}
					</Card>

					{/* Real-world SOTA scoreboard */}
					<Card className="p-4">
						<div className="mb-3 flex items-center justify-between">
							<h2 className="font-sans text-sm font-semibold text-ink">{t("home.sota")}</h2>
							<Link to="/leaderboards" className="text-xs font-medium text-clay hover:underline">
								{t("home.sotaMore")}
							</Link>
						</div>
						{sota.length > 0 ? (
							<ul className="divide-y divide-border text-xs">
								{sota.map((e) => (
									<li
										key={`${e.benchmarkKey}-${e.modelSlug}-${e.metric}`}
										className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
									>
										<div className="min-w-0">
											<Link
												to={`/models/${e.modelSlug}`}
												className="block truncate font-medium text-ink hover:text-clay"
											>
												{e.modelName}
											</Link>
											<span className="block truncate text-[11px] text-faint">
												{e.benchmarkName}
											</span>
										</div>
										<span className="tnum shrink-0 font-medium text-ink">
											{e.successRate != null
												? fmtPct(e.successRate)
												: e.score != null
													? `${fmtNum(e.score)}${e.metric === "elo" ? " Elo" : ""}`
													: "—"}
										</span>
									</li>
								))}
							</ul>
						) : (
							<p className="text-xs text-faint">{t("home.empty.sota")}</p>
						)}
					</Card>

					{/* Embodied Atlas quick links */}
					<Card className="p-4">
						<h2 className="mb-3 font-sans text-sm font-semibold text-ink">{t("home.atlasCard")}</h2>
						<div className="grid grid-cols-2 gap-2 text-xs">
							<Link
								to="/datasets"
								className="rounded-lg border border-border bg-canvas p-2.5 hover:border-clay"
							>
								<div className="tnum text-lg font-semibold text-ink">
									{counts.datasets.toLocaleString()}
								</div>
								<div className="text-faint">{t("home.stat.datasets")}</div>
							</Link>
							<Link
								to="/papers"
								className="rounded-lg border border-border bg-canvas p-2.5 hover:border-clay"
							>
								<div className="tnum text-lg font-semibold text-ink">
									{counts.papers.toLocaleString()}
								</div>
								<div className="text-faint">{t("home.stat.papers")}</div>
							</Link>
							<Link
								to="/models"
								className="rounded-lg border border-border bg-canvas p-2.5 hover:border-clay"
							>
								<div className="tnum text-lg font-semibold text-ink">
									{counts.models.toLocaleString()}
								</div>
								<div className="text-faint">{t("home.stat.models")}</div>
							</Link>
							<Link
								to="/simulators"
								className="rounded-lg border border-border bg-canvas p-2.5 hover:border-clay"
							>
								<div className="tnum text-lg font-semibold text-ink">5+</div>
								<div className="text-faint">{t("nav.simulators")}</div>
							</Link>
						</div>
						<div className="mt-3 flex flex-wrap gap-3 border-t border-border pt-3 text-xs">
							<a href="/feed.xml" className="text-clay hover:underline">
								{t("footer.rss")}
							</a>
							<a href="/llms.txt" className="text-clay hover:underline">
								{t("footer.agent")}
							</a>
							<a href="/data/index.json" className="text-clay hover:underline">
								{t("footer.openData")}
							</a>
						</div>
					</Card>
				</aside>
			</div>
		</div>
	);
}
