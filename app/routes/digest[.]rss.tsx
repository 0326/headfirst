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
		const editionId = edition.day ?? edition.week ?? edition.generatedAt.slice(0, 10);
		const body = edition.textZh ? `${edition.textZh}\n\n${edition.text}` : edition.text;
		return `<item><title>头号前沿具身日报 — ${xmlEscape(editionId)}</title><link>${url}</link><guid isPermaLink="false">headfirst.tech:digest:${xmlEscape(editionId)}</guid><pubDate>${new Date(edition.generatedAt).toUTCString()}</pubDate><description>${xmlEscape(body)}</description></item>`;
	}).join("");
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>头号前沿 · 具身日报 (headfirst.tech)</title><link>${url}</link><description>头号前沿（headfirst.tech）— 具身智能第一站，每日具身智能简报。</description><language>zh-cn</language>${items}</channel></rss>`,
		{ headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } },
	);
}
