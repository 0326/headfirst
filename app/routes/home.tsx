import { Form, Link, useSearchParams } from "react-router";
import { ArrowUpRight, Flame, Search } from "lucide-react";
import type { Route } from "./+types/home";
import { NewsCategory, type NewsItemWithRelated } from "../../shared/schema";
import {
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

import { buildSeoMeta } from "../lib/seo";
import { TOPIC_HUBS } from "../lib/topics";

const CATEGORIES: Array<{ key: "all" | NewsCategory; labelKey: I18nKey }> = [
	{ key: "all", labelKey: "news.cat.all" },
	{ key: "consumer", labelKey: "news.cat.consumer" },
	{ key: "firsthand", labelKey: "news.cat.firsthand" },
	{ key: "hardware", labelKey: "news.cat.hardware" },
	{ key: "model", labelKey: "news.cat.model" },
	{ key: "industry", labelKey: "news.cat.industry" },
	{ key: "opensource", labelKey: "news.cat.opensource" },
	{ key: "paper", labelKey: "news.cat.paper" },
];

export function meta(_: Route.MetaArgs) {
	return buildSeoMeta({
		title: "头号前沿 · 具身智能第一站 | 具身智能资讯、消费级机器人与跨基准榜单",
		description:
			"头号前沿（headfirst.tech）— 具身智能第一站。每小时 AI 追踪全球 30+ 可信信源，提供具身智能热点资讯、人形机器人与消费级机器人新品评测、每日具身日报与真机/仿真跨基准榜单。",
		path: "/",
		ogSubtitle: "具身智能第一站 · 热点资讯 · 消费级新品 · 跨基准榜单",
	});
}

export async function loader({ request, context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const db = env.DB;
	const url = new URL(request.url);
	const requestedMode = url.searchParams.get("mode") === "all" ? "all" : "featured";
	const rawCat = url.searchParams.get("category") ?? "all";
	const parsedCat = rawCat === "all" ? "all" : (NewsCategory.safeParse(rawCat).success ? (rawCat as NewsCategory) : "all");
	const query = url.searchParams.get("q")?.trim() ?? "";

	const [newsPrimary, hotStories, leaderboard, latestDigest] = await Promise.all([
		safeQuery(
			() =>
				listNewsItems(db, {
					mode: requestedMode,
					category: parsedCat,
					query: query || undefined,
					limit: 50,
				}),
			[],
		),
		safeQuery(() => listHotStories(db, { limit: 3 }), []),
		safeQuery(() => listLeaderboard(db, { kind: "real" }), []),
		safeQuery(() => getLatestDigest(env), null),
	]);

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
		sota,
		latestDigest,
	} = loaderData;
	const { t, lang } = useT();
	const [searchParams] = useSearchParams();
	const grouped = groupByDay(items);
	const [leadStory, ...runnerUps] = hotStories;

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
		<div className="space-y-8">
			{/* Screen-reader H1 for SEO without duplicating the visible header brand */}
			<h1 className="sr-only">
				{t("logo.name")} — {t("logo.slogan")}
			</h1>

			{/* Focused Editorial Spotlight: 1 Lead Story + 2 Secondary (clear visual anchor!) */}
			{leadStory ? (
				<section className="overflow-hidden rounded-xl border border-border bg-surface">
					<div className="flex items-center justify-between border-b border-border px-5 py-3">
						<div className="flex items-center gap-1.5">
							<Flame className="h-3.5 w-3.5 text-accent" />
							<h2 className="font-sans text-xs font-semibold tracking-wide text-ink">
								{t("hot.top5")}
							</h2>
						</div>
						<Link
							to="/hot"
							data-hf-track="spotlight_more"
							className="text-xs font-medium text-accent transition-colors hover:text-accent-deep"
						>
							{t("hot.fullBoard")}
						</Link>
					</div>

					<div className="grid divide-y divide-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
						{/* #1 Lead Focal Story */}
						<a
							href={leadStory.lead.url}
							target="_blank"
							rel="noreferrer"
							data-hf-module="spotlight_lead"
							data-hf-track="spotlight_lead"
							data-hf-news={leadStory.lead.urlHash}
							data-hf-news-click={leadStory.lead.urlHash}
							data-hf-slot="spotlight_lead"
							className="group flex flex-col justify-between p-5 transition-colors hover:bg-surface-hover sm:p-6 lg:col-span-7"
						>
							<div>
								<div className="flex items-center gap-2 text-xs">
									<span className="tnum rounded bg-accent-bg px-1.5 py-0.5 text-[11px] font-semibold text-accent-deep">
										01
									</span>
									<span className="font-medium text-muted">{leadStory.lead.sourceName}</span>
									<span className="tnum ml-auto text-[11px] font-medium text-accent">
										+{leadStory.heatScore.toLocaleString()} {t("hot.heat")}
									</span>
								</div>
								<h3 className="mt-3 text-xl font-semibold leading-snug tracking-tight text-ink transition-colors group-hover:text-accent sm:text-[22px]">
									<span>
										{lang === "zh"
											? (leadStory.lead.titleZh ?? leadStory.lead.rawTitle)
											: (leadStory.lead.titleEn ?? leadStory.lead.rawTitle)}
									</span>
									<ArrowUpRight className="ml-1 inline h-4 w-4 text-faint opacity-0 transition-opacity group-hover:text-accent group-hover:opacity-100" />
								</h3>
								{(lang === "zh" ? leadStory.lead.summaryZh : leadStory.lead.summaryEn) ? (
									<p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-muted">
										{lang === "zh"
											? (leadStory.lead.summaryZh ?? leadStory.lead.summaryEn)
											: (leadStory.lead.summaryEn ?? leadStory.lead.summaryZh)}
									</p>
								) : null}
							</div>
							{leadStory.sourceCount > 1 ? (
								<div className="mt-4 text-xs font-medium text-faint">
									{t("hot.sourcesCount", { n: leadStory.sourceCount })}
								</div>
							) : null}
						</a>

						{/* #2 & #3 Secondary Focus Stories */}
						{runnerUps.length > 0 ? (
							<div
								className="divide-y divide-border lg:col-span-5"
								data-hf-module="spotlight_runnerup"
							>
								{runnerUps.map((story, i) => (
									<a
										key={story.storyKey}
										href={story.lead.url}
										target="_blank"
										rel="noreferrer"
										data-hf-track="spotlight_runnerup"
										data-hf-news={story.lead.urlHash}
										data-hf-news-click={story.lead.urlHash}
										data-hf-slot="spotlight_runnerup"
										className="group block p-5 transition-colors hover:bg-surface-hover"
									>
										<div className="flex items-center gap-2 text-xs">
											<span className="tnum font-semibold text-faint">
												0{i + 2}
											</span>
											<span className="truncate font-medium text-muted">
												{story.lead.sourceName}
											</span>
											<span className="tnum ml-auto text-[11px] text-faint">
												+{story.heatScore.toLocaleString()}
											</span>
										</div>
										<h3 className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
											{lang === "zh"
												? (story.lead.titleZh ?? story.lead.rawTitle)
												: (story.lead.titleEn ?? story.lead.rawTitle)}
										</h3>
									</a>
								))}
							</div>
						) : null}
					</div>
				</section>
			) : null}

			{/* Main 2-column layout: Breathable News Stream + Minimal 2-Widget Sidebar */}
			<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
				<section className="min-w-0">
					{/* Single-row crisp filter & search bar */}
					<div className="mb-6 flex flex-wrap items-center gap-3">
						<div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs">
							<Link
								to={buildUrl({ mode: "featured" })}
								data-hf-track="filter_mode:featured"
								className={
									mode === "featured"
										? "rounded-md bg-ink px-3 py-1.5 font-semibold text-canvas transition-colors"
										: "rounded-md px-3 py-1.5 font-medium text-muted transition-colors hover:text-ink"
								}
							>
								{t("news.mode.featured")}
							</Link>
							<Link
								to={buildUrl({ mode: "all" })}
								data-hf-track="filter_mode:all"
								className={
									mode === "all"
										? "rounded-md bg-ink px-3 py-1.5 font-semibold text-canvas transition-colors"
										: "rounded-md px-3 py-1.5 font-medium text-muted transition-colors hover:text-ink"
								}
							>
								{t("news.mode.all")}
							</Link>
						</div>

						<div className="flex flex-wrap items-center gap-1">
							{CATEGORIES.map((c) => {
								const active = category === c.key;
								return (
									<Link
										key={c.key}
										to={buildUrl({ category: c.key })}
										data-hf-track={`filter_cat:${c.key}`}
										className={
											active
												? "rounded-md bg-accent-bg px-2.5 py-1.5 text-xs font-semibold text-accent-deep"
												: "rounded-md px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-soft hover:text-ink"
										}
									>
										{t(c.labelKey)}
									</Link>
								);
							})}
						</div>

						<Form method="get" action="/" className="ml-auto flex w-full items-center gap-2 sm:w-52">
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

					{query && items.length < 2 ? (
						<span className="hidden" data-hf-zero-query={query} />
					) : null}

					{usedFallback ? (
						<p className="mb-5 rounded-lg border border-border bg-surface-soft px-3.5 py-2 text-xs text-muted">
							{t("news.fallbackHint")}
						</p>
					) : null}

					{/* Day-grouped breathable news stream */}
					{grouped.length > 0 ? (
						<div className="space-y-8" data-hf-module="stream_HeadlineFeed">
							{(() => {
								let globalIdx = 0;
								return grouped.map((group) => (
									<div key={group.day}>
										<div className="mb-2.5 flex items-center gap-2">
											<h2 className="font-sans text-xs font-semibold tracking-wide text-faint">
												{formatDayHeading(group.day, lang)}
											</h2>
											<span className="tnum text-[11px] text-faint/80">
												{group.items.length}
											</span>
										</div>
										<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
											{group.items.map((item) => {
												const slot = globalIdx < 5 ? "stream_top5" : "stream_rest";
												globalIdx++;
												return (
													<NewsCard
														key={item.urlHash}
														item={item}
														variant="stream"
														slot={slot}
													/>
												);
											})}
										</div>
									</div>
								));
							})()}
						</div>
					) : (
						<EmptyState>{t("news.empty")}</EmptyState>
					)}
				</section>

				{/* Minimal sidebar: SOTA + Daily Briefing + Topics */}
				<aside className="space-y-5">
					<div data-hf-module="sidebar_sota" data-hf-track="sidebar_sota">
						<Card className="overflow-hidden p-0">
							<div className="flex items-center justify-between border-b border-border px-4 py-3">
								<h2 className="font-sans text-xs font-semibold tracking-wide text-ink">
									{t("home.sota")}
								</h2>
								<Link
									to="/leaderboards"
									className="text-xs font-medium text-accent hover:text-accent-deep"
								>
									{t("home.sotaMore")}
								</Link>
							</div>
							{sota.length > 0 ? (
								<ul className="divide-y divide-border text-xs">
									{sota.map((e) => (
										<li
											key={`${e.benchmarkKey}-${e.modelSlug}-${e.metric}`}
											className="flex items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-surface-hover"
										>
											<div className="min-w-0">
												<Link
													to={`/models/${e.modelSlug}`}
													className="block truncate font-semibold text-ink hover:text-accent"
												>
													{e.modelName}
												</Link>
												<span className="mt-0.5 block truncate text-[11px] text-faint">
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
					</div>

					<div data-hf-module="sidebar_digest" data-hf-track="sidebar_digest">
						<Card className="overflow-hidden p-0">
							<div className="flex items-center justify-between border-b border-border px-4 py-3">
								<h2 className="font-sans text-xs font-semibold tracking-wide text-ink">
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
										<p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-muted">
											{lang === "zh" && latestDigest.textZh ? latestDigest.textZh : latestDigest.text}
										</p>
										<div className="mt-3 flex items-center justify-between text-[11px] text-faint">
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
					</div>

					<div className="px-1" data-hf-module="sidebar_topics" data-hf-track="sidebar_topics">
						<div className="mb-2.5 flex items-center justify-between text-xs">
							<h2 className="font-sans text-xs font-semibold tracking-wide text-faint">
								{lang === "zh" ? "热门专题" : "Topics"}
							</h2>
							<Link to="/topics" className="font-medium text-accent hover:text-accent-deep">
								{lang === "zh" ? "全部 12 个 →" : "All 12 →"}
							</Link>
						</div>
						<div className="flex flex-wrap gap-1.5">
							{TOPIC_HUBS.slice(0, 8).map((topic) => (
								<Link
									key={topic.slug}
									to={`/topics/${topic.slug}`}
									prefetch="intent"
									className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-border-strong hover:text-ink"
								>
									{lang === "zh" ? topic.nameZh : topic.nameEn}
								</Link>
							))}
						</div>
					</div>
				</aside>
			</div>
		</div>
	);
}
