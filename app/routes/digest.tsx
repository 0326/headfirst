import type { Route } from "./+types/digest";
import { listEvents, listPapers } from "../../workers/db";
import { getLatestDigest } from "../../workers/pipeline/digest";
import { PageHeader, Card, EmptyState, SourceTag, Badge } from "../components/ui";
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
	const env = context.cloudflare.env;
	const [events, papers, digest] = await Promise.all([
		safeQuery(() => listEvents(env.DB, 12), []),
		safeQuery(() => listPapers(env.DB, { limit: 6 }), []),
		safeQuery(() => getLatestDigest(env), null),
	]);
	return { events, papers, digest };
}

export default function Digest({ loaderData }: Route.ComponentProps) {
	const { events, papers, digest } = loaderData;
	const empty = !events.length && !papers.length;
	return (
		<div>
			<PageHeader
				title="Weekly Digest"
				lede="Auto-drafted from the week's ingested data, human-reviewed before publishing. A second LLM pass acts as a judge on every claim."
			/>
			{digest ? (
				<Card className="mb-6 border-l-2 border-l-clay">
					<div className="mb-2 flex items-center gap-2">
						<Badge tone="good">AI-drafted · judge-verified</Badge>
						<span className="text-xs text-faint">
							Generated {relTime(digest.generatedAt)}
						</span>
					</div>
					<p className="text-ink">{digest.text}</p>
				</Card>
			) : (
				<p className="mb-6 text-sm text-faint">
					No published digest yet — the draft is held until the judge pass confirms it.
				</p>
			)}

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
