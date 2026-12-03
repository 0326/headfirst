import { data, Link } from "react-router";
import { ArrowLeft, ArrowUpRight, Sparkles } from "lucide-react";
import type { Route } from "./+types/news.$hash";
import { getNewsItemByHash, listNewsItems } from "../../workers/db";
import { buildSeoMeta, SITE_ORIGIN } from "../lib/seo";
import { matchTopicsForText } from "../lib/topics";
import { fmtDate, safeQuery } from "../lib/utils";
import { Badge, Card } from "../components/ui";
import { EntityMark, TopicHubMark } from "../components/visuals";
import { JsonLd } from "../components/JsonLd";
import { useT } from "../lib/i18n";

export function meta({ data: d }: Route.MetaArgs) {
	const item = d?.item;
	if (!item) {
		return buildSeoMeta({
			title: "资讯未找到 | 头号前沿",
			description: "头号前沿具身智能资讯解读页。",
			path: "/",
		});
	}
	const title = `${item.titleZh ?? item.rawTitle} | 头号前沿`;
	const description =
		item.summaryZh ??
		item.summaryEn ??
		item.rawBody?.slice(0, 160) ??
		`${item.sourceName} 发布的具身智能与机器人最新动态。`;
	return buildSeoMeta({
		title,
		description,
		path: `/news/${item.urlHash}`,
		type: "article",
		publishedAt: item.publishedAt,
		ogSubtitle: `${item.sourceName} · ${fmtDate(item.publishedAt)}`,
	});
}

export async function loader({ params, context }: Route.LoaderArgs) {
	const db = context.cloudflare.env.DB;
	const item = await safeQuery(() => getNewsItemByHash(db, params.hash), null);
	if (!item) throw data("News item not found", { status: 404 });

	const moreNews = await safeQuery(
		() => listNewsItems(db, { mode: "featured", category: item.category, limit: 6 }),
		[],
	);
	const relatedTopics = matchTopicsForText(
		`${item.titleZh ?? ""} ${item.rawTitle} ${item.entities.join(" ")} ${item.tags.join(" ")}`,
		4,
	);

	return {
		item,
		relatedTopics,
		moreNews: moreNews.filter((n) => n.urlHash !== item.urlHash).slice(0, 5),
	};
}

