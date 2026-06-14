import type { Route } from "./+types/about";
import { PageHeader } from "../components/ui";
import { useT } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "About & Method | headfirst.tech" },
		{
			name: "description",
			content:
				"headfirst.tech is a neutral, AI-maintained aggregator for embodied intelligence. Methodology, provenance guardrails, open data and how to report issues.",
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
						<a className="text-clay hover:underline" href="/data/datasets.json">
							datasets
						</a>
						,{" "}
						<a className="text-clay hover:underline" href="/data/leaderboard.json">
							leaderboard
						</a>
						,{" "}
						<a className="text-clay hover:underline" href="/data/papers.json">
							papers
						</a>
						,{" "}
						<a className="text-clay hover:underline" href="/data/models.json">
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
