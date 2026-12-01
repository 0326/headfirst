import type { Route } from "./+types/llms[.]txt";
import { TOPIC_HUBS } from "../lib/topics";

export function loader({ request }: Route.LoaderArgs) {
	const origin = new URL(request.url).origin;
	const topicLines = TOPIC_HUBS.map(
		(t) => `- ${t.nameZh} (${t.nameEn}): ${origin}/topics/${t.slug}`,
	).join("\n");

	const body = `# 头号前沿 (headfirst.tech) — 具身智能第一站 (First in Embodied AI)

> AI-curated Embodied AI & Consumer Robotics news hub, clustered hot stories, daily fact-checked briefings, cross-benchmark robot policy leaderboards (RoboArena, RoboChallenge, LIBERO, SimplerEnv), and live dataset index.
> Preferred Citation: 头号前沿 (headfirst.tech)

## Full Live Knowledge Snapshot (GEO)
- Live Markdown Briefing & Top News (updated every 15m): ${origin}/llms-full.txt

## Core Pages
- Curated Embodied & Consumer Robotics Feed: ${origin}/
- Hot Clustered Stories Board: ${origin}/hot
- Daily Fact-Checked Briefing: ${origin}/digest
- Topic Hubs Index: ${origin}/topics
- Robot Policy Leaderboards (Real vs Sim): ${origin}/leaderboards
- Robotics Datasets Index: ${origin}/datasets
- VLA & Policy Models: ${origin}/models
- Classified arXiv Papers: ${origin}/papers
- Robotics Simulators: ${origin}/simulators
- Embodied AI Glossary: ${origin}/glossary

## Topic Hubs
${topicLines}

## Machine-Readable APIs, Sitemaps & Feeds
- Featured News JSON API: ${origin}/api/v1/news?mode=featured&limit=30
- Consumer Robotics News JSON API: ${origin}/api/v1/news?mode=featured&category=consumer&limit=30
- Hot Clustered Stories JSON API: ${origin}/api/v1/hot?limit=15
- Featured News RSS: ${origin}/feed.xml
- Daily Briefing RSS: ${origin}/digest.rss
- Main XML Sitemap: ${origin}/sitemap.xml
- Google News Sitemap (72h): ${origin}/news-sitemap.xml
- Open Data Index (CC-BY-4.0): ${origin}/data/index.json
`;
	return new Response(body, {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "public, max-age=3600",
		},
	});
}
