import { BookMarked } from "lucide-react";
import type { Route } from "./+types/glossary";
import { GLOSSARY } from "../lib/content";
import { PageHeader } from "../components/ui";
import { useT } from "../lib/i18n";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "具身术语表 | 头号前沿 · headfirst.tech" },
		{
			name: "description",
			content:
				"Plain-language definitions of embodied-AI terms: VLA, world model, sim-to-real gap, embodiment, policy, benchmark.",
		},
	];
}

export default function Glossary(_: Route.ComponentProps) {
	const { t } = useT();
	// JSON-LD DefinedTermSet so AI assistants can cite individual definitions.
	const jsonLd = {
		"@context": "https://schema.org",
		"@type": "DefinedTermSet",
		name: "Embodied AI Glossary",
		hasDefinedTerm: GLOSSARY.map((t) => ({
			"@type": "DefinedTerm",
			name: t.term,
			description: t.definition,
		})),
	};
	return (
		<div className="max-w-3xl">
			<PageHeader
				title={t("gl.title")}
				lede={t("gl.lede")}
				icon={<BookMarked className="h-4 w-4" />}
			/>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
			/>
			<dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
				{GLOSSARY.map((term) => (
					<div key={term.slug} id={term.slug} className="px-5 py-5 sm:px-6">
						<dt className="font-display text-[17px] font-semibold tracking-tight text-ink">
							{term.term}
						</dt>
						<dd className="mt-1.5 text-[14px] leading-relaxed text-muted">{term.definition}</dd>
						{term.related?.length ? (
							<dd className="mt-2.5 text-xs text-faint">
								{t("common.seeAlso")}{" "}
								{term.related.map((r, i) => (
									<span key={r}>
										{i > 0 ? " · " : ""}
										<a href={`#${r}`} className="font-medium text-accent hover:underline">
											{r}
										</a>
									</span>
								))}
							</dd>
						) : null}
					</div>
				))}
			</dl>
		</div>
	);
}
