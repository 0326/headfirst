import type { Route } from "./+types/sitemap[.]xml";
import { listModels } from "../../workers/db";
import { safeQuery } from "../lib/utils";

const PATHS = [
	"/",
	"/hot",
	"/digest",
	"/leaderboards",
	"/datasets",
	"/models",
	"/papers",
	"/simulators",
	"/glossary",
	"/about",
];

const xmlEscape = (value: string) =>
	value.replace(/[&<>"']/g, (ch) =>
		({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch] ?? ch,
	);

export async function loader({ request, context }: Route.LoaderArgs) {
	const origin = new URL(request.url).origin;
	const now = new Date().toISOString().slice(0, 10);
	const models = await safeQuery(() => listModels(context.cloudflare.env.DB), []);

	const entries = [
		...PATHS.map((p) => ({ loc: `${origin}${p}`, lastmod: now })),
		...models.map((m) => ({
			loc: `${origin}/models/${encodeURIComponent(m.slug)}`,
			lastmod: m.updatedAt?.slice(0, 10) || now,
		})),
	];

	const urls = entries
		.map((e) => `<url><loc>${xmlEscape(e.loc)}</loc><lastmod>${xmlEscape(e.lastmod)}</lastmod></url>`)
		.join("");
	const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml",
			"Cache-Control": "public, max-age=3600",
		},
	});
}
