import { Link } from "react-router";
import { ArrowUpRight } from "lucide-react";
import type { Route } from "./+types/models";
import { listModels } from "../../workers/db";
import { PageHeader, Badge, EmptyState, Card } from "../components/ui";
import { fmtDate, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "具身模型库 | 头号前沿 · headfirst.tech" },
		{
			name: "description",
			content:
				"An index of vision-language-action models and robot policies (π0, OpenVLA, Octo, GR00T, Cosmos, Spirit, Gemini Robotics) with specs, benchmark links and papers.",
		},
	];
}

export async function loader({ context }: Route.LoaderArgs) {
	const models = await safeQuery(() => listModels(context.cloudflare.env.DB), []);
	return { models };
}

function cleanPreviewSpecs(specs: Record<string, unknown>): Array<[string, string]> {
	return Object.entries(specs)
		.map(([k, v]) => [k, String(v ?? "").trim()] as [string, string])
		.filter(([k, v]) => {
			if (!v || k.toLowerCase() === "source") return false;
			if (/^https?:\/\//i.test(v)) return false;
			return v.length <= 36;
		})
		.slice(0, 3);
}

export default function Models({ loaderData }: Route.ComponentProps) {
	const { models } = loaderData;
	const { t } = useT();
	return (
		<div>
			<PageHeader title={t("md.title")} lede={t("md.lede")} />
			{models.length ? (
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{models.map((m) => {
						const specs = cleanPreviewSpecs(m.specs);
						return (
							<Card
								key={m.slug}
								className="group flex flex-col justify-between transition-colors hover:border-border-strong"
							>
								<div>
									<div className="flex items-center justify-between gap-2 text-xs text-faint">
										<span className="truncate font-medium text-muted">{m.org ?? "—"}</span>
										{m.family ? <Badge tone="sim">{m.family}</Badge> : null}
									</div>

									<h2 className="mt-2 text-[17px] font-semibold tracking-tight text-ink">
										<Link
											to={`/models/${m.slug}`}
											className="transition-colors group-hover:text-accent"
										>
											{m.name}
										</Link>
									</h2>

									{specs.length > 0 && (
										<dl className="mt-3 space-y-1 border-t border-border/70 pt-3 text-xs">
											{specs.map(([k, v]) => (
												<div key={k} className="flex items-baseline justify-between gap-3">
													<dt className="truncate text-faint">{k}</dt>
													<dd className="tnum shrink-0 font-medium text-muted">{v}</dd>
												</div>
											))}
										</dl>
									)}
								</div>

								<div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-xs">
									<span className="tnum text-faint">{fmtDate(m.updatedAt)}</span>
									{m.paperArxivId ? (
										<a
											className="inline-flex items-center gap-0.5 font-medium text-accent hover:text-accent-deep hover:underline"
											href={`https://arxiv.org/abs/${m.paperArxivId}`}
											target="_blank"
											rel="noreferrer"
										>
											<span>{t("common.paper")}</span>
											<ArrowUpRight className="h-3 w-3" />
										</a>
									) : (
										<Link
											to={`/models/${m.slug}`}
											className="font-medium text-muted hover:text-accent"
										>
											→
										</Link>
									)}
								</div>
							</Card>
						);
					})}
				</div>
			) : (
				<EmptyState>{t("md.empty")}</EmptyState>
			)}
		</div>
	);
}
