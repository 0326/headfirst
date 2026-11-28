import type { Route } from "./+types/papers";
import { listPapers } from "../../workers/db";
import { PageHeader, Badge, SourceTag, EmptyState, Card } from "../components/ui";
import { JsonLd } from "../components/JsonLd";
import { fmtDate, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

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

export async function loader({ request, context }: Route.LoaderArgs) {
	const params = new URL(request.url).searchParams;
	const benchmark = params.get("benchmark") ?? "";
	const embodiment = params.get("embodiment") ?? "";
	const papers = await safeQuery(
		() => listPapers(context.cloudflare.env.DB, { limit: 100 }),
		[],
	);
	const benchmarks = [...new Set(papers.flatMap((paper) => paper.benchmarks))].sort();
	const embodiments = [...new Set(papers.flatMap((paper) => paper.embodiment ? [paper.embodiment] : []))].sort();
	return {
		papers: papers.filter((paper) => (!benchmark || paper.benchmarks.includes(benchmark)) &&
			(!embodiment || paper.embodiment === embodiment)),
		benchmark, embodiment, benchmarks, embodiments,
	};
}

export default function Papers({ loaderData }: Route.ComponentProps) {
	const { papers, benchmark, embodiment, benchmarks, embodiments } = loaderData;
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
	const { t } = useT();
	return (
		<div>
			<JsonLd data={jsonLd} />
			<PageHeader title={t("pp.title")} lede={t("pp.lede")} />
			{(benchmarks.length > 0 || embodiments.length > 0) && (
				<form method="get" className="mb-6 flex flex-wrap items-end gap-3">
					<label className="text-sm text-muted">{t("lb.col.benchmark")}
						<select className="ml-2 rounded border border-border bg-surface px-2 py-1" name="benchmark" defaultValue={benchmark}>
							<option value="">{t("common.all")}</option>
							{benchmarks.map((key) => <option key={key}>{key}</option>)}
						</select>
					</label>
					<label className="text-sm text-muted">{t("pp.embodiment")}
						<select className="ml-2 rounded border border-border bg-surface px-2 py-1" name="embodiment" defaultValue={embodiment}>
							<option value="">{t("common.all")}</option>
							{embodiments.map((key) => <option key={key}>{key}</option>)}
						</select>
					</label>
					<button className="rounded border border-border bg-surface px-3 py-1 text-sm hover:text-clay">{t("common.filter")}</button>
				</form>
			)}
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
										{!p.classifiedAt ? <Badge tone="warn">{t("pp.unclassified")}</Badge> : null}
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
				<EmptyState>{t("pp.empty")}</EmptyState>
			)}
		</div>
	);
}
