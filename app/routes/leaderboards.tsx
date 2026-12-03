import { Link, NavLink, useNavigation } from "react-router";
import { Bot, Boxes, Layers, Trophy } from "lucide-react";
import type { Route } from "./+types/leaderboards";
import { listLeaderboard, type LeaderboardRow } from "../../workers/db";
import { PageHeader, Badge, SourceTag, EmptyState, Card } from "../components/ui";
import { TableSkeleton } from "../components/Skeletons";
import { EntityMark, ScoreBar } from "../components/visuals";
import { SimVsRealScatter } from "../components/charts";
import { ReportIssue } from "../components/ReportIssue";
import { kvCached } from "../../workers/cache";
import { cachedClientLoad, publicRouteHeaders } from "../lib/clientCache";
import { fmtPct, fmtNum } from "../lib/utils";
import { useT, type I18nKey } from "../lib/i18n";

import { buildSeoMeta } from "../lib/seo";

export const headers = publicRouteHeaders;

export function meta(_: Route.MetaArgs) {
	return buildSeoMeta({
		title: "具身模型榜单：真机（RoboArena/RoboChallenge）与仿真对比 | 头号前沿",
		description:
			"头号前沿跨厂商具身机器人策略榜单，分离对比真实世界基准（RoboArena、RoboChallenge）与仿真基准（LIBERO、SimplerEnv、CALVIN），拒绝虚假单一总榜。",
		path: "/leaderboards",
		ogSubtitle: "真机 vs 仿真跨基准榜单",
	});
}

const VIEWS = [
	{ key: "real", label: "lb.view.real", Icon: Bot },
	{ key: "sim", label: "lb.view.sim", Icon: Boxes },
	{ key: "aggregate", label: "lb.view.aggregate", Icon: Layers },
] as const satisfies ReadonlyArray<{ key: string; label: I18nKey; Icon: typeof Bot }>;

export async function loader({ request, context }: Route.LoaderArgs) {
	const url = new URL(request.url);
	const benchmark = url.searchParams.get("benchmark") ?? "";
	const view = (url.searchParams.get("view") ?? "real") as
		| "real"
		| "sim"
		| "aggregate";
	const env = context.cloudflare.env;
	const { rows, scatter } = await kvCached(env, `page:lb:v1:${view}`, 120, async () => {
		const [r, s] = await Promise.all([
			safe(
				() =>
					listLeaderboard(
						env.DB,
						view === "aggregate" ? {} : { kind: view === "real" ? "real" : "sim" },
					),
				[],
			),
			safe(() => buildScatter(env.DB), []),
		]);
		return { rows: r, scatter: s };
	});
	const options = [...new Map(rows.map((row) => [row.benchmarkKey, row.benchmarkName]))];
	return { view, rows: benchmark ? rows.filter((row) => row.benchmarkKey === benchmark) : rows, scatter, options, benchmark };
}

export async function clientLoader({ request, serverLoader }: Route.ClientLoaderArgs) {
	const url = new URL(request.url);
	return cachedClientLoad(`leaderboards:${url.search}`, () => serverLoader(), 90_000);
}

