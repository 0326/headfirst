import type { Route } from "./+types/digest";
import { listEvents, listPapers } from "../../workers/db";
import { PageHeader, Card, EmptyState, SourceTag } from "../components/ui";
import { fmtDate, relTime, safeQuery } from "../lib/utils";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Digest — weekly embodied-AI summary | headfirst.tech" },
		{
			name: "description",
			content:
				"A weekly, AI-drafted (human-reviewed) digest of embodied-AI: new models, dataset growth, benchmark SOTA shifts and notable papers.",
		},
	];
}

export async function loader({ context }: Route.LoaderArgs) {
	const db = context.cloudflare.env.DB;
	const [events, papers] = await Promise.all([
		safeQuery(() => listEvents(db, 12), []),
		safeQuery(() => listPapers(db, { limit: 6 }), []),
	]);
	return { events, papers, generatedAt: new Date().toISOString() };
}

export default function Digest({ loaderData }: Route.ComponentProps) {
	const { events, papers, generatedAt } = loaderData;
	const empty = !events.length && !papers.length;
	return (
		<div>
			<PageHeader
				title="Weekly Digest"
				lede="Auto-drafted from the week's ingested data, human-reviewed before publishing. A second LLM pass acts as a judge on every claim."
			/>
			<p className="mb-6 text-sm text-faint">Generated {relTime(generatedAt)}</p>

			{empty ? (
				<EmptyState>The first digest publishes once the pipeline has a week of data.</EmptyState>
			) : (
				<div className="space-y-8">
					{papers.length > 0 && (
						<section>
							<h2 className="mb-3 text-xl">Notable papers</h2>
							<div className="space-y-3">
								{papers.map((p) => (
									<Card key={p.arxivId}>
										<h3 className="text-base text-ink">{p.title}</h3>
										<p className="mt-1 text-sm text-muted">
											{p.summaryTwoSentence ?? p.abstract.slice(0, 160) + "…"}
										</p>
										<div className="mt-2">
											<SourceTag
												source="arXiv"
												url={`https://arxiv.org/abs/${p.arxivId}`}
												at={p.publishedAt}
											/>
										</div>
									</Card>
								))}
							</div>
						</section>
					)}

					{events.length > 0 && (
						<section>
							<h2 className="mb-3 text-xl">Momentum & releases</h2>
							<ul className="space-y-2">
								{events.map((ev, i) => (
									<li key={i} className="flex items-baseline justify-between gap-3 border-b border-border pb-2 text-sm last:border-0">
										<span className="text-ink">{ev.title}</span>
										<span className="shrink-0 text-xs text-faint">{fmtDate(ev.occurredAt)}</span>
									</li>
								))}
							</ul>
						</section>
					)}
				</div>
			)}
		</div>
	);
}
