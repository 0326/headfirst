import { ArrowUpRight, ChevronDown } from "lucide-react";
import type { Route } from "./+types/hot";
import { listHotStories } from "../../workers/db";
import { EmptyState, PageHeader } from "../components/ui";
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
				<ol className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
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
						const tierClass =
							lead.sourceTier === "T1"
								? "text-real font-semibold"
								: lead.sourceTier === "T1_5"
									? "text-good font-medium"
									: "text-faint";

						return (
							<li
								key={story.storyKey}
								className="group px-4 py-4 transition-colors hover:bg-surface-hover sm:px-5 sm:py-5"
							>
								<div className="flex items-start gap-4">
									<div
										className={
											idx < 3
												? "tnum flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent-bg text-sm font-bold text-accent-deep"
												: "tnum flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-soft text-xs font-semibold text-muted"
										}
									>
										{String(idx + 1).padStart(2, "0")}
									</div>

									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
											<span className="tnum font-semibold text-accent">
												+{story.heatScore.toLocaleString()} {t("hot.heat")}
											</span>
											<span className="text-border-strong">·</span>
											<span className="font-medium text-ink">
												{t("hot.sourcesCount", { n: story.sourceCount })}
											</span>
											<span className="text-border-strong">·</span>
											<span className={`text-[11px] ${tierClass}`}>
												{t(TIER_KEY[lead.sourceTier])}
											</span>
											<span className="text-border-strong">·</span>
											<span className="text-[11px] text-muted">
												{t(CATEGORY_KEY[lead.category])}
											</span>
											{story.maxScore ? (
												<span className="tnum ml-auto rounded bg-surface-soft px-2 py-0.5 text-[11px] font-medium text-muted">
													{t("news.score")} {story.maxScore}
												</span>
											) : null}
										</div>

										<h2 className="mt-2 text-[17px] font-semibold leading-snug tracking-tight text-ink">
											<a
												href={lead.url}
												target="_blank"
												rel="noreferrer"
												className="inline-flex items-baseline gap-1 transition-colors group-hover:text-accent"
											>
												<span>{title}</span>
												<ArrowUpRight className="inline h-3.5 w-3.5 shrink-0 translate-y-0.5 text-faint opacity-0 transition-opacity group-hover:text-accent group-hover:opacity-100" />
											</a>
										</h2>

										{summary ? (
											<p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{summary}</p>
										) : null}

										{lead.reasonZh && lang === "zh" ? (
											<div className="mt-2.5 flex items-start gap-2 rounded-md bg-surface-soft/80 px-3 py-2 text-xs leading-relaxed text-ink">
												<span className="mt-0.5 h-3.5 w-0.5 shrink-0 rounded-full bg-accent" />
												<p>
													<span className="font-semibold text-accent-deep">{t("news.reason")}：</span>
													{lead.reasonZh}
												</p>
											</div>
										) : null}

										{story.coverage.length > 1 ? (
											<details className="mt-2.5 border-t border-border/70 pt-2 text-xs">
												<summary className="inline-flex cursor-pointer select-none items-center gap-1 font-medium text-muted transition-colors hover:text-accent">
													<ChevronDown className="h-3.5 w-3.5" />
													<span>{t("hot.coverageTimeline", { n: story.coverage.length })}</span>
												</summary>
												<ul className="mt-2 space-y-1.5 pl-4">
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
								</div>
							</li>
						);
					})}
				</ol>
			)}
		</div>
	);
}
