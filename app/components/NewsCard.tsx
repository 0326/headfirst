import type {
	NewsCategory,
	NewsItemWithRelated,
	SourceTier,
} from "../../shared/schema";
import { useT, type I18nKey, type Lang } from "../lib/i18n";
import { Badge } from "./ui";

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

export function NewsCard({ item }: { item: NewsItemWithRelated }) {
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

	return (
		<article className="rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong sm:p-5">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
				{timeStr ? <span className="tnum font-medium text-faint">{timeStr}</span> : null}
				<span className="font-medium text-ink">{item.sourceName}</span>
				<Badge tone={tierTone(item.sourceTier)}>{t(TIER_KEY[item.sourceTier])}</Badge>
				<Badge tone={categoryTone(item.category)}>{t(CATEGORY_KEY[item.category])}</Badge>

				{item.aiScore != null ? (
					<span
						className={
							highScore
								? "tnum ml-auto inline-flex items-center gap-1 rounded-full bg-clay-bg px-2.5 py-0.5 font-semibold text-clay-deep"
								: "tnum ml-auto inline-flex items-center gap-1 rounded-full bg-surface-soft px-2.5 py-0.5 font-medium text-muted"
						}
					>
						<span>{t("news.score")}</span>
						<span>{item.aiScore}</span>
					</span>
				) : null}
			</div>

			<h3 className="mt-2.5 text-lg leading-snug text-ink">
				<a
					href={item.url}
					target="_blank"
					rel="noreferrer"
					className="transition-colors hover:text-clay-deep"
				>
					{title}
				</a>
			</h3>

			{summary ? (
				<p className="mt-2 text-sm leading-relaxed text-muted">{summary}</p>
			) : null}

			{item.reasonZh && lang === "zh" ? (
				<div className="mt-3 rounded-lg border-l-2 border-l-clay bg-surface-soft/80 px-3 py-2 text-xs leading-relaxed text-ink">
					<span className="font-semibold text-clay-deep">{t("news.reason")}：</span>
					{item.reasonZh}
				</div>
			) : null}

			<div className="mt-3 flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-1.5">
					{item.entities.slice(0, 3).map((ent) => (
						<span
							key={`e-${ent}`}
							className="rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-ink"
						>
							{ent}
						</span>
					))}
					{item.tags.slice(0, 3).map((tag) => (
						<span
							key={`t-${tag}`}
							className="rounded px-1.5 py-0.5 text-[11px] text-faint"
						>
							#{tag}
						</span>
					))}
				</div>

				<a
					href={item.url}
					target="_blank"
					rel="noreferrer"
					className="text-xs font-medium text-clay hover:underline"
				>
					{t("news.readSource")}
				</a>
			</div>

			{item.relatedCount > 0 ? (
				<details className="mt-3 border-t border-border/70 pt-2.5 text-xs">
					<summary className="cursor-pointer select-none font-medium text-muted hover:text-clay-deep">
						{t("news.moreCoverage", { n: item.relatedCount })}
					</summary>
					<ul className="mt-2 space-y-1.5 pl-2">
						{item.relatedItems.map((rel) => (
							<li key={rel.url} className="flex items-baseline justify-between gap-3">
								<a
									href={rel.url}
									target="_blank"
									rel="noreferrer"
									className="min-w-0 truncate text-muted hover:text-clay-deep hover:underline"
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
