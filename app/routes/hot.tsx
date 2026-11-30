import type { Route } from "./+types/hot";
import { listHotStories } from "../../workers/db";
import { Badge, Card, EmptyState, PageHeader } from "../components/ui";
import { categoryTone, tierTone } from "../components/NewsCard";
import { useT, type I18nKey } from "../lib/i18n";
import { fmtDate, safeQuery } from "../lib/utils";
import type { NewsCategory, SourceTier } from "../../shared/schema";

const CATEGORY_KEY: Record<NewsCategory, I18nKey> = {
	firsthand: "news.cat.firsthand",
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

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "具身智能热点榜 | 头号前沿 · headfirst.tech" },
		{
			name: "description",
			content:
				"头号前沿（headfirst.tech）具身智能热点榜：按事件聚簇实时计算热度，追踪全球人形机器人、VLA 大模型与开源具身生态焦点事件。",
		},
	];
}

export async function loader({ context }: Route.LoaderArgs) {
	const stories = await safeQuery(() => listHotStories(context.cloudflare.env.DB, { limit: 25 }), []);
	return { stories };
}

export default function Hot({ loaderData }: Route.ComponentProps) {
	const { stories } = loaderData;
	const { t, lang } = useT();

	return (
		<div>
			<PageHeader title={t("hot.title")} lede={t("hot.lede")} />
			{stories.length === 0 ? (
				<EmptyState>{t("hot.empty")}</EmptyState>
			) : (
				<ol className="space-y-4">
					{stories.map((story, idx) => {
						const lead = story.lead;
						const title =
							lang === "zh"
								? (lead.titleZh ?? lead.rawTitle)
								: (lead.titleEn ?? lead.rawTitle);
						const summary =
							lang === "zh"
								? (lead.summaryZh ?? lead.summaryEn ?? lead.rawBody?.slice(0, 220))
								: (lead.summaryEn ?? lead.rawBody?.slice(0, 220) ?? lead.summaryZh);
						return (
							<li key={story.storyKey}>
								<Card className="p-4 sm:p-5">
									<div className="flex items-start gap-4">
										<div
											className={
												idx < 3
													? "tnum flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-clay-bg text-base font-bold text-clay-deep"
													: "tnum flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-soft text-sm font-semibold text-muted"
											}
										>
											{idx + 1}
										</div>

										<div className="min-w-0 flex-1">
											<div className="flex flex-wrap items-center gap-2 text-xs">
												<span className="tnum font-semibold text-clay-deep">
													+{story.heatScore.toLocaleString()} {t("hot.heat")}
												</span>
												<span className="text-faint">·</span>
												<span className="font-medium text-ink">
													{t("hot.sourcesCount", { n: story.sourceCount })}
												</span>
												<Badge tone={tierTone(lead.sourceTier)}>
													{t(TIER_KEY[lead.sourceTier])}
												</Badge>
												<Badge tone={categoryTone(lead.category)}>
													{t(CATEGORY_KEY[lead.category])}
												</Badge>
												{story.maxScore ? (
													<span className="tnum ml-auto text-faint">
														{t("news.score")} {story.maxScore}
													</span>
												) : null}
											</div>

											<h2 className="mt-2 text-lg leading-snug text-ink">
												<a
													href={lead.url}
													target="_blank"
													rel="noreferrer"
													className="hover:text-clay-deep"
												>
													{title}
												</a>
											</h2>

											{summary ? (
												<p className="mt-1.5 text-sm leading-relaxed text-muted">{summary}</p>
											) : null}

											{lead.reasonZh && lang === "zh" ? (
												<p className="mt-2 rounded-md border-l-2 border-l-clay bg-surface-soft/80 px-3 py-1.5 text-xs text-ink">
													<span className="font-semibold text-clay-deep">{t("news.reason")}：</span>
													{lead.reasonZh}
												</p>
											) : null}

											{story.coverage.length > 1 ? (
												<details className="mt-3 border-t border-border/70 pt-2.5 text-xs">
													<summary className="cursor-pointer font-medium text-muted hover:text-clay-deep">
														{t("hot.coverageTimeline", { n: story.coverage.length })}
													</summary>
													<ul className="mt-2 space-y-1.5 pl-2">
														{story.coverage.map((c) => (
															<li key={c.url} className="flex items-baseline justify-between gap-3">
																<a
																	href={c.url}
																	target="_blank"
																	rel="noreferrer"
																	className="min-w-0 truncate text-muted hover:text-clay-deep hover:underline"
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
									</div>
								</Card>
							</li>
						);
					})}
				</ol>
			)}
		</div>
	);
}
