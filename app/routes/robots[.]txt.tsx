import type { Route } from "./+types/robots[.]txt";

export function loader({ request }: Route.LoaderArgs) {
	const origin = new URL(request.url).origin;
	const body = [
		"# 头号前沿 (headfirst.tech) — Search & AI Crawler Policy",
		"# GEO / LLM Index: " + origin + "/llms.txt",
		"# Full Live Snapshot: " + origin + "/llms-full.txt",
		"",
		"User-agent: *",
		"Allow: /",
		"Disallow: /admin",
		"Disallow: /api/admin/",
		"",
		"# Explicitly welcome major AI Search & GEO crawlers",
		"User-agent: GPTBot",
		"Allow: /",
		"",
		"User-agent: OAI-SearchBot",
		"Allow: /",
		"",
		"User-agent: ChatGPT-User",
		"Allow: /",
		"",
		"User-agent: PerplexityBot",
		"Allow: /",
		"",
		"User-agent: ClaudeBot",
		"Allow: /",
		"",
		"User-agent: Google-Extended",
		"Allow: /",
		"",
		"User-agent: Bytespider",
		"Allow: /",
		"",
		"User-agent: Baiduspider",
		"Allow: /",
		"",
		`Sitemap: ${origin}/sitemap.xml`,
		`Sitemap: ${origin}/news-sitemap.xml`,
		"",
	].join("\n");
	return new Response(body, {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "public, max-age=86400",
		},
	});
}
