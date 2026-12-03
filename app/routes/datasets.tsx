import { Link, useNavigation } from "react-router";
import { Database } from "lucide-react";
import type { Route } from "./+types/datasets";
import { listDatasets } from "../../workers/db";
import { PageHeader, Badge, EmptyState, Card } from "../components/ui";
import { TableSkeleton } from "../components/Skeletons";
import { EntityMark } from "../components/visuals";
import { GrowthChart } from "../components/charts";
import { JsonLd } from "../components/JsonLd";
import { kvCached } from "../../workers/cache";
import { cachedClientLoad, publicRouteHeaders } from "../lib/clientCache";
import { fmtNum, fmtDate, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

export const headers = publicRouteHeaders;

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "具身数据集 | 头号前沿 · headfirst.tech" },
		{
			name: "description",
			content:
				"A continuously-updated, visual index of robotics datasets (LeRobot, Open-X, DROID, NVIDIA Physical AI) with robot_type, fps, camera and download stats from the Hugging Face Hub API.",
		},
	];
}

export async function loader({ request, context }: Route.LoaderArgs) {
	const params = new URL(request.url).searchParams;
	const robotType = params.get("robot") ?? undefined;
	const minimumFps = Math.max(0, Number(params.get("fps")) || 0);
	const minimumCameras = Math.max(0, Number(params.get("cameras")) || 0);
	const env = context.cloudflare.env;
	const { datasets, facets, growth } = await kvCached(
		env,
		`page:ds:v1:${robotType ?? "all"}`,
		120,
		async () => {
			const ds = await safeQuery(() => listDatasets(env.DB, { robotType, limit: 200 }), []);
			const all = robotType
				? await safeQuery(() => listDatasets(env.DB, { limit: 500 }), [])
				: ds;
			return {
				datasets: ds,
				facets: robotTypeFacets(all),
				growth: monthlyGrowth(all),
			};
		},
	);
	return {
		robotType: robotType ?? null,
		datasets: datasets.filter((d) => (!minimumFps || (d.fps ?? 0) >= minimumFps) &&
			(!minimumCameras || (d.cameras ?? 0) >= minimumCameras)),
		facets,
		growth,
		minimumFps, minimumCameras,
	};
}

export async function clientLoader({ request, serverLoader }: Route.ClientLoaderArgs) {
	const url = new URL(request.url);
	return cachedClientLoad(`datasets:${url.search}`, () => serverLoader(), 90_000);
}

