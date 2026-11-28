import { data, Link } from "react-router";
import type { Route } from "./+types/models.$slug";
import { getModel, listLeaderboardForModel } from "../../workers/db";
import { PageHeader, Badge, SourceTag, EmptyState, Card } from "../components/ui";
import { ReportIssue } from "../components/ReportIssue";
import { fmtPct, fmtNum, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

export function meta({ data: d }: Route.MetaArgs) {
	const name = d?.model?.name ?? "Model";
	return [
		{ title: `${name} — VLA / policy | headfirst.tech` },
		{
			name: "description",
			content: `${name}: specs, benchmark results across real-world and simulation leaderboards, and source paper.`,
		},
	];
}

export async function loader({ params, context }: Route.LoaderArgs) {
	const db = context.cloudflare.env.DB;
	const model = await safeQuery(() => getModel(db, params.slug), null);
	if (!model) throw data("Model not found", { status: 404 });
	const rows = await safeQuery(() => listLeaderboardForModel(db, params.slug), []);
	return { model, rows };
}

export default function ModelDetail({ loaderData }: Route.ComponentProps) {
	const { model, rows } = loaderData;
	const { t } = useT();
	return (
		<div>
			<PageHeader
				title={model.name}
				lede={[model.org, model.family].filter(Boolean).join(" · ") || undefined}
			/>
			<Link to="/models" prefetch="intent" className="mb-6 inline-block text-sm text-clay hover:underline">
				{t("md.allModels")}
			</Link>

			{Object.keys(model.specs).length > 0 && (
				<Card className="mb-8">
					<h2 className="mb-3 text-lg">{t("md.specs")}</h2>
					<dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
						{Object.entries(model.specs).map(([k, v]) => (
							<div key={k} className="flex justify-between gap-2 border-b border-border py-1">
								<dt className="text-faint">{k}</dt>
								<dd className="text-ink">{String(v)}</dd>
							</div>
						))}
					</dl>
				</Card>
			)}

			<h2 className="mb-4 text-xl">{t("md.results")}</h2>
			{rows.length ? (
				<div className="overflow-x-auto rounded-lg border border-border bg-surface">
					<table className="w-full text-sm">
						<thead>
							<tr className="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
								<th className="px-4 py-3 font-medium">{t("lb.col.benchmark")}</th>
								<th className="px-4 py-3 font-medium text-right">{t("lb.col.success")}</th>
								<th className="px-4 py-3 font-medium text-right">{t("lb.col.score")}</th>
								<th className="px-4 py-3 font-medium">{t("lb.col.source")}</th>
							</tr>
						</thead>
						<tbody>
							{rows.map((r) => (
								<tr key={`${r.benchmarkKey}-${r.metric}`} className="border-b border-border last:border-0">
									<td className="px-4 py-3">
										<div className="flex items-center gap-2">
											<Badge tone={r.benchmarkKind === "real" ? "real" : "sim"}>
												{r.benchmarkKind}
											</Badge>
											<span className="text-muted">{r.benchmarkName}</span>
										</div>
										{r.comparabilityFlag ? (
											<div className="mt-1 text-xs text-warn">⚠ {r.comparabilityFlag}</div>
										) : null}
									</td>
									<td className="tnum px-4 py-3 text-right text-ink">{fmtPct(r.successRate)}</td>
									<td className="tnum px-4 py-3 text-right text-muted">
										{fmtNum(r.score)}{r.score != null && r.metric === "elo" ? " Elo" : r.metric === "avg_len" ? " / 5" : ""}
									</td>
									<td className="px-4 py-3">
										<div className="flex flex-col gap-1">
											<SourceTag
												source={r.provenance.sourceKey}
												url={r.provenance.url}
												at={r.evaluatedAt}
												verified={r.provenance.verified}
											/>
											<ReportIssue
												entityType="leaderboard_entry"
												entityRef={`${r.benchmarkKey}:${r.modelSlug}`}
											/>
										</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : (
				<EmptyState>{t("md.noResults")}</EmptyState>
			)}

			{model.paperArxivId ? (
				<a
					className="mt-6 inline-block text-sm text-clay hover:underline"
					href={`https://arxiv.org/abs/${model.paperArxivId}`}
					target="_blank"
					rel="noreferrer"
				>
					{t("common.paper")}
				</a>
			) : null}
		</div>
	);
}
