import { ArrowUpRight, BookOpen } from "lucide-react";
import type { Route } from "./+types/papers";
import { listPapers } from "../../workers/db";
import { PageHeader, Badge, EmptyState } from "../components/ui";
import { EntityMark } from "../components/visuals";
import { JsonLd } from "../components/JsonLd";
import { kvCached } from "../../workers/cache";
import { cachedClientLoad, publicRouteHeaders } from "../lib/clientCache";
import { fmtDate, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

export const headers = publicRouteHeaders;

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "前沿论文 | 头号前沿 · headfirst.tech" },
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
	const env = context.cloudflare.env;
	const papers = await kvCached(env, "page:papers:v1", 120, () =>
		safeQuery(() => listPapers(env.DB, { limit: 100 }), []),
	);
	const benchmarks = [...new Set(papers.flatMap((paper) => paper.benchmarks))].sort();
	const embodiments = [...new Set(papers.flatMap((paper) => paper.embodiment ? [paper.embodiment] : []))].sort();
	return {
		papers: papers.filter((paper) => (!benchmark || paper.benchmarks.includes(benchmark)) &&
			(!embodiment || paper.embodiment === embodiment)),
		benchmark, embodiment, benchmarks, embodiments,
	};
}

export async function clientLoader({ request, serverLoader }: Route.ClientLoaderArgs) {
	const url = new URL(request.url);
	return cachedClientLoad(`papers:${url.search}`, () => serverLoader(), 90_000);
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
		<div className="max-w-4xl">
			<JsonLd data={jsonLd} />
			<PageHeader
				title={t("pp.title")}
				lede={t("pp.lede")}
				icon={<BookOpen className="h-4 w-4" />}
			/>
			{(benchmarks.length > 0 || embodiments.length > 0) && (
				<form method="get" className="mb-6 flex flex-wrap items-center gap-2.5 text-xs">
					<label className="flex items-center gap-2 text-muted">
						<span>{t("lb.col.benchmark")}</span>
						<select
							className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
							name="benchmark"
							defaultValue={benchmark}
						>
							<option value="">{t("common.all")}</option>
							{benchmarks.map((key) => <option key={key}>{key}</option>)}
						</select>
					</label>
					<label className="flex items-center gap-2 text-muted">
						<span>{t("pp.embodiment")}</span>
						<select
							className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
							name="embodiment"
							defaultValue={embodiment}
						>
							<option value="">{t("common.all")}</option>
							{embodiments.map((key) => <option key={key}>{key}</option>)}
						</select>
					</label>
					<button className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90">
						{t("common.filter")}
					</button>
				</form>
			)}
			{papers.length ? (
				<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
					{papers.map((p) => (
						<article
							key={p.arxivId}
							className="group px-5 py-5 transition-colors hover:bg-surface-hover sm:px-6"
						>
							{/* Quiet meta row */}
							<div className="flex flex-wrap items-center gap-2 text-xs text-faint">
								<EntityMark name="arXiv" sourceKey="arxiv" size="xs" />
								<span className="font-medium text-muted">arXiv:{p.arxivId}</span>
								<span className="tnum">{fmtDate(p.publishedAt)}</span>
								{p.embodiment ? <Badge tone="real">{p.embodiment}</Badge> : null}
								{p.benchmarks.slice(0, 2).map((b) => (
									<Badge key={b} tone="sim">
										{b}
									</Badge>
								))}
								{!p.classifiedAt ? <Badge tone="warn">{t("pp.unclassified")}</Badge> : null}
							</div>

							{/* Clear headline */}
							<h2 className="mt-2 text-[17px] font-semibold leading-snug tracking-tight text-ink">
								<a
									href={`https://arxiv.org/abs/${p.arxivId}`}
									target="_blank"
									rel="noreferrer"
									className="inline-flex items-baseline gap-1 transition-colors group-hover:text-accent"
								>
									<span>{p.title}</span>
									<ArrowUpRight className="inline h-3.5 w-3.5 shrink-0 translate-y-0.5 text-faint opacity-0 transition-opacity group-hover:text-accent group-hover:opacity-100" />
								</a>
							</h2>

							{/* Calm 2-line summary */}
							<p className="mt-2 line-clamp-2 text-[14px] leading-relaxed text-muted">
								{p.summaryTwoSentence ?? p.abstract}
							</p>
						</article>
					))}
				</div>
			) : (
				<EmptyState icon={<BookOpen className="h-4 w-4" />}>{t("pp.empty")}</EmptyState>
			)}
		</div>
	);
}
