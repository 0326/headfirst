import type { Route } from "./+types/llms[.]txt";

export function loader({ request }: Route.LoaderArgs) {
	const origin = new URL(request.url).origin;
	const body = `# 头号前沿 (headfirst.tech) — 具身智能第一站 (First in Embodied AI)

> AI-curated Embodied AI & Robotics news hub, clustered hot stories, daily briefings, cross-benchmark robot policy leaderboards (RoboArena, RoboChallenge, AllenAI VLA), and live dataset index.

## Human Pages
- Curated Feed: ${origin}/
- Hot Stories Board: ${origin}/hot
- Daily Briefing: ${origin}/digest
- Robot Policy Leaderboards: ${origin}/leaderboards
- Robotics Datasets Index: ${origin}/datasets
- VLA & Policy Models: ${origin}/models
- Classified arXiv Papers: ${origin}/papers
- Robotics Simulators: ${origin}/simulators
- Embodied AI Glossary: ${origin}/glossary

## Machine-Readable APIs & Feeds (JSON / RSS)
- Featured News API: ${origin}/api/v1/news?mode=featured&limit=30
- All News API: ${origin}/api/v1/news?mode=all&limit=50
- Hot Clustered Stories API: ${origin}/api/v1/hot?limit=15
- Featured News RSS: ${origin}/feed.xml
- Daily Briefing RSS: ${origin}/digest.rss
- Open Data Index (CC-BY-4.0): ${origin}/data/index.json
- Open Data News Dump: ${origin}/data/news.json
- Open Data Leaderboard Dump: ${origin}/data/leaderboard.json
- Open Data Datasets Dump: ${origin}/data/datasets.json
- Open Data Models Dump: ${origin}/data/models.json
- Open Data Papers Dump: ${origin}/data/papers.json
`;
	return new Response(body, {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "public, max-age=3600",
		},
	});
}