export default function Leaderboards({ loaderData }: Route.ComponentProps) {
	const { view, rows, scatter, options, benchmark } = loaderData;
	const { t } = useT();
	const navigation = useNavigation();
	const isSwitchingView =
		navigation.state === "loading" && navigation.location?.pathname === "/leaderboards";
	const activeView = isSwitchingView
		? ((new URLSearchParams(navigation.location?.search ?? "").get("view") ?? "real") as
				| "real"
				| "sim"
				| "aggregate")
		: view;

	return (
		<div>
			<PageHeader
				title={t("lb.title")}
				lede={t("lb.lede")}
				icon={<Trophy className="h-4 w-4" />}
				flag={<Badge tone="warn">{t("lb.honesty")}</Badge>}
			/>

			<div className="mb-6 flex flex-wrap items-center gap-3">
				<div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs">
					{VIEWS.map((v) => {
						const Icon = v.Icon;
						return (
							<NavLink
								key={v.key}
								to={`/leaderboards?view=${v.key}`}
								prefetch="intent"
								preventScrollReset
								className={
									v.key === activeView
										? "inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 font-semibold text-canvas transition-colors"
										: "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium text-muted transition-colors hover:text-ink"
								}
							>
								<Icon className="h-3.5 w-3.5 opacity-85" aria-hidden="true" />
								<span>{t(v.label)}</span>
							</NavLink>
						);
					})}
				</div>
				{options.length > 0 && (
					<form method="get" className="flex flex-wrap items-center gap-2 text-xs sm:ml-auto">
						<input type="hidden" name="view" value={activeView} />
						<label className="flex items-center gap-2 text-muted">
							<span>{t("lb.col.benchmark")}</span>
							<select
								className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
								name="benchmark"
								defaultValue={benchmark}
							>
								<option value="">{t("common.all")}</option>
								{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
							</select>
						</label>
						<button className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90">
							{t("common.filter")}
						</button>
					</form>
				)}
			</div>

			{activeView === "aggregate" ? (
				<div className="mb-6 rounded-xl border border-warn/30 bg-warn-bg px-4 py-3 text-xs leading-relaxed text-warn">
					{t("lb.aggregateWarning")}
				</div>
			) : null}

			{isSwitchingView ? (
				<TableSkeleton rows={7} />
			) : rows.length ? (
				<LeaderboardTable rows={rows} />
			) : (
				<EmptyState icon={<Trophy className="h-4 w-4" />}>{t("lb.empty")}</EmptyState>
			)}

			{scatter.length > 0 && (
				<section className="mt-10">
					<h2 className="mb-1 text-lg font-semibold tracking-tight text-ink">{t("lb.scatter.title")}</h2>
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
		<div className="overflow-x-auto rounded-xl border border-border bg-surface">
			<table className="w-full text-sm">
				<thead>
					<tr className="border-b border-border text-left text-[11px] font-medium uppercase tracking-wider text-faint">
						<th className="px-4 py-3 font-medium">{t("lb.col.model")}</th>
						<th className="px-4 py-3 font-medium">{t("lb.col.benchmark")}</th>
						<th className="px-4 py-3 font-medium text-right">{t("lb.col.rank")}</th>
						<th className="px-4 py-3 font-medium text-right">{t("lb.col.success")}</th>
						<th className="px-4 py-3 font-medium text-right">{t("lb.col.score")}</th>
						<th className="px-4 py-3 font-medium">{t("lb.col.source")}</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-border">
					{rows.map((r) => (
						<tr
							key={`${r.benchmarkKey}-${r.modelSlug}-${r.metric}`}
							className="transition-colors hover:bg-surface-hover"
						>
							<td className="px-4 py-3.5 font-medium text-ink">
								<Link
									to={`/models/${r.modelSlug}`}
									className="inline-flex items-center gap-2.5 transition-colors hover:text-accent"
								>
									<EntityMark name={r.modelName} sourceKey={r.modelSlug} size="sm" />
									<span>{r.modelName}</span>
								</Link>
							</td>
							<td className="px-4 py-3.5">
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
							<td className="tnum px-4 py-3.5 text-right text-muted">
								{r.rank === 1 ? (
									<span className="inline-flex rounded bg-accent-bg px-1.5 py-0.5 text-xs font-bold text-accent-deep">
										#1
									</span>
								) : r.rank != null ? (
									`#${fmtNum(r.rank)}`
								) : (
									"—"
								)}
							</td>
							<td className="tnum px-4 py-3.5 text-right font-medium text-ink">
								<div className="inline-flex items-center justify-end gap-2">
									<ScoreBar
										value={r.successRate}
										tone={r.benchmarkKind === "real" ? "real" : "sim"}
										className="hidden w-12 sm:inline-block"
									/>
									<span>{fmtPct(r.successRate)}</span>
								</div>
							</td>
							<td className="tnum px-4 py-3.5 text-right text-muted">
								{fmtNum(r.score)}{r.score != null && r.metric === "elo" ? " Elo" : r.metric === "avg_len" ? " / 5" : ""}
							</td>
							<td className="px-4 py-3.5">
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
