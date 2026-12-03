import { ArrowUpRight, Newspaper, ShieldCheck } from "lucide-react";
import type { Route } from "./+types/digest";
import { listEvents, listNewsItems, listPapers } from "../../workers/db";
import { getLatestDigest, listDigestEditions } from "../../workers/pipeline/digest";
import { NewsCard } from "../components/NewsCard";
import { PageHeader, Card, EmptyState, Badge, EventTitle } from "../components/ui";
import { EntityMark } from "../components/visuals";
import { fmtDate, relTime, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

import { kvCached } from "../../workers/cache";
import { cachedClientLoad, publicRouteHeaders } from "../lib/clientCache";
import { buildSeoMeta } from "../lib/seo";

export const headers = publicRouteHeaders;

export function meta(_: Route.MetaArgs) {
	return buildSeoMeta({
		title: "具身日报：每日经事实核验的具身智能与机器人速递 | 头号前沿",
		description:
			"头号前沿（headfirst.tech）每日具身智能简报：经第二轮事实核验裁判，汇总今日重磅具身资讯、消费级新品与前沿 VLA 论文。",
		path: "/digest",
		ogSubtitle: "每日事实核验具身简报",
	});
}

export async function loader({ context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	return kvCached(env, "page:digest:v1", 120, async () => {
		const [news, events, papers, digest, editions] = await Promise.all([
			safeQuery(() => listNewsItems(env.DB, { mode: "featured", limit: 10 }), []),
			safeQuery(() => listEvents(env.DB, 10), []),
			safeQuery(() => listPapers(env.DB, { limit: 6 }), []),
			safeQuery(() => getLatestDigest(env), null),
			safeQuery(() => listDigestEditions(env), []),
		]);
		return {
			news,
			events,
			papers,
			digest,
			editions: editions.filter((edition) => edition.generatedAt !== digest?.generatedAt),
		};
	});
}

export async function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
	return cachedClientLoad("digest", () => serverLoader(), 90_000);
}

export default function Digest({ loaderData }: Route.ComponentProps) {
	const { news, events, papers, digest, editions } = loaderData;
	const { t, lang } = useT();
	const empty = !news.length && !events.length && !papers.length;
	return (
		<div className="max-w-4xl">
			<PageHeader
				title={t("dg.title")}
				lede={t("dg.lede")}
				icon={<Newspaper className="h-4 w-4" />}
				flag={
					<div className="ml-auto flex items-center gap-3 text-xs font-medium">
						<a href="/feed.xml" className="text-accent hover:text-accent-deep hover:underline">
							{t("dg.newsRss")}
						</a>
						<span className="text-border-strong">·</span>
						<a href="/digest.rss" className="text-muted hover:text-ink hover:underline">
							{t("dg.rss")}
						</a>
					</div>
				}
			/>

			{digest ? (
				<Card className="mb-10 border-l-2 border-l-accent p-6">
					<div className="mb-3 flex items-center gap-2.5">
						<Badge tone="accent">
							<span className="inline-flex items-center gap-1">
								{digest.judged ? <ShieldCheck className="h-3 w-3" aria-hidden="true" /> : null}
								<span>{t(digest.judged ? "dg.badge" : "dg.sources")}</span>
							</span>
						</Badge>
						<span className="tnum text-xs text-faint">
							{t("dg.generated")} {relTime(digest.generatedAt)}
						</span>
					</div>
					<p className="max-w-3xl whitespace-pre-line text-[15px] leading-7 text-ink">
						{lang === "zh" && digest.textZh ? digest.textZh : digest.text}
					</p>
				</Card>
			) : (
				<p className="mb-8 text-sm text-faint">{t("dg.none")}</p>
			)}

			{empty ? (
				<EmptyState icon={<Newspaper className="h-4 w-4" />}>{t("dg.none")}</EmptyState>
			) : (
				<div className="space-y-10">
					{news.length > 0 && (
						<section>
							<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
								{t("dg.topNews")}
							</h2>
							<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
								{news.map((item) => (
									<NewsCard key={item.urlHash} item={item} variant="stream" />
								))}
							</div>
						</section>
					)}

					{papers.length > 0 && (
						<section>
							<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
								{t("dg.notablePapers")}
							</h2>
							<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
								{papers.map((p) => (
									<article
										key={p.arxivId}
										className="group px-5 py-5 transition-colors hover:bg-surface-hover sm:px-6"
									>
										<div className="flex items-center gap-2 text-xs text-faint">
											<EntityMark name="arXiv" sourceKey="arxiv" size="xs" />
											<span className="font-medium text-muted">arXiv</span>
											<span className="tnum">{fmtDate(p.publishedAt)}</span>
										</div>
										<h3 className="mt-1.5 text-[16px] font-semibold leading-snug text-ink">
											<a
												href={`https://arxiv.org/abs/${p.arxivId}`}
												target="_blank"
												rel="noreferrer"
												className="inline-flex items-baseline gap-1 transition-colors group-hover:text-accent"
											>
												<span>{p.title}</span>
												<ArrowUpRight className="inline h-3.5 w-3.5 shrink-0 translate-y-0.5 text-faint opacity-0 transition-opacity group-hover:text-accent group-hover:opacity-100" />
											</a>
										</h3>
										<p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-muted">
											{p.summaryTwoSentence ?? p.abstract}
										</p>
									</article>
								))}
							</div>
						</section>
					)}

					{news.length === 0 && events.length > 0 && (
						<section>
							<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
								{t("dg.momentum")}
							</h2>
							<ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
								{events.map((ev, i) => (
									<li key={i} className="flex items-baseline justify-between gap-3 px-5 py-3.5 text-sm">
										<EventTitle event={ev} />
										<span className="tnum shrink-0 text-xs text-faint">{fmtDate(ev.occurredAt)}</span>
									</li>
								))}
							</ul>
						</section>
					)}
				</div>
			)}

			{editions.length > 0 && (
				<section className="mt-10">
					<h2 className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-faint">
						{t("dg.archive")}
					</h2>
					<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
						{editions.map((edition) => (
							<details key={edition.generatedAt} className="px-5 py-3.5">
								<summary className="tnum cursor-pointer select-none text-sm font-medium text-ink hover:text-accent">
									{edition.day ?? edition.week ?? fmtDate(edition.generatedAt)}
								</summary>
								<p className="mt-2.5 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-muted">
									{lang === "zh" && edition.textZh ? edition.textZh : edition.text}
								</p>
							</details>
						))}
					</div>
				</section>
			)}
		</div>
	);
}
