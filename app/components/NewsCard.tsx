import { Link } from "react-router";
import { ArrowUpRight, ChevronDown, Sparkles } from "lucide-react";
import type {
	NewsCategory,
	NewsItemWithRelated,
	SourceTier,
} from "../../shared/schema";
import { useT, type I18nKey, type Lang } from "../lib/i18n";
import { EntityMark } from "./visuals";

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

export function formatTimeHm(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatDayHeading(dayIso: string, lang: Lang): string {
	const d = new Date(`${dayIso}T00:00:00Z`);
	if (Number.isNaN(d.getTime())) return dayIso;
	const today = new Date().toISOString().slice(0, 10);
	const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
	if (lang === "zh") {
		const m = d.getUTCMonth() + 1;
		const day = d.getUTCDate();
		const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
		const wd = weekdays[d.getUTCDay()];
		const prefix = dayIso === today ? "今天 · " : dayIso === yesterday ? "昨天 · " : "";
		return `${prefix}${m}月${day}日 ${wd}`;
	}
	const prefix = dayIso === today ? "Today · " : dayIso === yesterday ? "Yesterday · " : "";
	return `${prefix}${dayIso}`;
}

/**
 * Distilled scan-first news item:
 * 3 clean visual layers only (Quiet Meta -> Strong Headline -> 2-line Summary),
 * with AI点评 & multi-source coverage neatly tucked into progressive disclosures.
 */
export function NewsCard({
	item,
	variant = "stream",
	slot = "stream_rest",
}: {
	item: NewsItemWithRelated;
	variant?: "stream" | "card";
	slot?: string;
}) {
	const { t, lang } = useT();
	const title =
		lang === "zh"
			? (item.titleZh ?? item.rawTitle)
			: (item.titleEn ?? item.rawTitle);
	const summary =
		lang === "zh"
			? (item.summaryZh ?? item.summaryEn ?? item.rawBody?.slice(0, 200) ?? null)
			: (item.summaryEn ?? item.rawBody?.slice(0, 200) ?? item.summaryZh ?? null);
	const timeStr = formatTimeHm(item.publishedAt);
	const highScore = (item.aiScore ?? 0) >= 82;
	const hasAiNote = Boolean(item.reasonZh && lang === "zh");

	const containerClass =
		variant === "card"
			? "group rounded-lg border border-border bg-surface p-5 transition-colors hover:border-border-strong sm:p-6"
			: "group px-5 py-5 transition-colors hover:bg-surface-hover sm:px-6 sm:py-5.5";

	return (
		<article className={containerClass} data-hf-news={item.urlHash} data-hf-slot={slot}>
			{/* Layer 1: Quiet single-line meta with compact publisher mark */}
			<div className="flex items-center gap-2 text-xs text-faint">
				<EntityMark name={item.sourceName} sourceKey={item.sourceKey} url={item.url} size="xs" />
				<span className="font-medium text-muted">{item.sourceName}</span>
				{timeStr ? <span className="tnum text-faint/85">{timeStr}</span> : null}
				{item.sourceTier === "T1" ? (
					<span className="rounded bg-real-bg px-1.5 py-0.5 text-[10px] font-semibold text-real">
						{t(TIER_KEY.T1)}
					</span>
				) : null}
				<span className="hidden text-faint/80 sm:inline">· {t(CATEGORY_KEY[item.category])}</span>

				{item.aiScore != null ? (
					<span
						className={
							highScore
								? "tnum ml-auto rounded bg-accent-bg px-2 py-0.5 text-[11px] font-semibold text-accent-deep"
								: "tnum ml-auto text-[11px] font-medium text-faint"
						}
					>
						{item.aiScore}
					</span>
				) : null}
			</div>

			{/* Layer 2: Unmistakable headline focal point */}
			<h3 className="mt-2 text-[18px] font-semibold leading-snug tracking-tight text-ink">
				<a
					href={item.url}
					target="_blank"
					rel="noreferrer"
					data-hf-news-click={item.urlHash}
					data-hf-track="stream_headline"
					className="inline-flex items-baseline gap-1 transition-colors group-hover:text-accent"
				>
					<span>{title}</span>
					<ArrowUpRight className="inline h-3.5 w-3.5 shrink-0 translate-y-0.5 text-faint opacity-0 transition-opacity group-hover:text-accent group-hover:opacity-100" />
				</a>
			</h3>

			{/* Layer 3: Calm 2-line clamped summary */}
			{summary ? (
				<p className="mt-2 line-clamp-2 text-[14px] leading-relaxed text-muted">
					{summary}
				</p>
			) : null}

			{/* Quiet progressive disclosures: max 2 entities + collapsible AI Note / related coverage + briefing link */}
			<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
				{item.entities.slice(0, 2).map((ent) => (
					<span
						key={`e-${ent}`}
						className="text-[11px] font-medium text-faint"
					>
						{ent}
					</span>
				))}

				{hasAiNote ? (
					<details className="inline-block open:w-full" data-hf-track="stream_ai_reason">
						<summary className="inline-flex cursor-pointer select-none items-center gap-1 text-[11px] font-medium text-accent hover:text-accent-deep">
							<Sparkles className="h-3 w-3" aria-hidden="true" />
							<span>{t("news.reason")}</span>
							<ChevronDown className="h-3 w-3" />
						</summary>
						<p className="mt-2 rounded-md bg-surface-soft px-3 py-2 text-xs leading-relaxed text-muted">
							{item.reasonZh}
						</p>
					</details>
				) : null}

				{item.relatedCount > 0 ? (
					<details className="inline-block open:w-full" data-hf-track="stream_more_sources">
						<summary className="inline-flex cursor-pointer select-none items-center gap-0.5 text-[11px] font-medium text-muted hover:text-accent">
							<span>{t("news.moreCoverage", { n: item.relatedCount })}</span>
							<ChevronDown className="h-3 w-3" />
						</summary>
						<ul className="mt-2 space-y-1.5 rounded-md bg-surface-soft/70 px-3 py-2 text-xs">
							{item.relatedItems.map((rel) => (
								<li key={rel.url} className="flex items-baseline justify-between gap-3">
									<a
										href={rel.url}
										target="_blank"
										rel="noreferrer"
										className="min-w-0 truncate text-muted transition-colors hover:text-accent hover:underline"
									>
										<span className="mr-1.5 font-medium text-ink">{rel.sourceName}</span>
										{lang === "zh" ? (rel.titleZh ?? rel.rawTitle) : rel.rawTitle}
									</a>
									<span className="tnum shrink-0 text-[11px] text-faint">
										{rel.publishedAt.slice(5, 10)}
									</span>
								</li>
							))}
						</ul>
					</details>
				) : null}

				<Link
					to={`/news/${item.urlHash}`}
					prefetch="intent"
					data-hf-news-click={item.urlHash}
					data-hf-track="stream_brief"
					className="ml-auto text-[11px] font-medium text-faint transition-colors hover:text-accent"
				>
					{lang === "zh" ? "解读 →" : "Brief →"}
				</Link>
			</div>
		</article>
	);
}