export default function NewsDetail({ loaderData }: Route.ComponentProps) {
	const { item, relatedTopics, moreNews } = loaderData;
	const { t, lang } = useT();
	const title =
		lang === "zh"
			? (item.titleZh ?? item.rawTitle)
			: (item.titleEn ?? item.rawTitle);
	const summary =
		lang === "zh"
			? (item.summaryZh ?? item.summaryEn ?? item.rawBody)
			: (item.summaryEn ?? item.rawBody ?? item.summaryZh);

	const newsArticleLd = {
		"@context": "https://schema.org",
		"@type": "NewsArticle",
		headline: item.titleZh ?? item.rawTitle,
		description: item.summaryZh ?? item.summaryEn ?? undefined,
		datePublished: item.publishedAt,
		dateModified: item.enrichedAt ?? item.fetchedAt,
		mainEntityOfPage: `${SITE_ORIGIN}/news/${item.urlHash}`,
		author: { "@type": "Organization", name: item.sourceName },
		publisher: {
			"@type": "Organization",
			name: "头号前沿 (headfirst.tech)",
			url: SITE_ORIGIN,
		},
		isBasedOn: item.url,
		keywords: [...item.tags, ...item.entities].join(", "),
	};

	const breadcrumbLd = {
		"@context": "https://schema.org",
		"@type": "BreadcrumbList",
		itemListElement: [
			{ "@type": "ListItem", position: 1, name: "头号前沿", item: SITE_ORIGIN },
			{ "@type": "ListItem", position: 2, name: title, item: `${SITE_ORIGIN}/news/${item.urlHash}` },
		],
	};

	return (
		<div className="max-w-3xl">
			<JsonLd data={newsArticleLd} />
			<JsonLd data={breadcrumbLd} />

			<Link
				to="/"
				className="mb-5 inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-accent"
			>
				<ArrowLeft className="h-3.5 w-3.5" />
				<span>{lang === "zh" ? "返回具身精选流" : "Back to Feed"}</span>
			</Link>

			<article
				className="rounded-xl border border-border bg-surface p-6 sm:p-7"
				data-hf-news={item.urlHash}
				data-hf-slot="detail"
			>
				<div className="flex flex-wrap items-center gap-2 text-xs text-faint">
					<EntityMark name={item.sourceName} sourceKey={item.sourceKey} url={item.url} size="sm" />
					<span className="font-medium text-ink">{item.sourceName}</span>
					{item.sourceTier === "T1" ? <Badge tone="real">{t("news.tier.T1")}</Badge> : null}
					<span className="tnum">{fmtDate(item.publishedAt)}</span>
					{item.aiScore != null ? (
						<span className="tnum ml-auto rounded bg-accent-bg px-2 py-0.5 text-[11px] font-semibold text-accent-deep">
							AI {item.aiScore}
						</span>
					) : null}
				</div>

				<h1 className="mt-3 text-2xl font-semibold leading-snug tracking-tight text-ink sm:text-[26px]">
					{title}
				</h1>

				{item.rawTitle && item.rawTitle !== title ? (
					<p className="mt-1.5 text-xs text-faint">{item.rawTitle}</p>
				) : null}

				{item.imageUrl ? (
					<div className="mt-5 overflow-hidden rounded-lg border border-border/80 bg-surface-soft">
						<img
							src={item.imageUrl}
							alt={title}
							loading="eager"
							decoding="async"
							referrerPolicy="no-referrer"
							className="max-h-96 w-full object-cover"
						/>
					</div>
				) : null}

				{summary ? (
					<div className="mt-5 space-y-3 text-[15px] leading-7 text-ink/90">
						<p>{summary}</p>
					</div>
				) : null}

				{item.reasonZh ? (
					<div className="mt-5 rounded-lg border-l-2 border-l-accent bg-surface-soft/75 px-4 py-3 text-sm leading-relaxed text-muted">
						<span className="inline-flex items-center gap-1 font-semibold text-accent-deep">
							<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
							<span>{t("news.reason")}：</span>
						</span>
						{item.reasonZh}
					</div>
				) : null}

				{(item.entities.length > 0 || item.tags.length > 0) && (
					<div className="mt-5 flex flex-wrap gap-1.5">
						{item.entities.map((ent) => (
							<Badge key={`e-${ent}`} tone="accent">
								{ent}
							</Badge>
						))}
						{item.tags.map((tag) => (
							<Badge key={`t-${tag}`}>{tag}</Badge>
						))}
					</div>
				)}

				<div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
					<span className="text-xs text-faint">
						{lang === "zh"
							? `原始信源：${item.sourceName}（头号前沿提供 AI 提炼与跨源聚簇）`
							: `Original source: ${item.sourceName}`}
					</span>
					<a
						href={item.url}
						target="_blank"
						rel="noreferrer"
						data-hf-news-click={item.urlHash}
						data-hf-slot="detail"
						data-hf-track="detail_original_cta"
						className="inline-flex items-center gap-1 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
					>
						<span>{lang === "zh" ? "阅读原文" : "Read Original"}</span>
						<ArrowUpRight className="h-3.5 w-3.5" />
					</a>
				</div>
			</article>

			{item.relatedItems.length > 0 && (
				<section className="mt-8">
					<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
						{lang === "zh"
							? `同事件多源报道（共 ${item.relatedItems.length + 1} 家）`
							: `Multi-source Coverage (${item.relatedItems.length + 1})`}
					</h2>
					<Card className="divide-y divide-border p-0">
						{item.relatedItems.map((rel) => (
							<div key={rel.url} className="flex items-baseline justify-between gap-3 px-5 py-3.5 text-sm">
								<a
									href={rel.url}
									target="_blank"
									rel="noreferrer"
									className="min-w-0 truncate text-muted transition-colors hover:text-accent hover:underline"
								>
									<span className="mr-2 font-medium text-ink">{rel.sourceName}</span>
									{lang === "zh" ? (rel.titleZh ?? rel.rawTitle) : rel.rawTitle}
								</a>
								<span className="tnum shrink-0 text-xs text-faint">{fmtDate(rel.publishedAt)}</span>
							</div>
						))}
					</Card>
				</section>
			)}

			{relatedTopics.length > 0 && (
				<section className="mt-8">
					<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
						{lang === "zh" ? "所属专题" : "Related Topics"}
					</h2>
					<div className="flex flex-wrap gap-2">
						{relatedTopics.map((topic) => (
							<Link
								key={topic.slug}
								to={`/topics/${topic.slug}`}
								className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
							>
								<TopicHubMark slug={topic.slug} name={topic.nameZh} size="xs" />
								<span>{lang === "zh" ? topic.nameZh : topic.nameEn} →</span>
							</Link>
						))}
					</div>
				</section>
			)}

			{moreNews.length > 0 && (
				<section className="mt-8">
					<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
						{lang === "zh" ? "同频道近期精选" : "More in This Category"}
					</h2>
					<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
						{moreNews.map((n) => (
							<Link
								key={n.urlHash}
								to={`/news/${n.urlHash}`}
								className="flex items-baseline justify-between gap-3 px-5 py-3.5 text-sm transition-colors hover:bg-surface-hover"
							>
								<span className="min-w-0 truncate font-medium text-ink hover:text-accent">
									{lang === "zh" ? (n.titleZh ?? n.rawTitle) : (n.titleEn ?? n.rawTitle)}
								</span>
								<span className="tnum shrink-0 text-xs text-faint">{fmtDate(n.publishedAt)}</span>
							</Link>
						))}
					</div>
				</section>
			)}
		</div>
	);
}