export default function Datasets({ loaderData }: Route.ComponentProps) {
	const { datasets, facets, growth, robotType, minimumFps, minimumCameras } = loaderData;
	const navigation = useNavigation();
	const isFiltering =
		navigation.state === "loading" && navigation.location?.pathname === "/datasets";
	const activeRobotType = isFiltering
		? new URLSearchParams(navigation.location?.search ?? "").get("robot")
		: robotType;

	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "ItemList",
		name: "Robotics datasets index",
		itemListElement: datasets.slice(0, 50).map((d, i) => ({
			"@type": "ListItem",
			position: i + 1,
			item: {
				"@type": "Dataset",
				name: d.name,
				url: `https://huggingface.co/datasets/${d.hubId}`,
				license: d.license ?? undefined,
				dateModified: d.updatedAt,
			},
		})),
	};
	const { t } = useT();
	return (
		<div>
			<JsonLd data={jsonLd} />
			<PageHeader
				title={t("ds.title")}
				lede={t("ds.lede")}
				icon={<Database className="h-4 w-4" />}
			/>

			{growth.length > 1 && (
				<Card className="mb-8">
					<h2 className="mb-3 text-lg">{t("ds.growth")}</h2>
					<GrowthChart data={growth} />
				</Card>
			)}

			<div className="mb-5 flex flex-wrap items-center gap-1.5">
				<Link
					to="/datasets"
					prefetch="intent"
					preventScrollReset
					className={
						activeRobotType
							? "rounded-md px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-soft hover:text-ink"
							: "rounded-md bg-ink px-2.5 py-1.5 text-xs font-semibold text-canvas"
					}
				>
					{t("common.all")}
				</Link>
				{facets.map((f) => (
					<Link
						key={f.type}
						to={`/datasets?robot=${encodeURIComponent(f.type)}`}
						prefetch="intent"
						preventScrollReset
						className={
							activeRobotType === f.type
								? "rounded-md bg-accent-bg px-2.5 py-1.5 text-xs font-semibold text-accent-deep"
								: "rounded-md px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-soft hover:text-ink"
						}
					>
						{f.type} <span className="tnum text-faint">{f.count}</span>
					</Link>
				))}
			</div>

			<form method="get" className="mb-6 flex flex-wrap items-center gap-3 text-xs">
				{activeRobotType && <input type="hidden" name="robot" value={activeRobotType} />}
				<label className="flex items-center gap-2 text-muted">
					<span>{t("ds.minFps")}</span>
					<input
						className="w-20 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
						type="number"
						min="0"
						name="fps"
						defaultValue={minimumFps || undefined}
					/>
				</label>
				<label className="flex items-center gap-2 text-muted">
					<span>{t("ds.minCameras")}</span>
					<input
						className="w-20 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
						type="number"
						min="0"
						name="cameras"
						defaultValue={minimumCameras || undefined}
					/>
				</label>
				<button className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90">
					{t("common.filter")}
				</button>
			</form>

			{isFiltering ? (
				<TableSkeleton rows={8} />
			) : datasets.length ? (
				<div className="overflow-x-auto rounded-xl border border-border bg-surface">
					<table className="w-full text-sm">
						<thead>
							<tr className="border-b border-border text-left text-[11px] font-medium uppercase tracking-wider text-faint">
								<th className="px-4 py-3 font-medium">{t("ds.col.dataset")}</th>
								<th className="px-4 py-3 font-medium">{t("ds.col.robot")}</th>
								<th className="px-4 py-3 font-medium text-right">{t("ds.col.episodes")}</th>
								<th className="px-4 py-3 font-medium text-right">{t("ds.col.fps")}</th>
								<th className="px-4 py-3 font-medium text-right">{t("ds.col.cameras")}</th>
								<th className="px-4 py-3 font-medium text-right">{t("ds.col.downloads")}</th>
								<th className="px-4 py-3 font-medium">{t("ds.col.license")}</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-border">
							{datasets.map((d) => {
								const owner = d.hubId.split("/")[0] || d.name;
								return (
									<tr key={d.hubId} className="transition-colors hover:bg-surface-hover">
										<td className="px-4 py-3.5">
											<div className="flex items-start gap-2.5">
												<EntityMark
													name={owner}
													sourceKey={d.hubId}
													size="sm"
													className="mt-0.5"
												/>
												<div className="min-w-0">
													<a
														href={`https://huggingface.co/datasets/${d.hubId}`}
														target="_blank"
														rel="noreferrer"
														className="font-medium text-ink transition-colors hover:text-accent"
													>
														{d.name}
													</a>
													<div className="text-xs text-faint">{d.hubId}</div>
													{d.metadata && (
														<a className="text-xs text-accent hover:underline" href={d.metadata.url}>
															{t("ds.metadata")}
														</a>
													)}
												</div>
											</div>
										</td>
										<td className="px-4 py-3.5">
											{d.robotType ? <Badge>{d.robotType}</Badge> : <span className="text-faint">—</span>}
										</td>
										<td className="tnum px-4 py-3.5 text-right text-muted">{fmtNum(d.episodes)}</td>
										<td className="tnum px-4 py-3.5 text-right text-muted">{fmtNum(d.fps)}</td>
										<td className="tnum px-4 py-3.5 text-right text-muted">{fmtNum(d.cameras)}</td>
										<td className="tnum px-4 py-3.5 text-right font-medium text-ink">{fmtNum(d.downloads)}</td>
										<td className="px-4 py-3.5 text-xs text-muted">{d.license ?? "—"}</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			) : (
				<EmptyState icon={<Database className="h-4 w-4" />}>{t("ds.empty")}</EmptyState>
			)}

			<p className="mt-4 text-xs text-faint">
				{t("ds.showing", {
					n: fmtNum(datasets.length),
					d: fmtDate(datasets[0]?.updatedAt),
				})}
			</p>
		</div>
	);
}

function robotTypeFacets(
	datasets: { robotType: string | null }[],
): { type: string; count: number }[] {
	const counts = new Map<string, number>();
	for (const d of datasets) {
		if (!d.robotType) continue;
		counts.set(d.robotType, (counts.get(d.robotType) ?? 0) + 1);
	}
	return [...counts.entries()]
		.map(([type, count]) => ({ type, count }))
		.sort((a, b) => b.count - a.count)
		.slice(0, 12);
}

function monthlyGrowth(
	datasets: { updatedAt: string }[],
): { label: string; value: number }[] {
	const counts = new Map<string, number>();
	for (const d of datasets) {
		const month = (d.updatedAt ?? "").slice(0, 7);
		if (month) counts.set(month, (counts.get(month) ?? 0) + 1);
	}
	return [...counts.entries()]
		.sort((a, b) => a[0].localeCompare(b[0]))
		.map(([label, value]) => ({ label, value }));
}
