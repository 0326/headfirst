import { data, Link } from "react-router";
import type { Route } from "./+types/topics.$slug";
import { getTopicHub, TOPIC_HUBS } from "../lib/topics";
import { buildSeoMeta, SITE_ORIGIN } from "../lib/seo";
import { listModels, listNewsForTopic } from "../../workers/db";
import { safeQuery } from "../lib/utils";
import { NewsCard } from "../components/NewsCard";
import { Badge, Card, EmptyState } from "../components/ui";
import {
	EditorialCover,
	EntityMark,
	TopicHubMark,
	resolveEditorialVisual,
} from "../components/visuals";
import { JsonLd } from "../components/JsonLd";
import { useT } from "../lib/i18n";

export function meta({ data: d }: Route.MetaArgs) {
	const topic = d?.topic;
	if (!topic) {
		return buildSeoMeta({
			title: "专题未找到 | 头号前沿",
			description: "头号前沿具身智能专题页。",
			path: "/topics",
		});
	}
	return buildSeoMeta({
		title: topic.seoTitle,
		description: topic.descriptionZh,
		path: `/topics/${topic.slug}`,
		ogSubtitle: `${topic.nameZh} · ${topic.nameEn}`,
	});
}

export async function loader({ params, context }: Route.LoaderArgs) {
	const topic = getTopicHub(params.slug);
	if (!topic) throw data("Topic not found", { status: 404 });

	const db = context.cloudflare.env.DB;
	const [news, allModels] = await Promise.all([
		safeQuery(
			() =>
				listNewsForTopic(db, {
					keywords: topic.keywords,
					categories: topic.categories,
					limit: 30,
				}),
			[],
		),
		safeQuery(() => listModels(db), []),
	]);

	const lowerKeywords = topic.keywords.map((k) => k.toLowerCase());
	const relatedModels = allModels
		.filter((m) => {
			const hay = `${m.name} ${m.org ?? ""} ${m.family ?? ""} ${m.slug}`.toLowerCase();
			return lowerKeywords.some((k) => hay.includes(k));
		})
		.slice(0, 6);

	return { topic, news, relatedModels };
}

