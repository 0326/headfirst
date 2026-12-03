import { ArrowUpRight, ChevronDown, Flame, Sparkles } from "lucide-react";
import type { Route } from "./+types/hot";
import { listHotStories } from "../../workers/db";
import { EmptyState, PageHeader } from "../components/ui";
import {
	EntityMark,
	NewsFocalCover,
	resolveEditorialVisual,
} from "../components/visuals";
import { useT, type I18nKey } from "../lib/i18n";
import { fmtDate, safeQuery } from "../lib/utils";
import type { NewsCategory, SourceTier } from "../../shared/schema";

const CATEGORY_KEY: Record<NewsCategory, I18nKey> = {
	firsthand: "news.cat.firsthand",
	consumer: "news.cat.consumer",
	model: "news.cat.model",
	hardware: "news.cat.hardware",
	industry: "news.cat.industry",
	paper: "news.cat.paper",
	opensource: "news.cat.opensource",
};

const TIER_KEY: Record<SourceTier, I18nKey> = {
	T1: "news.tier.T1",
	T1_5: "news.tier.T1_5",
	T2: "news.tier.T2",
};

import { kvCached } from "../../workers/cache";
import { cachedClientLoad, publicRouteHeaders } from "../lib/clientCache";
import { buildSeoMeta } from "../lib/seo";

export const headers = publicRouteHeaders;

export function meta(_: Route.MetaArgs) {
	return buildSeoMeta({
		title: "具身智能热点榜：今日人形机器人与消费级机器人焦点 | 头号前沿",
		description:
			"头号前沿（headfirst.tech）具身智能热点榜：按多源报道数、官方一手权重与时效实时计算热度，追踪全球人形机器人、消费级硬件与 VLA 大模型焦点事件。",
		path: "/hot",
		ogSubtitle: "跨源聚簇实时热度榜",
	});
}

export async function loader({ context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const stories = await kvCached(env, "page:hot:v1", 60, () =>
		safeQuery(() => listHotStories(env.DB, { limit: 25 }), []),
	);
	return { stories };
}

export async function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
	return cachedClientLoad("hot", () => serverLoader(), 60_000);
}

