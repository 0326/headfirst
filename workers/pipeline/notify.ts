import { listNewsItems } from "../db";
import { getLatestDigest } from "./digest";

export type NotifyEnv = Env & {
	FEISHU_WEBHOOK_URL?: string;
	DINGTALK_WEBHOOK_URL?: string;
	SITE_URL?: string;
};

export interface NotifyResult {
	feishu: "sent" | "skipped" | "failed";
	dingtalk: "sent" | "skipped" | "failed";
	itemCount: number;
}

/**
 * Push today's curated Embodied AI highlights + daily briefing to optional
 * Feishu and/or DingTalk group webhooks. Silently skips unconfigured channels.
 */
export async function notifyDailyBriefing(env: NotifyEnv): Promise<NotifyResult> {
	const feishuUrl = env.FEISHU_WEBHOOK_URL?.trim();
	const dingtalkUrl = env.DINGTALK_WEBHOOK_URL?.trim();
	if (!feishuUrl && !dingtalkUrl) {
		return { feishu: "skipped", dingtalk: "skipped", itemCount: 0 };
	}

	const siteUrl = (env.SITE_URL?.trim() || "https://headfirst.tech").replace(/\/+$/, "");
	const [news, digest] = await Promise.all([
		listNewsItems(env.DB, { mode: "featured", limit: 6 }).catch(() => []),
		getLatestDigest(env).catch(() => null),
	]);

	if (news.length === 0 && !digest) {
		return { feishu: "skipped", dingtalk: "skipped", itemCount: 0 };
	}

	const today = new Date().toISOString().slice(0, 10);
	const lines = news.slice(0, 5).map((item, idx) => {
		const score = item.aiScore != null ? ` [${item.aiScore}分]` : "";
		return `${idx + 1}. ${item.titleZh ?? item.rawTitle}${score}\n   ${item.sourceName} · ${item.url}`;
	});
	const intro = digest?.textZh || digest?.text || "";
	const plainText = [
		`【头号前沿 · 具身智能第一站】${today} 每日精选`,
		intro ? `\n${intro}` : "",
		lines.length ? `\n今日重磅：\n${lines.join("\n")}` : "",
		`\n完整榜单与热点：${siteUrl}`,
	]
		.filter(Boolean)
		.join("\n");

	let feishu: NotifyResult["feishu"] = "skipped";
	if (feishuUrl) {
		try {
			const res = await fetch(feishuUrl, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					msg_type: "text",
					content: { text: plainText },
				}),
				signal: AbortSignal.timeout(8_000),
			});
			feishu = res.ok ? "sent" : "failed";
		} catch (err) {
			console.warn("Feishu webhook push failed", err);
			feishu = "failed";
		}
	}

	let dingtalk: NotifyResult["dingtalk"] = "skipped";
	if (dingtalkUrl) {
		try {
			const mdLines = news.slice(0, 5).map((item, idx) => {
				const score = item.aiScore != null ? ` (${item.aiScore}分)` : "";
				return `${idx + 1}. [${item.titleZh ?? item.rawTitle}](${item.url})${score} — ${item.sourceName}`;
			});
			const markdownText = [
				`### 头号前沿 · 具身智能日报（${today}）`,
				intro ? `> ${intro}` : "",
				mdLines.join("\n\n"),
				`[进入头号前沿查看更多](${siteUrl})`,
			]
				.filter(Boolean)
				.join("\n\n");
			const res = await fetch(dingtalkUrl, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					msgtype: "markdown",
					markdown: {
						title: `头号前沿 · 具身智能日报 ${today}`,
						text: markdownText,
					},
				}),
				signal: AbortSignal.timeout(8_000),
			});
			dingtalk = res.ok ? "sent" : "failed";
		} catch (err) {
			console.warn("DingTalk webhook push failed", err);
			dingtalk = "failed";
		}
	}

	return { feishu, dingtalk, itemCount: news.length };
}
