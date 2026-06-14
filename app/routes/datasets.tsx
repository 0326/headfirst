import type { Route } from "./+types/datasets";
import { listDatasets } from "../../workers/db";
import { PageHeader, Badge, EmptyState, Card } from "../components/ui";
import { GrowthChart } from "../components/charts";
import { JsonLd } from "../components/JsonLd";
import { fmtNum, fmtDate, safeQuery } from "../lib/utils";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Datasets — live LeRobot / Open-X / DROID index | headfirst.tech" },
		{
			name: "description",
			content:
				"A continuously-updated, visual index of robotics datasets (LeRobot, Open-X, DROID, NVIDIA Physical AI) with robot_type, fps, camera and download stats from the Hugging Face Hub API.",
		},
	];
}

export async function loader({ request, context }: Route.LoaderArgs) {
	const robotType = new URL(request.url).searchParams.get("robot") ?? undefined;
	const db = context.cloudflare.env.DB;
	const datasets = await safeQuery(
		() => listDatasets(db, { robotType, limit: 200 }),
		[],
	);
	const all = robotType
		? await safeQuery(() => listDatasets(db, { limit: 500 }), [])
		: datasets;
	return {
		robotType: robotType ?? null,
		datasets,
		facets: robotTypeFacets(all),
		growth: monthlyGrowth(all),
	};
}

export default function Datasets({ loaderData }: Route.ComponentProps) {
	const { datasets, facets, growth, robotType } = loaderData;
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
	return (
		<div>
			<JsonLd data={jsonLd} />
			<PageHeader
				title="Datasets"
				lede="The robotics dataset landscape, indexed and visualized. Filter by robot type; sorted by downloads. Metadata pulled from the Hugging Face Hub API."
			/>

			{growth.length > 1 && (
				<Card className="mb-8">
					<h2 className="mb-3 text-lg">Dataset additions over time</h2>
					<GrowthChart data={growth} />
				</Card>
			)}

			<div className="mb-6 flex flex-wrap items-center gap-2">
				<a
					href="/datasets"
					className={
						robotType
							? "rounded-full border border-border px-3 py-1 text-xs text-muted hover:text-ink"
							: "rounded-full border border-border bg-clay-bg px-3 py-1 text-xs text-clay-deep"
					}
				>
					All
				</a>
				{facets.map((f) => (
					<a
						key={f.type}
						href={`/datasets?robot=${encodeURIComponent(f.type)}`}
						className={
							robotType === f.type
								? "rounded-full border border-border bg-clay-bg px-3 py-1 text-xs text-clay-deep"
								: "rounded-full border border-border px-3 py-1 text-xs text-muted hover:text-ink"
						}
					>
						{f.type} <span className="text-faint">{f.count}</span>
					</a>
				))}
			</div>

			{datasets.length ? (
				<div className="overflow-x-auto rounded-lg border border-border bg-surface">
					<table className="w-full text-sm">
						<thead>
							<tr className="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
								<th className="px-4 py-3 font-medium">Dataset</th>
								<th className="px-4 py-3 font-medium">Robot</th>
								<th className="px-4 py-3 font-medium text-right">Episodes</th>
								<th className="px-4 py-3 font-medium text-right">FPS</th>
								<th className="px-4 py-3 font-medium text-right">Downloads</th>
								<th className="px-4 py-3 font-medium">License</th>
							</tr>
						</thead>
						<tbody>
							{datasets.map((d) => (
								<tr key={d.hubId} className="border-b border-border last:border-0">
									<td className="px-4 py-3">
										<a
											href={`https://huggingface.co/datasets/${d.hubId}`}
											target="_blank"
											rel="noreferrer"
											className="font-medium text-ink hover:text-clay"
										>
											{d.name}
										</a>
										<div className="text-xs text-faint">{d.hubId}</div>
									</td>
									<td className="px-4 py-3">
										{d.robotType ? <Badge>{d.robotType}</Badge> : <span className="text-faint">—</span>}
									</td>
									<td className="tnum px-4 py-3 text-right text-muted">{fmtNum(d.episodes)}</td>
									<td className="tnum px-4 py-3 text-right text-muted">{fmtNum(d.fps)}</td>
									<td className="tnum px-4 py-3 text-right text-ink">{fmtNum(d.downloads)}</td>
									<td className="px-4 py-3 text-xs text-muted">{d.license ?? "—"}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : (
				<EmptyState>Dataset index populates from the Hugging Face Hub API.</EmptyState>
			)}

			<p className="mt-4 text-xs text-faint">
				Showing {fmtNum(datasets.length)} datasets · updated {fmtDate(datasets[0]?.updatedAt)}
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