export default function Hot({ loaderData }: Route.ComponentProps) {
	const { stories } = loaderData;
	const { t, lang } = useT();
	const [topStory, ...restStories] = stories;
	const topVisual = topStory
		? resolveEditorialVisual({
				category: topStory.lead.category,
				text: [
					topStory.lead.titleZh,
					topStory.lead.rawTitle,
					...topStory.lead.entities,
					...topStory.lead.tags,
				]
					.filter(Boolean)
					.join(" "),
			})
		: null;

	function renderStoryContent(story: (typeof stories)[number], isLead: boolean) {
		const lead = story.lead;
		const title =
			lang === "zh"
				? (lead.titleZh ?? lead.rawTitle)
				: (lead.titleEn ?? lead.rawTitle);
		const summary =
			lang === "zh"
				? (lead.summaryZh ?? lead.summaryEn ?? lead.rawBody?.slice(0, 200))
				: (lead.summaryEn ?? lead.rawBody?.slice(0, 200) ?? lead.summaryZh);
		const hasAiNote = Boolean(lead.reasonZh && lang === "zh");

		return (
			<div className="min-w-0 flex-1">
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-faint">
					<EntityMark name={lead.sourceName} sourceKey={lead.sourceKey} url={lead.url} size="xs" />
					<span className="font-medium text-muted">{lead.sourceName}</span>
					<span className="tnum font-semibold text-accent">
						+{story.heatScore.toLocaleString()} {t("hot.heat")}
					</span>
					{story.sourceCount > 1 ? (
						<span className="font-medium text-muted">
							· {t("hot.sourcesCount", { n: story.sourceCount })}
						</span>
					) : null}
					{lead.sourceTier === "T1" ? (
						<span className="rounded bg-real-bg px-1.5 py-0.5 text-[10px] font-semibold text-real">
							{t(TIER_KEY.T1)}
						</span>
					) : null}
					<span className="hidden text-faint/80 sm:inline">· {t(CATEGORY_KEY[lead.category])}</span>
					{story.maxScore ? (
						<span className="tnum ml-auto text-[11px] font-medium text-faint">
							{story.maxScore}
						</span>
					) : null}
				</div>

				<h2
					className={
						isLead
							? "mt-2.5 text-xl font-semibold leading-snug tracking-tight text-ink sm:text-[22px]"
							: "mt-2 text-[17px] font-semibold leading-snug tracking-tight text-ink"
					}
				>
					<a
						href={lead.url}
						target="_blank"
						rel="noreferrer"
						data-hf-news-click={lead.urlHash}
						data-hf-slot={isLead ? "hot_lead" : "hot_rest"}
						data-hf-track={isLead ? "hot_lead" : "hot_rest"}
						className="inline-flex items-baseline gap-1 transition-colors group-hover:text-accent"
					>
						<span>{title}</span>
						<ArrowUpRight className="inline h-3.5 w-3.5 shrink-0 translate-y-0.5 text-faint opacity-0 transition-opacity group-hover:text-accent group-hover:opacity-100" />
					</a>
				</h2>

				{summary ? (
					<p className="mt-2 line-clamp-2 text-[14px] leading-relaxed text-muted">{summary}</p>
				) : null}

				{hasAiNote || story.coverage.length > 1 ? (
					<div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
						{hasAiNote ? (
							<details className="inline-block open:w-full">
								<summary className="inline-flex cursor-pointer select-none items-center gap-1 text-[11px] font-medium text-accent hover:text-accent-deep">
									<Sparkles className="h-3 w-3" aria-hidden="true" />
									<span>{t("news.reason")}</span>
									<ChevronDown className="h-3 w-3" />
								</summary>
								<p className="mt-2 rounded-md bg-surface-soft px-3 py-2 text-xs leading-relaxed text-muted">
									{lead.reasonZh}
								</p>
							</details>
						) : null}

						{story.coverage.length > 1 ? (
							<details className="inline-block open:w-full">
								<summary className="inline-flex cursor-pointer select-none items-center gap-0.5 text-[11px] font-medium text-muted hover:text-accent">
									<span>{t("hot.coverageTimeline", { n: story.coverage.length })}</span>
									<ChevronDown className="h-3 w-3" />
								</summary>
								<ul className="mt-2 space-y-1.5 rounded-md bg-surface-soft/70 px-3 py-2 text-xs">
									{story.coverage.map((c) => (
										<li key={c.url} className="flex items-baseline justify-between gap-3">
											<a
												href={c.url}
												target="_blank"
												rel="noreferrer"
												className="min-w-0 truncate text-muted transition-colors hover:text-accent hover:underline"
											>
												<span className="mr-1.5 font-medium text-ink">{c.sourceName}</span>
												{lang === "zh" ? (c.titleZh ?? c.rawTitle) : c.rawTitle}
											</a>
											<span className="tnum shrink-0 text-[11px] text-faint">
												{fmtDate(c.publishedAt)}
											</span>
										</li>
									))}
								</ul>
							</details>
						) : null}
					</div>
				) : null}
			</div>
		);
	}

	return (
		<div>
			<PageHeader
				title={t("hot.title")}
				lede={t("hot.lede")}
				icon={<Flame className="h-4 w-4" />}
			/>
			{!topStory ? (
				<EmptyState icon={<Flame className="h-4 w-4" />}>{t("hot.empty")}</EmptyState>
			) : (
				<div className="space-y-6">
					{/* #01 Featured Top Story — elevated with contextual editorial cover */}
					<article className="group rounded-xl border border-border bg-surface p-5 transition-colors hover:border-border-strong sm:p-6">
						<div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-6">
							<div className="flex min-w-0 flex-1 items-start gap-4">
								<div className="tnum flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-bg text-sm font-bold text-accent-deep">
									01
								</div>
								{renderStoryContent(topStory, true)}
							</div>
							{topVisual ? (
								<a
									href={topStory.lead.url}
									target="_blank"
									rel="noreferrer"
									tabIndex={-1}
									aria-hidden="true"
									className="block shrink-0 lg:w-72"
								>
									<NewsFocalCover
										imageUrl={topStory.lead.imageUrl}
										alt={
											lang === "zh"
												? (topStory.lead.titleZh ?? topStory.lead.rawTitle)
												: (topStory.lead.titleEn ?? topStory.lead.rawTitle)
										}
										sourceName={topStory.lead.sourceName}
										fallbackVisual={topVisual}
										lang={lang}
										priority
										aspectClass="aspect-[16/9] lg:aspect-[16/10]"
									/>
								</a>
							) : null}
						</div>
					</article>

					{/* #02-#25 Breathable Ranked List */}
					{restStories.length > 0 ? (
						<ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
							{restStories.map((story, i) => {
								const rank = i + 2;
								return (
									<li
										key={story.storyKey}
										className="group px-5 py-5 transition-colors hover:bg-surface-hover sm:px-6"
									>
										<div className="flex items-start gap-4">
											<div
												className={
													rank <= 3
														? "tnum flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-bg text-xs font-bold text-accent-deep"
														: "tnum flex h-7 w-7 shrink-0 items-center justify-center text-xs font-semibold text-faint"
												}
											>
												{String(rank).padStart(2, "0")}
											</div>
											{renderStoryContent(story, false)}
										</div>
									</li>
								);
							})}
						</ol>
					) : null}
				</div>
			)}
		</div>
	);
}
