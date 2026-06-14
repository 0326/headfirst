import { Link } from "react-router";
import type { Route } from "./+types/models";
import { listModels } from "../../workers/db";
import { PageHeader, Badge, EmptyState, Card } from "../components/ui";
import { fmtDate, safeQuery } from "../lib/utils";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Models — VLA / policy index | headfirst.tech" },
		{
			name: "description",
			content:
				"An index of vision-language-action models and robot policies (π0, OpenVLA, Octo, GR00T, Cosmos, Spirit, Gemini Robotics) with specs, benchmark links and papers.",
		},
	];
}

export async function loader({ context }: Route.LoaderArgs) {
	const models = await safeQuery(() => listModels(context.cloudflare.env.DB), []);
	return { models };
}

export default function Models({ loaderData }: Route.ComponentProps) {
	const { models } = loaderData;
	return (
		<div>
			<PageHeader
				title="Models"
				lede="VLA models and robot policies, indexed with org, family, specs and links to their papers and benchmark results."
			/>
			{models.length ? (
				<div className="grid gap-4 sm:grid-cols-2">
					{models.map((m) => (
						<Card key={m.slug}>
							<div className="flex items-start justify-between gap-3">
								<div>
									<h2 className="text-lg text-ink">
										<Link to={`/models/${m.slug}`} className="hover:text-clay">
											{m.name}
										</Link>
									</h2>
									<div className="mt-1 flex flex-wrap gap-1.5">
										{m.org ? <Badge>{m.org}</Badge> : null}
										{m.family ? <Badge tone="sim">{m.family}</Badge> : null}
									</div>
								</div>
								<span className="text-xs text-faint">{fmtDate(m.updatedAt)}</span>
							</div>
							{Object.keys(m.specs).length > 0 && (
								<dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
									{Object.entries(m.specs).map(([k, v]) => (
										<div key={k} className="flex justify-between gap-2">
											<dt className="text-faint">{k}</dt>
											<dd className="text-muted">{String(v)}</dd>
										</div>
									))}
								</dl>
							)}
							{m.paperArxivId ? (
								<a
									className="mt-3 inline-block text-sm text-clay hover:underline"
									href={`https://arxiv.org/abs/${m.paperArxivId}`}
									target="_blank"
									rel="noreferrer"
								>
									Paper →
								</a>
							) : null}
						</Card>
					))}
				</div>
			) : (
				<EmptyState>Model index seeds from the policy registry.</EmptyState>
			)}
		</div>
	);
}
