import type { Route } from "./+types/papers";
import { listPapers } from "../../workers/db";
import { PageHeader, Badge, SourceTag, EmptyState, Card } from "../components/ui";
import { JsonLd } from "../components/JsonLd";
import { fmtDate, safeQuery } from "../lib/utils";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Papers — classified VLA / embodied-AI arXiv stream | headfirst.tech" },
		{
			name: "description",
			content:
				"An auto-scraped arXiv cs.RO stream of VLA and embodied-AI papers, each with a two-sentence AI summary and classified by benchmark, embodiment and task.",
		},
	];
}

export async function loader({ context }: Route.LoaderArgs) {
	const papers = await safeQuery(
		() => listPapers(context.cloudflare.env.DB, { limit: 100 }),
		[],
	);
	return { papers };
}

export default function Papers({ loaderData }: Route.ComponentProps) {
	const { papers } = loaderData;
	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "ItemList",
		name: "Embodied-AI papers",
		itemListElement: papers.slice(0, 50).map((p, i) => ({
			"@type": "ListItem",
			position: i + 1,
			item: {
				"@type": "ScholarlyArticle",
				name: p.title,
				url: `https://arxiv.org/abs/${p.arxivId}`,
				datePublished: p.publishedAt,
				abstract: p.summaryTwoSentence ?? undefined,
			},
		})),
	};
	return (
		<div>
			<JsonLd data={jsonLd} />
			<PageHeader
				title="Papers"
				lede="The VLA & embodied-AI literature, auto-classified. Each paper gets a two-sentence summary and is tagged by benchmark, embodiment and task — filter to find the ones that touch a given benchmark."
			/>
			{papers.length ? (
				<div className="space-y-3">
					{papers.map((p) => (
						<Card key={p.arxivId}>
							<div className="flex items-start justify-between gap-4">
								<div className="min-w-0">
									<h2 className="text-base text-ink">{p.title}</h2>
									<p className="mt-1 text-sm text-muted">
										{p.summaryTwoSentence ?? p.abstract.slice(0, 240) + "…"}
									</p>
									<div className="mt-2 flex flex-wrap gap-1.5">
										{p.embodiment ? <Badge tone="real">{p.embodiment}</Badge> : null}
										{p.benchmarks.map((b) => (
											<Badge key={b} tone="sim">
												{b}
											</Badge>
										))}
										{p.tasks.slice(0, 4).map((t) => (
											<Badge key={t}>{t}</Badge>
										))}
										{!p.classifiedAt ? <Badge tone="warn">unclassified</Badge> : null}
									</div>
								</div>
								<span className="shrink-0 text-xs text-faint">{fmtDate(p.publishedAt)}</span>
							</div>
							<div className="mt-3">
								<SourceTag
									source="arXiv"
									url={`https://arxiv.org/abs/${p.arxivId}`}
									at={p.publishedAt}
								/>
							</div>
						</Card>
					))}
				</div>
			) : (
				<EmptyState>Paper stream populates from arXiv cs.RO daily.</EmptyState>
			)}
		</div>
	);
}
