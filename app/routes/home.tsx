import type { Route } from "./+types/home";
import { countAll, listEvents, listLeaderboard, listPapers } from "../../workers/db";
import { Stat, Card, Badge, SourceTag, EmptyState } from "../components/ui";
import { fmtPct, fmtDate, relTime } from "../lib/utils";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "headfirst.tech — the live state of embodied intelligence" },
		{
			name: "description",
			content:
				"A neutral, AI-maintained scoreboard for embodied AI: cross-benchmark robot-policy leaderboards, a live dataset index, and an arXiv paper stream — every fact sourced and dated.",
		},
	];
}

export async function loader({ context }: Route.LoaderArgs) {
	const db = context.cloudflare.env.DB;
	const [counts, events, papers, leaderboard] = await Promise.all([
		safe(() => countAll(db), {
			datasets: 0,
			models: 0,
			papers: 0,
			benchmarks: 0,
			lastUpdated: null,
		}),
		safe(() => listEvents(db, 8), []),
		safe(() => listPapers(db, { limit: 5 }), []),
		safe(() => listLeaderboard(db, { kind: "real" }), []),
	]);
	return { counts, events, papers, sota: leaderboard.slice(0, 5) };
}

export default function Home({ loaderData }: Route.ComponentProps) {
	const { counts, events, papers, sota } = loaderData;
	return (
		<div>
			<section className="mb-10">
				<h1 className="max-w-3xl text-4xl leading-tight text-ink">
					The live state of embodied intelligence.
				</h1>
				<p className="mt-3 max-w-2xl text-lg text-muted">
					A neutral, automatically-updated scoreboard + atlas: cross-benchmark
					robot-policy leaderboards, a live dataset index, and a classified
					paper stream. Every number carries a source and a date.
				</p>
				<p className="mt-2 text-sm text-faint">
					Last updated {relTime(counts.lastUpdated)} ·{" "}
					<a className="text-clay hover:underline" href="/data/datasets.json">
						open data
					</a>
				</p>
			</section>

			<section className="mb-12 grid grid-cols-2 gap-4 sm:grid-cols-4">
				<Stat label="Datasets tracked" value={counts.datasets.toLocaleString()} />
				<Stat label="Models indexed" value={counts.models.toLocaleString()} />
				<Stat label="Papers" value={counts.papers.toLocaleString()} />
				<Stat label="Benchmarks" value={counts.benchmarks.toLocaleString()} />
			</section>

			<div className="grid gap-8 lg:grid-cols-2">
				<section>
					<h2 className="mb-4 text-xl">Real-world SOTA</h2>
					{sota.length ? (
						<Card className="p-0">
							<table className="w-full text-sm">
								<tbody>
									{sota.map((e) => (
										<tr
											key={`${e.benchmarkKey}-${e.modelSlug}`}
											className="border-b border-border last:border-0"
										>
											<td className="px-4 py-3">
												<div className="font-medium text-ink">{e.modelName}</div>
												<div className="text-xs text-faint">{e.benchmarkName}</div>
											</td>
											<td className="tnum px-4 py-3 text-right text-ink">
												{fmtPct(e.successRate)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</Card>
					) : (
						<EmptyState>Leaderboard mirror seeds on first ingest.</EmptyState>
					)}
				</section>

				<section>
					<h2 className="mb-4 text-xl">Latest activity</h2>
					{events.length ? (
						<ul className="space-y-2">
							{events.map((ev, i) => (
								<li key={i} className="flex items-start justify-between gap-3">
									<span className="text-sm text-ink">{ev.title}</span>
									<span className="shrink-0 text-xs text-faint">
										{relTime(ev.occurredAt)}
									</span>
								</li>
							))}
						</ul>
					) : (
						<EmptyState>Activity feed populates from GitHub & news sources.</EmptyState>
					)}
				</section>
			</div>

			<section className="mt-12">
				<h2 className="mb-4 text-xl">Recent papers</h2>
				{papers.length ? (
					<div className="space-y-3">
						{papers.map((p) => (
							<Card key={p.arxivId}>
								<div className="flex items-start justify-between gap-3">
									<div>
										<h3 className="text-base text-ink">{p.title}</h3>
										<p className="mt-1 text-sm text-muted">
											{p.summaryTwoSentence ?? p.abstract.slice(0, 180) + "…"}
										</p>
										<div className="mt-2 flex flex-wrap gap-1.5">
											{p.embodiment ? <Badge>{p.embodiment}</Badge> : null}
											{p.benchmarks.slice(0, 3).map((b) => (
												<Badge key={b} tone="sim">
													{b}
												</Badge>
											))}
										</div>
									</div>
									<span className="shrink-0 text-xs text-faint">
										{fmtDate(p.publishedAt)}
									</span>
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
					<EmptyState>Paper stream populates from arXiv cs.RO.</EmptyState>
				)}
			</section>
		</div>
	);
}

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		console.error("loader query failed", err);
		return fallback;
	}
}