export default function TopicDetail({ loaderData }: Route.ComponentProps) {
	const { topic, news, relatedModels } = loaderData;
	const { lang } = useT();
	const siblingTopics = TOPIC_HUBS.filter((t) => t.slug !== topic.slug).slice(0, 6);
	const topicVisual = resolveEditorialVisual({ topicSlug: topic.slug });

	const collectionLd = {
		"@context": "https://schema.org",
		"@type": "CollectionPage",
		name: topic.nameZh,
		description: topic.descriptionZh,
		url: `${SITE_ORIGIN}/topics/${topic.slug}`,
		isPartOf: { "@type": "WebSite", name: "头号前沿 (headfirst.tech)", url: SITE_ORIGIN },
		mainEntity: {
			"@type": "ItemList",
			itemListElement: news.slice(0, 20).map((item, i) => ({
				"@type": "ListItem",
				position: i + 1,
				name: item.titleZh ?? item.rawTitle,
				url: `${SITE_ORIGIN}/news/${item.urlHash}`,
			})),
		},
	};

	const breadcrumbLd = {
		"@context": "https://schema.org",
		"@type": "BreadcrumbList",
		itemListElement: [
			{ "@type": "ListItem", position: 1, name: "头号前沿", item: SITE_ORIGIN },
			{ "@type": "ListItem", position: 2, name: "专题", item: `${SITE_ORIGIN}/topics` },
			{ "@type": "ListItem", position: 3, name: topic.nameZh, item: `${SITE_ORIGIN}/topics/${topic.slug}` },
		],
	};

	const faqLd = topic.faqs.length
		? {
				"@context": "https://schema.org",
				"@type": "FAQPage",
				mainEntity: topic.faqs.map((faq) => ({
					"@type": "Question",
					name: faq.q,
					acceptedAnswer: {
						"@type": "Answer",
						text: faq.a,
					},
				})),
			}
		: null;

	return (
		<div className="max-w-4xl">
			<JsonLd data={collectionLd} />
			<JsonLd data={breadcrumbLd} />
			{faqLd ? <JsonLd data={faqLd} /> : null}

			<nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-faint">
				<Link to="/" className="hover:text-accent">
					{lang === "zh" ? "首页" : "Home"}
				</Link>
				<span>/</span>
				<Link to="/topics" className="hover:text-accent">
					{lang === "zh" ? "专题" : "Topics"}
				</Link>
				<span>/</span>
				<span className="text-muted">{lang === "zh" ? topic.nameZh : topic.nameEn}</span>
			</nav>

			<header className="mb-8 overflow-hidden rounded-xl border border-border bg-surface p-5 sm:p-6">
				<div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-2.5">
							<TopicHubMark slug={topic.slug} name={topic.nameZh} size="md" />
							<h1 className="text-2xl font-semibold tracking-tight text-ink">
								{lang === "zh" ? topic.nameZh : topic.nameEn}
							</h1>
							<Badge
								tone={
									topic.audience === "consumer"
										? "good"
										: topic.audience === "industry"
											? "sim"
											: "accent"
								}
							>
								{topic.audience === "consumer"
									? lang === "zh"
										? "消费端专题"
										: "Consumer"
									: topic.audience === "industry"
										? lang === "zh"
											? "行业前沿"
											: "Industry"
										: lang === "zh"
											? "消费 + 行业"
											: "Consumer & Pro"}
							</Badge>
						</div>
						<p className="mt-2.5 text-sm leading-relaxed text-muted">
							{lang === "zh" ? topic.summaryZh : topic.summaryEn}
						</p>
					</div>
					<EditorialCover
						visual={topicVisual}
						lang={lang}
						priority
						showBadge={false}
						aspectClass="aspect-[16/9] sm:aspect-[16/10]"
						className="shrink-0 sm:w-56"
					/>
				</div>
			</header>

			{relatedModels.length > 0 && (
				<section className="mb-8">
					<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
						{lang === "zh" ? "相关具身模型与策略" : "Related Models"}
					</h2>
					<div className="flex flex-wrap gap-2">
						{relatedModels.map((m) => (
							<Link
								key={m.slug}
								to={`/models/${m.slug}`}
								className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent"
							>
								<EntityMark name={m.org ?? m.name} sourceKey={m.slug} size="xs" />
								<span>{m.name}</span>
								{m.org ? <span className="text-faint">· {m.org}</span> : null}
							</Link>
						))}
					</div>
				</section>
			)}

			<section className="mb-10">
				<div className="mb-3 flex items-center justify-between">
					<h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-faint">
						{lang === "zh" ? "最新相关资讯" : "Latest Updates"}
					</h2>
					<span className="tnum text-xs text-faint">{news.length}</span>
				</div>
				{news.length > 0 ? (
					<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
						{news.map((item) => (
							<NewsCard key={item.urlHash} item={item} variant="stream" slot="topic" />
						))}
					</div>
				) : (
					<EmptyState>
						{lang === "zh"
							? "该专题正随每小时自动抓取持续扩充，稍后即可看到最新进展。"
							: "Fresh stories for this topic populate automatically on each hourly crawl."}
					</EmptyState>
				)}
			</section>

			{topic.faqs.length > 0 && (
				<section className="mb-10">
					<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
						{lang === "zh" ? "常见问题（FAQ）" : "Frequently Asked Questions"}
					</h2>
					<Card className="divide-y divide-border p-0">
						{topic.faqs.map((faq) => (
							<div key={faq.q} className="px-5 py-4 sm:px-6">
								<h3 className="text-[15px] font-semibold text-ink">{faq.q}</h3>
								<p className="mt-1.5 text-[14px] leading-relaxed text-muted">{faq.a}</p>
							</div>
						))}
					</Card>
				</section>
			)}

			<section>
				<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
					{lang === "zh" ? "更多具身智能专题" : "More Topics"}
				</h2>
				<div className="flex flex-wrap gap-2">
					{siblingTopics.map((s) => (
						<Link
							key={s.slug}
							to={`/topics/${s.slug}`}
							className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-strong hover:text-ink"
						>
							<TopicHubMark slug={s.slug} name={s.nameZh} size="xs" />
							<span>{lang === "zh" ? s.nameZh : s.nameEn}</span>
						</Link>
					))}
				</div>
			</section>
		</div>
	);
}
