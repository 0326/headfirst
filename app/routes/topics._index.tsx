import { Link } from "react-router";
import { Compass } from "lucide-react";
import type { Route } from "./+types/topics._index";
import { TOPIC_HUBS, type TopicHub } from "../lib/topics";
import { buildSeoMeta, SITE_ORIGIN } from "../lib/seo";
import { Badge, Card, PageHeader } from "../components/ui";
import {
	EDITORIAL_VISUALS,
	EditorialCover,
	FLAGSHIP_TOPIC_VISUALS,
	TopicHubMark,
} from "../components/visuals";
import { JsonLd } from "../components/JsonLd";
import { useT } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return buildSeoMeta({
		title: "具身智能专题广场：人形机器人、消费级机器人、VLA 与核心厂商 | 头号前沿",
		description:
			"头号前沿（headfirst.tech）具身智能与消费级机器人专题索引：按人形机器人、家用消费机器人、VLA 大模型、灵巧手、宇树、智元、特斯拉 Optimus、外骨骼与扫地机械臂系统追踪。",
		path: "/topics",
		ogSubtitle: "12 大具身智能与消费级机器人实时专题",
	});
}

function AudienceBadge({ audience, lang }: { audience: TopicHub["audience"]; lang: "zh" | "en" }) {
	return (
		<Badge
			tone={
				audience === "consumer" ? "good" : audience === "industry" ? "sim" : "accent"
			}
		>
			{audience === "consumer"
				? lang === "zh"
					? "消费端"
					: "Consumer"
				: audience === "industry"
					? lang === "zh"
						? "行业端"
						: "Industry"
					: lang === "zh"
						? "消费 + 行业"
						: "Consumer & Pro"}
		</Badge>
	);
}

export default function TopicsIndex(_: Route.ComponentProps) {
	const { lang } = useT();
	const flagshipTopics = TOPIC_HUBS.filter((t) => Boolean(FLAGSHIP_TOPIC_VISUALS[t.slug]));
	const directoryTopics = TOPIC_HUBS.filter((t) => !FLAGSHIP_TOPIC_VISUALS[t.slug]);

	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "CollectionPage",
		name: "具身智能与机器人专题广场",
		url: `${SITE_ORIGIN}/topics`,
		mainEntity: {
			"@type": "ItemList",
			itemListElement: TOPIC_HUBS.map((topic, idx) => ({
				"@type": "ListItem",
				position: idx + 1,
				name: topic.nameZh,
				url: `${SITE_ORIGIN}/topics/${topic.slug}`,
			})),
		},
	};

	return (
		<div>
			<JsonLd data={jsonLd} />
			<PageHeader
				title={lang === "zh" ? "具身智能专题" : "Embodied AI Topics"}
				lede={
					lang === "zh"
						? "覆盖消费级新品与行业前沿的 12 个核心主题页，实时汇聚相关精选资讯、厂商进展与常见问题。"
						: "12 curated live hubs spanning consumer robotics and frontier embodied AI."
				}
				icon={<Compass className="h-4 w-4" />}
			/>

			{/* Tier 1: 3 Flagship Visual Pillars (each with a unique editorial photograph) */}
			<section className="mb-8">
				<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
					{lang === "zh" ? "核心赛道" : "Core Pillars"}
				</h2>
				<div className="grid gap-4 lg:grid-cols-3">
					{flagshipTopics.map((topic) => {
						const visualKey = FLAGSHIP_TOPIC_VISUALS[topic.slug]!;
						const visual = EDITORIAL_VISUALS[visualKey];
						return (
							<Link
								key={topic.slug}
								to={`/topics/${topic.slug}`}
								prefetch="intent"
								className="group block"
							>
								<Card className="flex h-full flex-col justify-between overflow-hidden p-0 transition-colors group-hover:border-border-strong">
									<div>
										<EditorialCover
											visual={visual}
											lang={lang}
											showBadge={false}
											aspectClass="aspect-[16/9]"
											className="rounded-none border-x-0 border-t-0"
										/>
										<div className="p-5">
											<div className="flex items-center justify-between gap-2 text-xs">
												<div className="flex items-center gap-2">
													<TopicHubMark slug={topic.slug} name={topic.nameZh} size="sm" />
													<span className="font-mono text-[11px] text-faint">/{topic.slug}</span>
												</div>
												<AudienceBadge audience={topic.audience} lang={lang} />
											</div>
											<h3 className="mt-2.5 text-[18px] font-semibold tracking-tight text-ink transition-colors group-hover:text-accent">
												{lang === "zh" ? topic.nameZh : topic.nameEn}
											</h3>
											<p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-muted">
												{lang === "zh" ? topic.summaryZh : topic.summaryEn}
											</p>
										</div>
									</div>
									<div className="border-t border-border/70 px-5 py-3 text-xs font-medium text-accent">
										{lang === "zh" ? "查看专题动态 →" : "Explore topic →"}
									</div>
								</Card>
							</Link>
						);
					})}
				</div>
			</section>

			{/* Tier 2: 9 Specialized Hardware & Vendor Hubs (clean icon-anchored directory) */}
			<section>
				<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
					{lang === "zh" ? "细分形态与头部厂商" : "Hardware Categories & Frontier Labs"}
				</h2>
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{directoryTopics.map((topic) => (
						<Link
							key={topic.slug}
							to={`/topics/${topic.slug}`}
							prefetch="intent"
							className="group block"
						>
							<Card className="flex h-full flex-col justify-between transition-colors group-hover:border-border-strong">
								<div>
									<div className="flex items-center justify-between gap-2 text-xs">
										<TopicHubMark slug={topic.slug} name={topic.nameZh} size="md" />
										<AudienceBadge audience={topic.audience} lang={lang} />
									</div>
									<h3 className="mt-3 text-[17px] font-semibold tracking-tight text-ink transition-colors group-hover:text-accent">
										{lang === "zh" ? topic.nameZh : topic.nameEn}
									</h3>
									<p className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-muted">
										{lang === "zh" ? topic.summaryZh : topic.summaryEn}
									</p>
								</div>
								<div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-xs">
									<span className="font-mono text-[11px] text-faint">/{topic.slug}</span>
									<span className="font-medium text-accent">
										{lang === "zh" ? "进入专题 →" : "Explore →"}
									</span>
								</div>
							</Card>
						</Link>
					))}
				</div>
			</section>
		</div>
	);
}
