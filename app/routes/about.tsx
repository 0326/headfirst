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
			<PageHeader title={t("ab.title")} lede={t("ab.lede")} />
			<div className="space-y-6 text-muted">
				<section>
					<h2 className="mb-2 text-xl text-ink">{t("ab.neutrality.h")}</h2>
					<p>{t("ab.neutrality.p")}</p>
				</section>
				<section>
					<h2 className="mb-2 text-xl text-ink">{t("ab.provenance.h")}</h2>
					<p>{t("ab.provenance.p")}</p>
				</section>
				<section>
					<h2 className="mb-2 text-xl text-ink">{t("ab.comparability.h")}</h2>
					<p>{t("ab.comparability.p")}</p>
				</section>
				<section>
					<h2 className="mb-2 text-xl text-ink">{t("ab.openData.h")}</h2>
					<p>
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
					<h2 className="mb-2 text-xl text-ink">{t("ab.report.h")}</h2>
					<p>{t("ab.report.p")}</p>
				</section>
			</div>
		</div>
	);
}
