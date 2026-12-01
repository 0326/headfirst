import { Form, Link, useSearchParams } from "react-router";
import { ArrowRight, Flame, Search } from "lucide-react";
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
		<div className="space-y-6">
			{/* Compact frontier masthead — get readers into the feed immediately */}
			<section className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
				<div className="min-w-0">
					<h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
						{t("logo.name")}
						<span className="ml-2.5 font-sans text-sm font-medium text-accent">
							{t("logo.slogan")}
						</span>
					</h1>
					<p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
						{t("home.lede")}
					</p>
				</div>

				<div className="flex shrink-0 items-center divide-x divide-border rounded-lg border border-border bg-surface text-xs">
					<div className="px-3 py-2">
						<div className="tnum text-sm font-semibold text-ink">{newsStats.featured}</div>
						<div className="text-[11px] text-faint">{t("home.stat.today")}</div>
					</div>
					<Link to="/leaderboards" className="px-3 py-2 transition-colors hover:bg-surface-hover">
						<div className="tnum text-sm font-semibold text-ink">{counts.benchmarks}</div>
						<div className="text-[11px] text-faint">{t("home.stat.benchmarks")}</div>
					</Link>
					<Link to="/models" className="px-3 py-2 transition-colors hover:bg-surface-hover">
						<div className="tnum text-sm font-semibold text-ink">{counts.models}</div>
						<div className="text-[11px] text-faint">{t("home.stat.models")}</div>
					</Link>
				</div>
			</section>

			{/* Trending Now Top 5 precision rail — single unified container, zero nested card clutter */}
			{hotStories.length > 0 ? (
				<section className="overflow-hidden rounded-lg border border-border bg-surface">
					<div className="flex items-center justify-between border-b border-border bg-surface-soft/50 px-4 py-2.5">
						<div className="flex items-center gap-1.5">
							<Flame className="h-3.5 w-3.5 text-accent" />
							<h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-ink">
								{t("hot.top5")}
							</h2>
						</div>
						<Link
							to="/hot"
							className="inline-flex items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-accent-deep"
						>
							<span>{t("hot.fullBoard")}</span>
						</Link>
					</div>
					<ol className="grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
						{hotStories.map((story, idx) => (
							<li key={story.storyKey} className="transition-colors hover:bg-surface-hover">
								<a
									href={story.lead.url}
									target="_blank"
									rel="noreferrer"
									className="flex h-full flex-col justify-between p-3.5"
								>
									<div>
										<div className="flex items-center justify-between gap-2 text-[11px]">
											<span className="tnum font-semibold text-accent">
												{String(idx + 1).padStart(2, "0")}
											</span>
											<span className="tnum text-faint">
												+{story.heatScore.toLocaleString()}
											</span>
										</div>
										<p className="mt-1.5 line-clamp-2 text-[13px] font-medium leading-snug text-ink">
											{lang === "zh"
												? (story.lead.titleZh ?? story.lead.rawTitle)
												: (story.lead.titleEn ?? story.lead.rawTitle)}
										</p>
									</div>
									<div className="mt-2 flex items-center justify-between text-[11px] text-faint">
										<span className="truncate">{story.lead.sourceName}</span>
										{story.sourceCount > 1 ? (
											<span className="tnum shrink-0 font-medium text-muted">
												{t("hot.sourcesCount", { n: story.sourceCount })}
											</span>
										) : null}
									</div>
								</a>
							</li>
						))}
					</ol>
				</section>
			) : null}

			{/* Main 2-column layout: Precision News Stream + Embodied Atlas Sidebar */}
			<div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
				<section className="min-w-0">
					{/* Filter & search toolbar */}
					<div className="mb-4 space-y-3">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs">
								<Link
									to={buildUrl({ mode: "featured" })}
									className={
										mode === "featured"
											? "rounded-md bg-ink px-3.5 py-1.5 font-semibold text-canvas transition-colors"
											: "rounded-md px-3.5 py-1.5 font-medium text-muted transition-colors hover:text-ink"
									}
								>
									{t("news.mode.featured")}
								</Link>
								<Link
									to={buildUrl({ mode: "all" })}
									className={
										mode === "all"
											? "rounded-md bg-ink px-3.5 py-1.5 font-semibold text-canvas transition-colors"
											: "rounded-md px-3.5 py-1.5 font-medium text-muted transition-colors hover:text-ink"
									}
								>
									{t("news.mode.all")}
								</Link>
							</div>

							<Form method="get" action="/" className="flex flex-1 items-center gap-2 sm:max-w-xs">
								{mode === "all" ? <input type="hidden" name="mode" value="all" /> : null}
								{category !== "all" ? <input type="hidden" name="category" value={category} /> : null}
								<div className="relative flex-1">
									<Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
									<input
										type="search"
										name="q"
										defaultValue={query}
										placeholder={t("common.search")}
										className="w-full rounded-lg border border-border bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-faint transition-colors focus:border-accent focus:outline-none"
									/>
								</div>
								{query ? (
									<Link
										to={buildUrl({ q: null })}
										className="shrink-0 text-xs font-medium text-muted hover:text-ink"
									>
										{t("common.clear")}
									</Link>
								) : null}
							</Form>
						</div>

						<div className="flex flex-wrap items-center gap-1 border-b border-border pb-3">
							{CATEGORIES.map((c) => {
								const active = category === c.key;
								return (
									<Link
										key={c.key}
										to={buildUrl({ category: c.key })}
										className={
											active
												? "rounded-md bg-accent-bg px-2.5 py-1 text-xs font-semibold text-accent-deep"
												: "rounded-md px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-soft hover:text-ink"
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

					{/* Day-grouped unified stream containers */}
					{grouped.length > 0 ? (
						<div className="space-y-6">
							{grouped.map((group) => (
								<div key={group.day}>
									<div className="mb-2 flex items-center gap-2 px-0.5">
										<h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-muted">
											{formatDayHeading(group.day, lang)}
										</h2>
										<span className="tnum rounded bg-surface-soft px-1.5 py-0.5 text-[11px] font-medium text-faint">
											{group.items.length}
										</span>
									</div>
									<div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
										{group.items.map((item) => (
											<NewsCard key={item.urlHash} item={item} variant="stream" />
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
				<aside className="space-y-4">
					{/* Real-world SOTA scoreboard */}
					<Card className="p-0 overflow-hidden">
						<div className="flex items-center justify-between border-b border-border bg-surface-soft/50 px-4 py-2.5">
							<h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-ink">
								{t("home.sota")}
							</h2>
							<Link
								to="/leaderboards"
								className="inline-flex items-center gap-0.5 text-xs font-medium text-accent hover:text-accent-deep"
							>
								<span>{t("home.sotaMore")}</span>
							</Link>
						</div>
						{sota.length > 0 ? (
							<ul className="divide-y divide-border text-xs">
								{sota.map((e) => (
									<li
										key={`${e.benchmarkKey}-${e.modelSlug}-${e.metric}`}
										className="flex items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-surface-hover"
									>
										<div className="min-w-0">
											<Link
												to={`/models/${e.modelSlug}`}
												className="block truncate font-semibold text-ink hover:text-accent"
											>
												{e.modelName}
											</Link>
											<span className="block truncate text-[11px] text-faint">
												{e.benchmarkName}
											</span>
										</div>
										<span className="tnum shrink-0 font-semibold text-ink">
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
							<p className="p-4 text-xs text-faint">{t("home.empty.sota")}</p>
						)}
					</Card>

					{/* Latest Daily Briefing card */}
					<Card className="p-0 overflow-hidden">
						<div className="flex items-center justify-between border-b border-border bg-surface-soft/50 px-4 py-2.5">
							<h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-ink">
								{t("home.dailyCard")}
							</h2>
							<Link
								to="/digest"
								className="text-xs font-medium text-accent hover:text-accent-deep"
							>
								{t("home.dailyMore")}
							</Link>
						</div>
						<div className="p-4">
							{latestDigest ? (
								<>
									<p className="line-clamp-5 whitespace-pre-line text-xs leading-relaxed text-muted">
										{lang === "zh" && latestDigest.textZh ? latestDigest.textZh : latestDigest.text}
									</p>
									<div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-[11px] text-faint">
										<span className="tnum">{relTime(latestDigest.generatedAt)}</span>
										<a href="/feed.xml" className="font-medium text-accent hover:underline">
											RSS
										</a>
									</div>
								</>
							) : (
								<p className="text-xs text-faint">{t("dg.none")}</p>
							)}
						</div>
					</Card>

					{/* Embodied Atlas quick links */}
					<Card className="p-0 overflow-hidden">
						<div className="border-b border-border bg-surface-soft/50 px-4 py-2.5">
							<h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-ink">
								{t("home.atlasCard")}
							</h2>
						</div>
						<div className="grid grid-cols-2 divide-x divide-y divide-border text-xs">
							<Link to="/datasets" className="p-3.5 transition-colors hover:bg-surface-hover">
								<div className="tnum text-lg font-semibold text-ink">
									{counts.datasets.toLocaleString()}
								</div>
								<div className="text-[11px] text-faint">{t("home.stat.datasets")}</div>
							</Link>
							<Link to="/papers" className="p-3.5 transition-colors hover:bg-surface-hover">
								<div className="tnum text-lg font-semibold text-ink">
									{counts.papers.toLocaleString()}
								</div>
								<div className="text-[11px] text-faint">{t("home.stat.papers")}</div>
							</Link>
							<Link to="/models" className="p-3.5 transition-colors hover:bg-surface-hover">
								<div className="tnum text-lg font-semibold text-ink">
									{counts.models.toLocaleString()}
								</div>
								<div className="text-[11px] text-faint">{t("home.stat.models")}</div>
							</Link>
							<Link to="/simulators" className="p-3.5 transition-colors hover:bg-surface-hover">
								<div className="tnum text-lg font-semibold text-ink">5+</div>
								<div className="text-[11px] text-faint">{t("nav.simulators")}</div>
							</Link>
						</div>
						<div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-soft/30 px-4 py-2.5 text-[11px] font-medium">
							<a href="/feed.xml" className="text-muted transition-colors hover:text-accent">
								{t("footer.rss")}
							</a>
							<a href="/llms.txt" className="text-muted transition-colors hover:text-accent">
								{t("footer.agent")}
							</a>
							<a
								href="/data/index.json"
								className="inline-flex items-center gap-0.5 text-accent hover:text-accent-deep"
							>
								<span>{t("footer.openData")}</span>
								<ArrowRight className="h-3 w-3" />
							</a>
						</div>
					</Card>
				</aside>
			</div>
		</div>
	);
}
