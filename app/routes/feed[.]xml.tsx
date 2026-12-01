import type { Route } from "./+types/feed[.]xml";
import { listNewsItems } from "../../workers/db";
import { safeQuery } from "../lib/utils";

const xmlEscape = (value: string) =>
	value.replace(/[&<>"']/g, (ch) =>
		({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch] ?? ch,
	);

export async function loader({ request, context }: Route.LoaderArgs) {
	const url = new URL(request.url);
	const origin = url.origin;
	const mode = url.searchParams.get("mode") === "all" ? "all" : "featured";
	const items = await safeQuery(
		() => listNewsItems(context.cloudflare.env.DB, { mode, limit: 40 }),
		[],
	);

	const rssItems = items
		.map((item) => {
			const title = item.titleZh ?? item.rawTitle;
			const parts = [
				item.summaryZh ?? item.summaryEn ?? item.rawBody ?? "",
				item.reasonZh ? `推荐理由：${item.reasonZh}` : "",
				item.aiScore != null ? `AI 评分：${item.aiScore} · 来源：${item.sourceName}` : `来源：${item.sourceName}`,
			].filter(Boolean);
			const pubDate = Number.isFinite(Date.parse(item.publishedAt))
				? new Date(item.publishedAt).toUTCString()
				: new Date().toUTCString();
			return `<item><title>${xmlEscape(title)}</title><link>${xmlEscape(item.url)}</link><guid isPermaLink="false">${xmlEscape(item.urlHash)}</guid><pubDate>${pubDate}</pubDate><description>${xmlEscape(parts.join("\n\n"))}</description></item>`;
		})
		.join("");

	const feedTitle =
		mode === "all"
			? "头号前沿 · 具身智能全部动态 (headfirst.tech)"
			: "头号前沿 · 具身智能每日精选 (headfirst.tech)";

	const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${xmlEscape(feedTitle)}</title><link>${xmlEscape(origin)}</link><description>${xmlEscape("头号前沿（headfirst.tech）— 具身智能第一站。")}</description><language>zh-cn</language>${rssItems}</channel></rss>`;

	return new Response(xml, {
		headers: {
			"Content-Type": "application/rss+xml; charset=utf-8",
			"Cache-Control": "public, max-age=300",
		},
	});
}
