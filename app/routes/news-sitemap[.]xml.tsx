import type { Route } from "./+types/news-sitemap[.]xml";
import { SITE_ORIGIN } from "../lib/seo";
import { listNewsItems } from "../../workers/db";
import { safeQuery } from "../lib/utils";

const xmlEscape = (value: string) =>
	value.replace(/[&<>"']/g, (ch) =>
		({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch] ?? ch,
	);

/**
 * Standards-compliant Google News Sitemap for recent curated embodied-AI briefings
 * published within the last 72 hours (Google News prioritizes <= 48h).
 */
export async function loader({ context }: Route.LoaderArgs) {
	const origin = SITE_ORIGIN;
	const items = await safeQuery(
		() => listNewsItems(context.cloudflare.env.DB, { mode: "featured", limit: 60 }),
		[],
	);

	const cutoffMs = Date.now() - 72 * 3_600_000;
	const recent = items.filter((item) => {
		const ms = Date.parse(item.publishedAt);
		return Number.isFinite(ms) && ms >= cutoffMs;
	});
	const list = recent.length > 0 ? recent : items.slice(0, 20);

	const entries = list
		.map((item) => {
			const title = item.titleZh ?? item.rawTitle;
			const loc = `${origin}/news/${encodeURIComponent(item.urlHash)}`;
			const keywords = [...item.tags, ...item.entities].slice(0, 6).join(", ");
			return `<url><loc>${xmlEscape(loc)}</loc><news:news><news:publication><news:name>头号前沿</news:name><news:language>zh-cn</news:language></news:publication><news:publication_date>${xmlEscape(item.publishedAt)}</news:publication_date><news:title>${xmlEscape(title)}</news:title>${keywords ? `<news:keywords>${xmlEscape(keywords)}</news:keywords>` : ""}</news:news></url>`;
		})
		.join("");

	const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${entries}</urlset>`;
	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml; charset=utf-8",
			"Cache-Control": "public, max-age=900",
		},
	});
}
