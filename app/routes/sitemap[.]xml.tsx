import type { Route } from "./+types/sitemap[.]xml";
import { SITE_ORIGIN } from "../lib/seo";
import { listModels, listNewsItems } from "../../workers/db";
import { TOPIC_HUBS } from "../lib/topics";
import { safeQuery } from "../lib/utils";

const STATIC_ENTRIES: Array<{ path: string; changefreq: string; priority: string }> = [
	{ path: "/", changefreq: "hourly", priority: "1.0" },
	{ path: "/hot", changefreq: "hourly", priority: "0.9" },
	{ path: "/digest", changefreq: "daily", priority: "0.9" },
	{ path: "/topics", changefreq: "daily", priority: "0.9" },
	{ path: "/leaderboards", changefreq: "daily", priority: "0.8" },
	{ path: "/datasets", changefreq: "daily", priority: "0.8" },
	{ path: "/models", changefreq: "daily", priority: "0.8" },
	{ path: "/papers", changefreq: "daily", priority: "0.8" },
	{ path: "/simulators", changefreq: "weekly", priority: "0.7" },
	{ path: "/glossary", changefreq: "weekly", priority: "0.7" },
	{ path: "/about", changefreq: "monthly", priority: "0.5" },
];

const xmlEscape = (value: string) =>
	value.replace(/[&<>"']/g, (ch) =>
		({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch] ?? ch,
	);

function knownDate(value: string | null | undefined): string | undefined {
	const date = value?.slice(0, 10);
	if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
	const parsed = new Date(date);
	return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
		? date
		: undefined;
}

type SitemapEntry = { loc: string; lastmod?: string; changefreq: string; priority: string };

export async function loader({ context }: Route.LoaderArgs) {
	const origin = SITE_ORIGIN;
	const db = context.cloudflare.env.DB;
	const [models, featuredNews] = await Promise.all([
		safeQuery(() => listModels(db), []),
		safeQuery(() => listNewsItems(db, { mode: "featured", limit: 100 }), []),
	]);

	const entries: SitemapEntry[] = [
		...STATIC_ENTRIES.map((s) => ({
			loc: `${origin}${s.path}`,
			changefreq: s.changefreq,
			priority: s.priority,
		})),
		...TOPIC_HUBS.map((topic) => ({
			loc: `${origin}/topics/${encodeURIComponent(topic.slug)}`,
			changefreq: "daily",
			priority: "0.85",
		})),
		...models.map((m) => ({
			loc: `${origin}/models/${encodeURIComponent(m.slug)}`,
			lastmod: knownDate(m.updatedAt),
			changefreq: "weekly",
			priority: "0.7",
		})),
		...featuredNews.map((n) => ({
			loc: `${origin}/news/${encodeURIComponent(n.urlHash)}`,
			lastmod: knownDate(n.publishedAt),
			changefreq: "weekly",
			priority: "0.75",
		})),
	];

	const urls = entries
		.map(
			(e) =>
				`<url><loc>${xmlEscape(e.loc)}</loc>${e.lastmod ? `<lastmod>${xmlEscape(e.lastmod)}</lastmod>` : ""}<changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority></url>`,
		)
		.join("");
	const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml; charset=utf-8",
			"Cache-Control": "public, max-age=1800",
		},
	});
}
