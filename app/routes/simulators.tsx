import { ArrowUpRight, Boxes } from "lucide-react";
import type { Route } from "./+types/simulators";
import { SIMULATORS } from "../lib/content";
import { PageHeader, Badge, Card } from "../components/ui";
import { EntityMark } from "../components/visuals";
import { useT } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "具身仿真器 | 头号前沿 · headfirst.tech" },
		{
			name: "description",
			content:
				"A neutral comparison of robot-learning simulators: features, license, and speed claims (with caveats) for Isaac Sim, Genesis, MuJoCo, Genie Sim and SAPIEN.",
		},
	];
}

export default function Simulators(_: Route.ComponentProps) {
	const { t } = useT();
	return (
		<div>
			<PageHeader
				title={t("sim.title")}
				lede={t("sim.lede")}
				icon={<Boxes className="h-4 w-4" />}
			/>
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{SIMULATORS.map((s) => (
					<Card
						key={s.name}
						className="group flex flex-col justify-between transition-colors hover:border-border-strong"
					>
						<div>
							<div className="flex items-start justify-between gap-3">
								<div className="flex min-w-0 items-center gap-3">
									<EntityMark name={s.org} sourceKey={s.name} url={s.url} size="md" />
									<div className="min-w-0">
										<h2 className="truncate text-[17px] font-semibold tracking-tight text-ink">
											{s.name}
										</h2>
										<div className="truncate text-xs font-medium text-muted">{s.org}</div>
									</div>
								</div>
								<Badge>{s.license}</Badge>
							</div>
							<p className="mt-3 line-clamp-3 text-[13.5px] leading-relaxed text-muted">
								{s.speedNote}
							</p>
						</div>

						<div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
							<div className="flex flex-wrap gap-1.5">
								{s.tags.slice(0, 3).map((tag) => (
									<Badge key={tag} tone="sim">
										{tag}
									</Badge>
								))}
							</div>
							<a
								className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-accent hover:text-accent-deep hover:underline"
								href={s.url}
								target="_blank"
								rel="noreferrer"
							>
								<span>{t("common.project")}</span>
								<ArrowUpRight className="h-3 w-3" />
							</a>
						</div>
					</Card>
				))}
			</div>
		</div>
	);
}
