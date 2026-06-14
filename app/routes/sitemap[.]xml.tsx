import type { Route } from "./+types/sitemap[.]xml";

const PATHS = [
	"/",
	"/leaderboards",
	"/datasets",
	"/models",
	"/papers",
	"/simulators",
	"/glossary",
	"/digest",
	"/about",
];

export function loader({ request }: Route.LoaderArgs) {
	const origin = new URL(request.url).origin;
	const now = new Date().toISOString().slice(0, 10);
	const urls = PATHS.map(
		(p) =>
			`<url><loc>${origin}${p}</loc><lastmod>${now}</lastmod></url>`,
	).join("");
	const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml",
			"Cache-Control": "public, max-age=3600",
		},
	});
}
