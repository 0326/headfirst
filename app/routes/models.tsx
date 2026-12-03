import { Link } from "react-router";
import { ArrowUpRight, Brain } from "lucide-react";
import type { Route } from "./+types/models";
import { listModels } from "../../workers/db";
import { PageHeader, Badge, EmptyState, Card } from "../components/ui";
import { EntityMark } from "../components/visuals";
import { kvCached } from "../../workers/cache";
import { cachedClientLoad, publicRouteHeaders } from "../lib/clientCache";
import { fmtDate, safeQuery } from "../lib/utils";
import { useT } from "../lib/i18n";

export const headers = publicRouteHeaders;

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
	const env = context.cloudflare.env;
	const models = await kvCached(env, "page:models:v1", 180, () =>
		safeQuery(() => listModels(env.DB), []),
	);
	return { models };
}

export async function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
	return cachedClientLoad("models", () => serverLoader(), 120_000);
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
			<PageHeader
				title={t("md.title")}
				lede={t("md.lede")}
				icon={<Brain className="h-4 w-4" />}
			/>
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
									<div className="flex items-start justify-between gap-3">
										<div className="flex min-w-0 items-center gap-3">
											<EntityMark
												name={m.org ?? m.name}
												sourceKey={m.slug}
												size="md"
											/>
											<div className="min-w-0">
												<h2 className="truncate text-[17px] font-semibold tracking-tight text-ink">
													<Link
														to={`/models/${m.slug}`}
														className="transition-colors group-hover:text-accent"
													>
														{m.name}
													</Link>
												</h2>
												<div className="truncate text-xs font-medium text-muted">
													{m.org ?? "—"}
												</div>
											</div>
										</div>
										{m.family ? <Badge tone="sim">{m.family}</Badge> : null}
									</div>

									{specs.length > 0 && (
										<dl className="mt-3.5 space-y-1 border-t border-border/70 pt-3 text-xs">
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
				<EmptyState icon={<Brain className="h-4 w-4" />}>{t("md.empty")}</EmptyState>
			)}
		</div>
	);
}
