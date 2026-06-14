import type { Route } from "./+types/about";
import { PageHeader } from "../components/ui";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "About & Method | headfirst.tech" },
		{
			name: "description",
			content:
				"headfirst.tech is a neutral, AI-maintained aggregator for embodied intelligence. Methodology, provenance guardrails, open data and how to report issues.",
		},
	];
}

export default function About(_: Route.ComponentProps) {
	return (
		<div className="prose-neutral max-w-2xl">
			<PageHeader
				title="About & Method"
				lede="A neutral, automatically-updated scoreboard and atlas for embodied intelligence."
			/>
			<div className="space-y-6 text-muted">
				<section>
					<h2 className="mb-2 text-xl text-ink">Neutrality</h2>
					<p>
						headfirst.tech is cross-vendor and has no commercial bias. It unifies
						what is otherwise siloed across vendor and lab leaderboards —
						RoboArena, RoboChallenge, the AllenAI VLA harness, LIBERO, SimplerEnv,
						CALVIN, ManiSkill — plus a live dataset, model and paper index.
					</p>
				</section>
				<section>
					<h2 className="mb-2 text-xl text-ink">Provenance & guardrails</h2>
					<p>
						Every extracted number carries a source URL and a verbatim excerpt.
						Numeric values are cross-checked by schema validation; low-confidence
						rows are flagged <em>unverified</em> rather than published as fact. A
						second LLM pass acts as a judge before any summary or digest ships.
						Each data point shows a "last updated" date and a source.
					</p>
				</section>
				<section>
					<h2 className="mb-2 text-xl text-ink">Comparability</h2>
					<p>
						Scores across benchmarks are <strong>not</strong> the same yardstick.
						We show the per-benchmark truth plus a clearly-labeled aggregate, and
						surface known shortcut-solvability and protocol-mismatch issues.
					</p>
				</section>
				<section>
					<h2 className="mb-2 text-xl text-ink">Open data</h2>
					<p>
						Normalized data is published as CC-BY JSON dumps:{" "}
						<a className="text-clay hover:underline" href="/data/datasets.json">
							datasets
						</a>
						,{" "}
						<a className="text-clay hover:underline" href="/data/leaderboard.json">
							leaderboard
						</a>
						,{" "}
						<a className="text-clay hover:underline" href="/data/papers.json">
							papers
						</a>
						,{" "}
						<a className="text-clay hover:underline" href="/data/models.json">
							models
						</a>
						.
					</p>
				</section>
				<section>
					<h2 className="mb-2 text-xl text-ink">Report an issue</h2>
					<p>
						Spotted a wrong row? POST to{" "}
						<code className="rounded bg-surface-soft px-1.5 py-0.5 text-sm">
							/api/report-issue
						</code>{" "}
						with <code>entityType</code>, <code>entityRef</code> and a{" "}
						<code>message</code>. Community corrections are how the data stays honest.
					</p>
				</section>
			</div>
		</div>
	);
}
