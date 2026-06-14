import type { Route } from "./+types/glossary";
import { GLOSSARY } from "../lib/content";
import { PageHeader } from "../components/ui";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Glossary — embodied AI terms | headfirst.tech" },
		{
			name: "description",
			content:
				"Plain-language definitions of embodied-AI terms: VLA, world model, sim-to-real gap, embodiment, policy, benchmark.",
		},
	];
}

export default function Glossary(_: Route.ComponentProps) {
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
		<div>
			<PageHeader
				title="Glossary"
				lede="A learning center for embodied intelligence. Clear, citable definitions of the field's core terms."
			/>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
			/>
			<dl className="space-y-6">
				{GLOSSARY.map((t) => (
					<div key={t.slug} id={t.slug} className="border-b border-border pb-6 last:border-0">
						<dt className="font-serif text-xl text-ink">{t.term}</dt>
						<dd className="mt-1 max-w-2xl text-muted">{t.definition}</dd>
						{t.related?.length ? (
							<dd className="mt-2 text-sm text-faint">
								See also:{" "}
								{t.related.map((r, i) => (
									<span key={r}>
										{i > 0 ? ", " : ""}
										<a href={`#${r}`} className="text-clay hover:underline">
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
