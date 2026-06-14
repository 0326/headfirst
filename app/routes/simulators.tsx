import type { Route } from "./+types/simulators";
import { SIMULATORS } from "../lib/content";
import { PageHeader, Badge, Card } from "../components/ui";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Simulators — Isaac Sim, Genesis, MuJoCo, Genie Sim, SAPIEN | headfirst.tech" },
		{
			name: "description",
			content:
				"A neutral comparison of robot-learning simulators: features, license, and speed claims (with caveats) for Isaac Sim, Genesis, MuJoCo, Genie Sim and SAPIEN.",
		},
	];
}

export default function Simulators(_: Route.ComponentProps) {
	return (
		<div>
			<PageHeader
				title="Simulators"
				lede="A neutral gallery of robot-learning simulators. Speed claims are reported as claims — verify against your own setup."
			/>
			<div className="grid gap-4 sm:grid-cols-2">
				{SIMULATORS.map((s) => (
					<Card key={s.name}>
						<div className="flex items-start justify-between gap-3">
							<div>
								<h2 className="text-lg text-ink">{s.name}</h2>
								<p className="text-xs text-faint">{s.org}</p>
							</div>
							<Badge>{s.license}</Badge>
						</div>
						<p className="mt-2 text-sm text-muted">{s.speedNote}</p>
						<div className="mt-3 flex flex-wrap gap-1.5">
							{s.tags.map((t) => (
								<Badge key={t} tone="sim">
									{t}
								</Badge>
							))}
						</div>
						<a
							className="mt-3 inline-block text-sm text-clay hover:underline"
							href={s.url}
							target="_blank"
							rel="noreferrer"
						>
							Project →
						</a>
					</Card>
				))}
			</div>
		</div>
	);
}
