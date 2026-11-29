import type { Route } from "./+types/digest";
import { listEvents, listPapers } from "../../workers/db";
import { getLatestDigest, listDigestEditions } from "../../workers/pipeline/digest";
import { PageHeader, Card, EmptyState, SourceTag, Badge, EventTitle } from "../components/ui";
import { fmtDate, relTime, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Digest — weekly embodied-AI summary | headfirst.tech" },
		{
			name: "description",
			content:
				"A daily briefing of recent embodied-AI papers and project activity, with an RSS feed and weekly archives.",
		},
	];
}

export async function loader({ context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const [events, papers, digest, editions] = await Promise.all([
		safeQuery(() => listEvents(env.DB, 12), []),
		safeQuery(() => listPapers(env.DB, { limit: 6 }), []),
		safeQuery(() => getLatestDigest(env), null),
		safeQuery(() => listDigestEditions(env), []),
	]);
	return { events, papers, digest, editions: editions.filter((edition) => edition.generatedAt !== digest?.generatedAt) };
}

export default function Digest({ loaderData }: Route.ComponentProps) {
	const { events, papers, digest, editions } = loaderData;
	const { t, lang } = useT();
	const empty = !events.length && !papers.length;
	return (
		<div>
			<PageHeader title={t("dg.title")} lede={t("dg.lede")} />
			<a href="/digest.rss" className="mb-4 inline-block text-sm text-clay hover:underline">{t("dg.rss")}</a>
			{digest ? (
				<Card className="mb-6 border-l-2 border-l-clay">
					<div className="mb-2 flex items-center gap-2">
						<Badge tone="good">{t(digest.judged ? "dg.badge" : "dg.sources")}</Badge>
						<span className="text-xs text-faint">
							{t("dg.generated")} {relTime(digest.generatedAt)}
						</span>
					</div>
					<p className="whitespace-pre-line text-ink">{lang === "zh" && digest.textZh ? digest.textZh : digest.text}</p>
				</Card>
			) : (
				<p className="mb-6 text-sm text-faint">{t("dg.none")}</p>
			)}
			{editions.length > 0 && (
				<section className="mt-8 space-y-2">
					<h2 className="text-xl">{t("dg.archive")}</h2>
					{editions.map((edition) => (
						<details key={edition.generatedAt} className="rounded-lg border border-border bg-surface p-3">
							<summary className="cursor-pointer text-sm text-ink">{edition.week ?? fmtDate(edition.generatedAt)}</summary>
							<p className="mt-2 whitespace-pre-line text-sm text-muted">{edition.text}</p>
						</details>
					))}
				</section>
			)}

			{empty ? (
				<EmptyState>{t("dg.none")}</EmptyState>
			) : (
				<div className="space-y-8">
					{papers.length > 0 && (
						<section>
							<h2 className="mb-3 text-xl">{t("dg.notablePapers")}</h2>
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
							<h2 className="mb-3 text-xl">{t("dg.momentum")}</h2>
							<ul className="space-y-2">
								{events.map((ev, i) => (
									<li key={i} className="flex items-baseline justify-between gap-3 border-b border-border pb-2 text-sm last:border-0">
										<EventTitle event={ev} />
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
