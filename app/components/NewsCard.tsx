import { ArrowUpRight, ChevronDown } from "lucide-react";
import type {
	NewsCategory,
	NewsItemWithRelated,
	SourceTier,
} from "../../shared/schema";
import { useT, type I18nKey, type Lang } from "../lib/i18n";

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

export function categoryTone(cat: NewsCategory): "real" | "sim" | "good" | "warn" | "neutral" {
	switch (cat) {
		case "firsthand":
			return "real";
		case "model":
			return "sim";
		case "hardware":
			return "warn";
		case "opensource":
			return "good";
		case "paper":
		case "industry":
		default:
			return "neutral";
	}
}

export function tierTone(tier: SourceTier): "real" | "good" | "neutral" {
	return tier === "T1" ? "real" : tier === "T1_5" ? "good" : "neutral";
}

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

export function NewsCard({
	item,
	variant = "stream",
}: {
	item: NewsItemWithRelated;
	variant?: "stream" | "card";
}) {
	const { t, lang } = useT();
	const title =
		lang === "zh"
			? (item.titleZh ?? item.rawTitle)
			: (item.titleEn ?? item.rawTitle);
	const summary =
		lang === "zh"
			? (item.summaryZh ?? item.summaryEn ?? item.rawBody?.slice(0, 220) ?? null)
			: (item.summaryEn ?? item.rawBody?.slice(0, 220) ?? item.summaryZh ?? null);
	const timeStr = formatTimeHm(item.publishedAt);
	const highScore = (item.aiScore ?? 0) >= 80;

	const tierTextClass =
		item.sourceTier === "T1"
			? "text-real font-semibold"
			: item.sourceTier === "T1_5"
				? "text-good font-medium"
				: "text-faint";

	const containerClass =
		variant === "card"
			? "group rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-strong sm:p-5"
			: "group px-4 py-4 transition-colors hover:bg-surface-hover sm:px-5 sm:py-4.5";

	return (
		<article className={containerClass}>
			{/* Quiet precision metadata bar */}
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
				{timeStr ? (
					<span className="tnum text-[11px] font-medium text-faint">{timeStr}</span>
				) : null}
				<span className="font-medium text-ink">{item.sourceName}</span>
				<span className="text-border-strong">·</span>
				<span className={`text-[11px] ${tierTextClass}`}>{t(TIER_KEY[item.sourceTier])}</span>
				<span className="text-border-strong">·</span>
				<span className="text-[11px] text-muted">{t(CATEGORY_KEY[item.category])}</span>

				{item.aiScore != null ? (
					<span
						className={
							highScore
								? "tnum ml-auto inline-flex items-center gap-1 rounded bg-accent-bg px-2 py-0.5 text-[11px] font-semibold text-accent-deep"
								: "tnum ml-auto inline-flex items-center gap-1 rounded bg-surface-soft px-2 py-0.5 text-[11px] font-medium text-muted"
						}
					>
						<span>{t("news.score")}</span>
						<span>{item.aiScore}</span>
					</span>
				) : null}
			</div>

			{/* Crisp headline */}
			<h3 className="mt-2 text-[17px] font-semibold leading-snug tracking-tight text-ink">
				<a
					href={item.url}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-baseline gap-1 transition-colors group-hover:text-accent"
				>
					<span>{title}</span>
					<ArrowUpRight className="inline h-3.5 w-3.5 shrink-0 translate-y-0.5 text-faint opacity-0 transition-opacity group-hover:text-accent group-hover:opacity-100" />
				</a>
			</h3>

			{/* Answer-first summary */}
			{summary ? (
				<p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{summary}</p>
			) : null}

			{/* Minimalist recommendation reason */}
			{item.reasonZh && lang === "zh" ? (
				<div className="mt-2.5 flex items-start gap-2 rounded-md bg-surface-soft/80 px-3 py-2 text-xs leading-relaxed text-ink">
					<span className="mt-0.5 h-3.5 w-0.5 shrink-0 rounded-full bg-accent" />
					<p>
						<span className="font-semibold text-accent-deep">{t("news.reason")}：</span>
						{item.reasonZh}
					</p>
				</div>
			) : null}

			{/* Compact entity/tag footer + source link */}
			{(item.entities.length > 0 || item.tags.length > 0 || item.relatedCount > 0) ? (
				<div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
					<div className="flex flex-wrap items-center gap-1.5">
						{item.entities.slice(0, 3).map((ent) => (
							<span
								key={`e-${ent}`}
								className="rounded bg-surface-soft px-1.5 py-0.5 font-medium text-ink"
							>
								{ent}
							</span>
						))}
						{item.tags.slice(0, 3).map((tag) => (
							<span key={`t-${tag}`} className="text-faint">
								#{tag}
							</span>
						))}
					</div>

					<a
						href={item.url}
						target="_blank"
						rel="noreferrer"
						className="font-medium text-faint transition-colors hover:text-accent"
					>
						{t("news.readSource")}
					</a>
				</div>
			) : null}

			{/* Collapsible multi-source coverage */}
			{item.relatedCount > 0 ? (
				<details className="mt-2.5 border-t border-border/70 pt-2 text-xs">
					<summary className="inline-flex cursor-pointer select-none items-center gap-1 font-medium text-muted transition-colors hover:text-accent">
						<ChevronDown className="h-3.5 w-3.5" />
						<span>{t("news.moreCoverage", { n: item.relatedCount })}</span>
					</summary>
					<ul className="mt-2 space-y-1.5 pl-4">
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
		</article>
	);
}
