import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord } from "../../shared/schema";

/**
 * arXiv adapter — polls cs.RO for VLA / embodied / manipulation papers.
 * Returns Atom XML; we parse entries with lightweight regex (no DOM on Workers).
 * Classification (two-sentence summary, embodiment, tasks, benchmarks) is left
 * to the LLM enrichment step; here we only normalize the raw paper.
 */
const ARXIV_API =
	"http://export.arxiv.org/api/query?search_query=" +
	encodeURIComponent(
		'cat:cs.RO AND (abs:"vision-language-action" OR abs:VLA OR abs:embodied OR abs:manipulation OR abs:policy)',
	) +
	"&sortBy=submittedDate&sortOrder=descending&max_results=50";

export const arxivAdapter: SourceAdapter = {
	key: "arxiv-vla",
	cadence: "daily",

	async fetchRaw(): Promise<RawDoc[]> {
		const res = await fetch(ARXIV_API, {
			headers: { "User-Agent": "headfirst.tech/1.0 (+https://headfirst.tech)" },
		});
		if (!res.ok) throw new Error(`arXiv API ${res.status}`);
		const body = await res.text();
		return [{ url: ARXIV_API, body, fetchedAt: new Date().toISOString() }];
	},

	normalize(raw: RawDoc): IngestRecord[] {
		return parseEntries(raw.body).map((e) => ({
			type: "paper" as const,
			data: {
				arxivId: e.id,
				title: e.title,
				abstract: e.summary,
				summaryTwoSentence: null, // filled by LLM
				embodiment: null,
				tasks: [],
				benchmarks: [],
				publishedAt: e.published,
				classifiedAt: null,
			},
		}));
	},
};

interface ArxivEntry {
	id: string;
	title: string;
	summary: string;
	published: string;
}

function parseEntries(xml: string): ArxivEntry[] {
	const entries: ArxivEntry[] = [];
	const blocks = xml.split("<entry>").slice(1);
	for (const block of blocks) {
		const id = extractArxivId(tag(block, "id"));
		const title = clean(tag(block, "title"));
		const summary = clean(tag(block, "summary"));
		const published = tag(block, "published").trim();
		if (id && title) entries.push({ id, title, summary, published });
	}
	return entries;
}

function tag(block: string, name: string): string {
	const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
	return m ? m[1] : "";
}

function extractArxivId(idUrl: string): string {
	const m = idUrl.match(/abs\/([^v\s]+(?:v\d+)?)/);
	return m ? m[1].replace(/v\d+$/, "") : idUrl.trim();
}

function clean(s: string): string {
	return s.replace(/\s+/g, " ").trim();
}
