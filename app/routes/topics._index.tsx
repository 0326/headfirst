import { Link } from "react-router";
import type { Route } from "./+types/topics._index";
import { TOPIC_HUBS } from "../lib/topics";
import { buildSeoMeta, SITE_ORIGIN } from "../lib/seo";
import { Badge, Card, PageHeader } from "../components/ui";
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

export default function TopicsIndex(_: Route.ComponentProps) {
	const { lang } = useT();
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
			/>

			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{TOPIC_HUBS.map((topic) => (
					<Link key={topic.slug} to={`/topics/${topic.slug}`} prefetch="intent" className="group block">
						<Card className="flex h-full flex-col justify-between transition-colors group-hover:border-border-strong">
							<div>
								<div className="flex items-center justify-between gap-2 text-xs">
									<span className="font-mono text-[11px] text-faint">/{topic.slug}</span>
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
												? "消费端"
												: "Consumer"
											: topic.audience === "industry"
												? lang === "zh"
													? "行业端"
													: "Industry"
												: lang === "zh"
													? "消费 + 行业"
													: "Consumer & Pro"}
									</Badge>
								</div>
								<h2 className="mt-2.5 text-[18px] font-semibold tracking-tight text-ink transition-colors group-hover:text-accent">
									{lang === "zh" ? topic.nameZh : topic.nameEn}
								</h2>
								<p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-muted">
									{lang === "zh" ? topic.summaryZh : topic.summaryEn}
								</p>
							</div>
							<div className="mt-4 border-t border-border/70 pt-3 text-xs font-medium text-accent">
								{lang === "zh" ? "查看专题动态 →" : "Explore topic →"}
							</div>
						</Card>
					</Link>
				))}
			</div>
		</div>
	);
}
