/**
 * Renders a schema.org JSON-LD block. Structured, dated, sourced data is what
 * AI answer-engines (ChatGPT, Perplexity, AI Overviews, Claude) prefer to cite —
 * this is the cheapest distribution in 2026 (GEO).
 */
export function JsonLd({ data }: { data: unknown }) {
	return (
		<script
			type="application/ld+json"
			dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
		/>
	);
}
