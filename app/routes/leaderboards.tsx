import { Link, NavLink } from "react-router";
import type { Route } from "./+types/leaderboards";
import { listLeaderboard, type LeaderboardRow } from "../../workers/db";
import { PageHeader, Badge, SourceTag, EmptyState, Card } from "../components/ui";
import { SimVsRealScatter } from "../components/charts";
import { ReportIssue } from "../components/ReportIssue";
import { fmtPct, fmtNum } from "../lib/utils";
import { useT, type I18nKey } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Leaderboards — cross-benchmark robot-policy scoreboard | headfirst.tech" },
		{
			name: "description",
			content:
				"The only place that unifies real-world (RoboArena, RoboChallenge) and simulation (LIBERO, SimplerEnv, CALVIN, ManiSkill) robot-policy leaderboards, with an honest 'not directly comparable' layer.",
		},
	];
}

const VIEWS = [
	{ key: "real", label: "lb.view.real" },
	{ key: "sim", label: "lb.view.sim" },
	{ key: "aggregate", label: "lb.view.aggregate" },
] as const satisfies ReadonlyArray<{ key: string; label: I18nKey }>;

export async function loader({ request, context }: Route.LoaderArgs) {
	const url = new URL(request.url);
	const benchmark = url.searchParams.get("benchmark") ?? "";
	const view = (url.searchParams.get("view") ?? "real") as
		| "real"
		| "sim"
		| "aggregate";
	const db = context.cloudflare.env.DB;
	const rows = await safe(
		() =>
			listLeaderboard(
				db,
				view === "aggregate" ? {} : { kind: view === "real" ? "real" : "sim" },
			),
		[],
	);
	const scatter = await safe(() => buildScatter(db), []);
	const options = [...new Map(rows.map((row) => [row.benchmarkKey, row.benchmarkName]))];
	return { view, rows: benchmark ? rows.filter((row) => row.benchmarkKey === benchmark) : rows, scatter, options, benchmark };
}

export default function Leaderboards({ loaderData }: Route.ComponentProps) {
	const { view, rows, scatter, options, benchmark } = loaderData;
	const { t } = useT();
	return (
		<div>
			<PageHeader
				title={t("lb.title")}
				lede={t("lb.lede")}
				flag={<Badge tone="warn">{t("lb.honesty")}</Badge>}
			/>

			<div className="mb-6 flex gap-1 rounded-lg border border-border bg-surface p-1 text-sm w-fit">
				{VIEWS.map((v) => (
					<NavLink
						key={v.key}
						to={`/leaderboards?view=${v.key}`}
						prefetch="intent"
						className={
							v.key === view
								? "rounded-md bg-clay-bg px-3 py-1.5 font-medium text-clay-deep"
								: "rounded-md px-3 py-1.5 text-muted hover:text-ink"
						}
					>
						{t(v.label)}
					</NavLink>
				))}
			</div>
			{options.length > 0 && (
				<form method="get" className="mb-6 flex flex-wrap items-end gap-3">
					<input type="hidden" name="view" value={view} />
					<label className="text-sm text-muted">{t("lb.col.benchmark")}
						<select className="ml-2 rounded border border-border bg-surface px-2 py-1" name="benchmark" defaultValue={benchmark}>
							<option value="">{t("common.all")}</option>
							{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
						</select>
					</label>
					<button className="rounded border border-border bg-surface px-3 py-1 text-sm hover:text-clay">{t("common.filter")}</button>
				</form>
			)}

			{view === "aggregate" ? (
				<div className="mb-6 rounded-lg border border-[color:var(--color-warn)]/30 bg-[#f7efda]/50 px-4 py-3 text-sm text-warn">
					{t("lb.aggregateWarning")}
				</div>
			) : null}

			{rows.length ? (
				<LeaderboardTable rows={rows} />
			) : (
				<EmptyState>{t("lb.empty")}</EmptyState>
			)}

			{scatter.length > 0 && (
				<section className="mt-12">
					<h2 className="mb-1 text-xl">{t("lb.scatter.title")}</h2>
					<p className="mb-4 max-w-2xl text-sm text-muted">{t("lb.scatter.lede")}</p>
					<Card>
						<SimVsRealScatter data={scatter} />
					</Card>
				</section>
			)}
		</div>
	);
}

function LeaderboardTable({ rows }: { rows: LeaderboardRow[] }) {
	const { t } = useT();
	return (
		<div className="overflow-x-auto rounded-lg border border-border bg-surface">
			<table className="w-full text-sm">
				<thead>
					<tr className="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
						<th className="px-4 py-3 font-medium">{t("lb.col.model")}</th>
						<th className="px-4 py-3 font-medium">{t("lb.col.benchmark")}</th>
						<th className="px-4 py-3 font-medium text-right">{t("lb.col.rank")}</th>
						<th className="px-4 py-3 font-medium text-right">{t("lb.col.success")}</th>
						<th className="px-4 py-3 font-medium text-right">{t("lb.col.score")}</th>
						<th className="px-4 py-3 font-medium">{t("lb.col.source")}</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((r) => (
						<tr
							key={`${r.benchmarkKey}-${r.modelSlug}-${r.metric}`}
							className="border-b border-border last:border-0"
						>
							<td className="px-4 py-3 font-medium text-ink">
								<Link to={`/models/${r.modelSlug}`} className="hover:text-clay">
									{r.modelName}
								</Link>
							</td>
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
							<td className="tnum px-4 py-3 text-right text-muted">{fmtNum(r.rank)}</td>
							<td className="tnum px-4 py-3 text-right text-ink">
								{fmtPct(r.successRate)}
							</td>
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
	);
}

/** Pair sim & real success rates per model for the scatter plot. */
async function buildScatter(
	db: D1Database,
): Promise<{ model: string; sim: number; real: number }[]> {
	const all = await listLeaderboard(db, {});
	const byModel = new Map<string, { name: string; sim?: number; real?: number }>();
	for (const r of all) {
		if (r.successRate == null) continue;
		const m = byModel.get(r.modelSlug) ?? { name: r.modelName };
		if (r.benchmarkKind === "sim") m.sim = Math.max(m.sim ?? 0, r.successRate);
		else m.real = Math.max(m.real ?? 0, r.successRate);
		byModel.set(r.modelSlug, m);
	}
	return [...byModel.values()]
		.filter((m) => m.sim != null && m.real != null)
		.map((m) => ({ model: m.name, sim: m.sim!, real: m.real! }));
}

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		console.error("loader query failed", err);
		return fallback;
	}
}
