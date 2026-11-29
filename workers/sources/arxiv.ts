import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord } from "../../shared/schema";
import { DomUtils, parseDocument } from "htmlparser2";

/**
 * arXiv adapter — polls cs.RO for VLA / embodied / manipulation papers.
 * Use the official recent list and abstract pages when the Atom API is unavailable.
 */
const ARXIV_API =
	"https://export.arxiv.org/api/query?search_query=" +
	encodeURIComponent(
		'(cat:cs.RO OR cat:cs.CV OR cat:cs.LG) AND (abs:"vision-language-action" OR abs:VLA OR abs:embodied OR abs:manipulation OR abs:policy OR abs:"world model" OR abs:robot)',
	) +
		"&sortBy=submittedDate&sortOrder=descending&max_results=24";
const RECENT = "https://arxiv.org/list/cs.RO/recent";
const ABS_ORIGIN = "https://arxiv.org";
const RELEVANT_TITLE = /\b(?:vla|vision.language.action|embodied|manipulation|dexterous|robot(?:ic)?\s+(?:policy|policies|learning)|grasp\w*)\b/i;
const FALLBACK_LIMIT = 8;

export const arxivAdapter: SourceAdapter = {
	key: "arxiv-vla",
	cadence: "daily",

	async fetchRaw(): Promise<RawDoc[]> {
		try {
			const body = await fetchArxiv(ARXIV_API);
			if (!/<feed(?:\s[^>]*)?>/.test(body)) throw new Error("arXiv API did not return Atom");
			if (parseEntries(body).length) return [{ url: ARXIV_API, body, fetchedAt: new Date().toISOString() }];
		} catch (error) {
			console.warn("arXiv Atom unavailable; reading official recent listing", error);
		}
		return fetchRecentPapers();
	},

	normalize(raw: RawDoc): IngestRecord[] {
		const entries = raw.url.startsWith(`${ABS_ORIGIN}/abs/`)
			? [readCitation(raw)]
			: parseEntries(raw.body);
		return entries.map((e) => ({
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

async function fetchArxiv(url: string): Promise<string> {
	const res = await fetch(url, {
		headers: { "User-Agent": "headfirst.tech/1.0 (+https://headfirst.tech)" },
		signal: AbortSignal.timeout(8_000),
	});
	if (!res.ok) throw new Error(`arXiv ${new URL(url).pathname} HTTP ${res.status}`);
	return res.text();
}

async function fetchRecentPapers(): Promise<RawDoc[]> {
	const document = parseDocument(await fetchArxiv(RECENT));
	const list = DomUtils.getElementById("articles", document.children);
	if (!list) throw new Error("arXiv recent listing has no article list");
	const ids = DomUtils.getElementsByTagName("a", list.children).flatMap((anchor) => {
		const match = anchor.attribs.href?.match(/^\/abs\/(\d{4}\.\d{4,5})$/);
		return anchor.attribs.title === "Abstract" && match ? [match[1]] : [];
	});
	const titles = DomUtils.findAll((el) => el.attribs.class?.split(/\s+/).includes("list-title") ?? false, list.children);
	if (ids.length !== titles.length) throw new Error("arXiv recent listing IDs and titles do not align");
	const selected = [...new Set(ids.filter((_, index) => RELEVANT_TITLE.test(DomUtils.textContent(titles[index]))))].slice(0, FALLBACK_LIMIT);
	const docs: RawDoc[] = [];
	for (const id of selected) {
		const url = `${ABS_ORIGIN}/abs/${id}`;
		try {
			const raw = { url, body: await fetchArxiv(url), fetchedAt: new Date().toISOString() };
			readCitation(raw);
			docs.push(raw);
		} catch (error) {
			console.warn(`arXiv citation fetch failed for ${id}`, error);
		}
	}
	if (selected.length && !docs.length) throw new Error("No arXiv abstract page could be read");
	return docs;
}

function readCitation(raw: RawDoc): ArxivEntry {
	const document = parseDocument(raw.body);
	const meta = Object.fromEntries(DomUtils.getElementsByTagName("meta", document.children)
		.filter((el) => el.attribs.name?.startsWith("citation_"))
		.map((el) => [el.attribs.name, el.attribs.content]));
	const id = extractArxivId(raw.url);
	const published = meta.citation_date?.replaceAll("/", "-");
	if (meta.citation_arxiv_id !== id || !meta.citation_title || !meta.citation_abstract ||
		!published || !/^\d{4}-\d{2}-\d{2}$/.test(published)) {
		throw new Error(`Invalid arXiv citation metadata for ${id}`);
	}
	return { id, title: clean(meta.citation_title), summary: clean(meta.citation_abstract), published };
}

interface ArxivEntry {
	id: string;
	title: string;
	summary: string;
	published: string;
}

function parseEntries(xml: string): ArxivEntry[] {
	if (!/<feed(?:\s[^>]*)?>/.test(xml)) throw new Error("arXiv response is not an Atom feed");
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
	const m = idUrl.match(/abs\/([^\s?#]+)/);
	return m ? m[1].replace(/v\d+$/, "") : idUrl.trim();
}

function clean(s: string): string {
	return s.replace(/\s+/g, " ").trim();
}
