import {
	CheckCircle2,
	Database,
	GitCompare,
	MessageSquareWarning,
	Scale,
	ShieldCheck,
} from "lucide-react";
import type { Route } from "./+types/about";
import { PageHeader } from "../components/ui";
import { useT } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "关于头号前沿 | headfirst.tech — 具身智能第一站" },
		{
			name: "description",
			content:
				"头号前沿（headfirst.tech）— 具身智能第一站。信源分级、AI 精选评分、跨源事件聚簇、防幻觉护栏与开放数据接口说明。",
		},
	];
}

export default function About(_: Route.ComponentProps) {
	const { t } = useT();
	return (
		<div className="prose-neutral max-w-2xl">
			<PageHeader
				title={t("ab.title")}
				lede={t("ab.lede")}
				icon={<ShieldCheck className="h-4 w-4" />}
			/>
			<div className="space-y-6 text-muted">
				<section>
					<h2 className="mb-2 flex items-center gap-2 text-xl text-ink">
						<Scale className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
						<span>{t("ab.neutrality.h")}</span>
					</h2>
					<p className="leading-relaxed">{t("ab.neutrality.p")}</p>
				</section>
				<section>
					<h2 className="mb-2 flex items-center gap-2 text-xl text-ink">
						<CheckCircle2 className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
						<span>{t("ab.provenance.h")}</span>
					</h2>
					<p className="leading-relaxed">{t("ab.provenance.p")}</p>
				</section>
				<section>
					<h2 className="mb-2 flex items-center gap-2 text-xl text-ink">
						<GitCompare className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
						<span>{t("ab.comparability.h")}</span>
					</h2>
					<p className="leading-relaxed">{t("ab.comparability.p")}</p>
				</section>
				<section>
					<h2 className="mb-2 flex items-center gap-2 text-xl text-ink">
						<Database className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
						<span>{t("ab.openData.h")}</span>
					</h2>
					<p className="leading-relaxed">
						{t("ab.openData.p")}{" "}
						<a className="text-accent hover:underline" href="/api/v1/news">
							/api/v1/news
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/api/v1/hot">
							/api/v1/hot
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/feed.xml">
							/feed.xml
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/llms.txt">
							/llms.txt
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/data/news.json">
							news
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/data/datasets.json">
							datasets
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/data/leaderboard.json">
							leaderboard
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/data/papers.json">
							papers
						</a>
						,{" "}
						<a className="text-accent hover:underline" href="/data/models.json">
							models
						</a>
						.
					</p>
				</section>
				<section>
					<h2 className="mb-2 flex items-center gap-2 text-xl text-ink">
						<MessageSquareWarning className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
						<span>{t("ab.report.h")}</span>
					</h2>
					<p className="leading-relaxed">{t("ab.report.p")}</p>
				</section>
			</div>
		</div>
	);
}
