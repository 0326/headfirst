import type { Route } from "./+types/digest[.]rss";
import { listDigestEditions } from "../../workers/pipeline/digest";

const xmlEscape = (value: string) => value.replace(/[&<>"']/g, (character) =>
	({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character] ?? character,
);

export async function loader({ request, context }: Route.LoaderArgs) {
	const origin = new URL(request.url).origin;
	const url = xmlEscape(`${origin}/digest`);
	const editions = await listDigestEditions(context.cloudflare.env);
	const items = editions.map((edition) => {
		const week = edition.week ?? edition.generatedAt.slice(0, 10);
		return `<item><title>Headfirst Weekly Digest — ${xmlEscape(week)}</title><link>${url}</link><guid isPermaLink="false">headfirst.tech:digest:${xmlEscape(week)}</guid><pubDate>${new Date(edition.generatedAt).toUTCString()}</pubDate><description>${xmlEscape(edition.text)}</description></item>`;
	}).join("");
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Headfirst Weekly Digest</title><link>${url}</link><description>Recent embodied-intelligence papers and project activity.</description>${items}</channel></rss>`,
		{ headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } },
	);
}
