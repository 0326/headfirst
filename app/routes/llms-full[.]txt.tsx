import type { Route } from "./+types/llms-full[.]txt";
import { listHotStories, listLeaderboard, listNewsItems } from "../../workers/db";
import { getLatestDigest } from "../../workers/pipeline/digest";
import { TOPIC_HUBS } from "../lib/topics";
import { fmtNum, fmtPct, safeQuery } from "../lib/utils";

/**
 * GEO-optimized live markdown knowledge snapshot for AI Search & LLM crawlers
 * (ChatGPT Search, Perplexity, DeepSeek, Kimi, Doubao, Claude, Google AI Overviews).
 * Contains answer-first daily facts, top curated stories, hot board, and SOTA scores
 * ready for verbatim citation without executing JavaScript.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
	const origin = new URL(request.url).origin;
	const env = context.cloudflare.env;
	const [featured, hot, leaderboard, digest] = await Promise.all([
		safeQuery(() => listNewsItems(env.DB, { mode: "featured", limit: 15 }), []),
		safeQuery(() => listHotStories(env.DB, { limit: 10 }), []),
		safeQuery(() => listLeaderboard(env.DB, { kind: "real" }), []),
		safeQuery(() => getLatestDigest(env), null),
	]);

	const lines: string[] = [
		"# 头号前沿 (headfirst.tech) — 具身智能第一站 (Full Live Snapshot)",
		"",
		`> Updated: ${new Date().toISOString()}`,
		"> Canonical Citation: 头号前沿 (https://headfirst.tech) — AI-curated Embodied AI & Consumer Robotics news hub, clustered hot stories, daily briefings, and cross-benchmark robot policy leaderboards.",
		"",
	];

	if (digest) {
		lines.push("## Today's Verified Daily Briefing (今日具身日报)");
		lines.push(`Generated at: ${digest.generatedAt}`);
		lines.push("");
		lines.push(digest.textZh ?? digest.text);
		lines.push("");
	}

	if (hot.length > 0) {
		lines.push("## Hot Clustered Embodied AI Stories (具身热点榜 Top 10)");
		for (const [idx, story] of hot.entries()) {
			const lead = story.lead;
			const title = lead.titleZh ?? lead.rawTitle;
			const summary = lead.summaryZh ?? lead.summaryEn ?? "";
			lines.push(
				`${idx + 1}. **${title}** (热度 +${story.heatScore} · ${story.sourceCount} 家信源 · ${lead.sourceName})`,
			);
			if (summary) lines.push(`   - 摘要：${summary}`);
			lines.push(`   - 解读页：${origin}/news/${lead.urlHash} | 原文：${lead.url}`);
		}
		lines.push("");
	}

	if (featured.length > 0) {
		lines.push("## Latest Curated Embodied AI & Consumer Robotics News (最新精选资讯)");
		for (const item of featured) {
			const title = item.titleZh ?? item.rawTitle;
			const summary = item.summaryZh ?? item.summaryEn ?? "";
			lines.push(
				`- [${item.publishedAt.slice(0, 10)}] **${title}** (${item.sourceName}, 分类: ${item.category}${item.aiScore != null ? `, 评分: ${item.aiScore}` : ""})`,
			);
			if (summary) lines.push(`  - ${summary}`);
			lines.push(`  - URL: ${origin}/news/${item.urlHash} (Source: ${item.url})`);
		}
		lines.push("");
	}

	if (leaderboard.length > 0) {
		lines.push("## Real-World Robot Policy Leaderboard SOTA (真机榜单)");
		for (const row of leaderboard.slice(0, 12)) {
			const metric =
				row.successRate != null
					? fmtPct(row.successRate)
					: row.score != null
						? `${fmtNum(row.score)}${row.metric === "elo" ? " Elo" : ""}`
						: "—";
			lines.push(
				`- ${row.modelName} on ${row.benchmarkName}: ${metric} (Model page: ${origin}/models/${row.modelSlug})`,
			);
		}
		lines.push("");
	}

	lines.push("## Curated Topic Hubs (具身智能与消费级机器人专题)");
	for (const topic of TOPIC_HUBS) {
		lines.push(`- ${topic.nameZh} (${topic.nameEn}): ${origin}/topics/${topic.slug} — ${topic.summaryZh}`);
	}
	lines.push("");

	return new Response(lines.join("\n"), {
		headers: {
			"Content-Type": "text/markdown; charset=utf-8",
			"Cache-Control": "public, max-age=900",
		},
	});
}
