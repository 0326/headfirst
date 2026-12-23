#!/usr/bin/env node
/**
 * Dedicated Product Funnel, Bayesian Source Health & Source Discovery Radar Reporter.
 * Keeps Issue #11 strictly focused on SEO/GEO crawlability while posting product/source
 * intelligence to its own dedicated Issue: `[Intelligence] Product, Funnel & Source Loop`.
 *
 * Queries remote Cloudflare D1 directly via `wrangler d1 execute --remote --json`
 * (reusing existing `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` secrets).
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";

function queryD1(sql) {
	try {
		const out = execFileSync(
			"npx",
			["wrangler", "d1", "execute", "headfirst", "--remote", "--json", "--command", sql],
			{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
		);
		const parsed = JSON.parse(out);
		return parsed?.[0]?.results ?? [];
	} catch (err) {
		console.warn("D1 query warning:", err.message);
		return [];
	}
}

const now = new Date();
const day = now.toISOString().slice(0, 10);
const day7d = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
const day14d = new Date(now.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);

const curTraffic = queryD1(
	`SELECT COALESCE(SUM(impressions), 0) AS pv, COALESCE(SUM(uv_count), 0) AS uv
	 FROM telemetry_daily_metrics
	 WHERE metric_kind = 'route' AND target_key = '__all__' AND day >= '${day7d}' AND day < '${day}';`,
)[0] ?? { pv: 0, uv: 0 };

const prevTraffic = queryD1(
	`SELECT COALESCE(SUM(impressions), 0) AS pv, COALESCE(SUM(uv_count), 0) AS uv
	 FROM telemetry_daily_metrics
	 WHERE metric_kind = 'route' AND target_key = '__all__' AND day >= '${day14d}' AND day < '${day7d}';`,
)[0] ?? { pv: 0, uv: 0 };

const referrers = queryD1(
	`SELECT target_key AS channel, SUM(uv_count) AS uv, SUM(impressions) AS pv
	 FROM telemetry_daily_metrics
	 WHERE metric_kind = 'referrer_landing_v2' AND day >= '${day7d}' AND day < '${day}'
	 GROUP BY target_key
	 ORDER BY uv DESC, pv DESC;`,
);

const modules = queryD1(
	`SELECT target_key AS module, SUM(impressions) AS imp, SUM(clicks) AS clk
	 FROM telemetry_daily_metrics
	 WHERE metric_kind = 'module' AND day >= '${day7d}' AND day < '${day}'
	 GROUP BY target_key
	 ORDER BY clk DESC, imp DESC
	 LIMIT 12;`,
);

const topSources = queryD1(
	`SELECT source_name, source_tier, quality_score, threshold_delta, sample_count_30d, featured_rate_30d, status, is_dynamic
	 FROM source_registry_state
	 ORDER BY quality_score DESC
	 LIMIT 8;`,
);

const throttledSources = queryD1(
	`SELECT source_name, source_tier, quality_score, threshold_delta, consecutive_fails, status
	 FROM source_registry_state
	 WHERE status = 'throttled' OR threshold_delta >= 3 OR consecutive_fails >= 3
	 ORDER BY quality_score ASC
	 LIMIT 6;`,
);

const candidates = queryD1(
	`SELECT display_name, candidate_key, hit_count, avg_ai_score, probe_status, probe_embodied_rate, detected_feed_url
	 FROM source_candidates
	 WHERE status = 'pending'
	 ORDER BY CASE probe_status WHEN 'ready_to_promote' THEN 0 ELSE 1 END, hit_count DESC, avg_ai_score DESC
	 LIMIT 10;`,
);

const zeroQueries = queryD1(
	`SELECT target_key AS query, SUM(uv_count) AS cnt
	 FROM telemetry_daily_metrics
	 WHERE metric_kind = 'zero_query' AND day >= '${day7d}' AND day < '${day}'
	 GROUP BY target_key
	 ORDER BY cnt DESC
	 LIMIT 6;`,
);

const uv7d = Number(curTraffic.uv ?? 0);
const pv7d = Number(curTraffic.pv ?? 0);
const prevUv = Number(prevTraffic.uv ?? 0);
const wow = prevUv >= 10 ? ` (${uv7d >= prevUv ? "+" : ""}${(((uv7d - prevUv) / prevUv) * 100).toFixed(1)}% WoW)` : " (cold-start baseline)";

const refRows = referrers.length
	? referrers.map((r) => `| \`${r.channel}\` | ${r.uv} | ${r.pv} |`)
	: ["| _(collecting new landing attribution)_ | 0 | 0 |"];

const modRows = modules.length
	? modules.map((m) => {
			const imp = Number(m.imp ?? 0);
			const clk = Number(m.clk ?? 0);
			const ctr = imp > 0 ? `${((clk / imp) * 100).toFixed(1)}%` : "—";
			return `| \`${m.module}\` | ${imp || "—"} | ${clk} | ${ctr} |`;
		})
	: ["| _(collecting module impressions & clicks)_ | — | 0 | — |"];

const srcRows = topSources.length
	? topSources.map(
			(s) =>
				`| ${s.source_name}${s.is_dynamic ? " _(动态)_" : ""} | ${s.source_tier} | ${Number(s.quality_score).toFixed(1)} | ${Number(s.threshold_delta) > 0 ? `+${s.threshold_delta}` : s.threshold_delta} | ${s.sample_count_30d} (${Math.round(Number(s.featured_rate_30d ?? 0) * 100)}%) | ${s.status} |`,
		)
	: ["| _(awaiting initial Bayesian sync)_ | — | — | — | — | — |"];

const candRows = candidates.length
	? candidates.map(
			(c) =>
				`| ${c.display_name} | ${c.hit_count} 次 (均分 ${c.avg_ai_score}) | \`${c.probe_status}\` (${Math.round(Number(c.probe_embodied_rate ?? 0) * 100)}%) | ${c.detected_feed_url ? `\`${c.detected_feed_url}\`` : "—"} |`,
		)
	: ["| _(暂无待审新候选源)_ | — | — | — |"];

const lines = [
	`### Growth, Funnel & Bayesian Source Loop — ${day}`,
	"",
	`- **7 complete UTC days (Bot-Filtered; ${day7d} to ${day} exclusive)**: **${uv7d} summed daily UV** / **${pv7d} PV**${wow}`,
	`- **Source Discovery Radar (Option A)**: **${candidates.filter((c) => c.probe_status === "ready_to_promote").length}** ready to one-click promote in \`/admin\` (${candidates.length} total pending)`,
	`- **Canary / Noisy Sources**: ${throttledSources.length ? throttledSources.map((s) => `${s.source_name} (${s.status}, Δ=${s.threshold_delta})`).join(", ") : "0 throttled (all healthy)"}`,
	...(zeroQueries.length
		? [`- **Search Gap Signals**: ${zeroQueries.map((z) => `\`${z.query}\` (${z.cnt})`).join(", ")}`]
		: []),
	"",
	"#### 1. Landing Referrers (v2, 7 complete UTC days)",
	"Only explicitly marked document landings; unknown means no usable referrer. Legacy data excluded; the new series may initially cover fewer days. Daily UV is deduplicated per channel, not across channels.",
	"| Channel | Summed daily channel UV | Landing events |",
	"| :--- | :---: | :---: |",
	...refRows,
	"",
	"#### 2. UI Module Impressions & Unique CTR (7d)",
	"| Module / Action | Impressions | Unique Clicks | CTR |",
	"| :--- | :---: | :---: | :---: |",
	...modRows,
	"",
	"#### 3. Top Bayesian-Scored Sources (30d EWMA, m=12 Shrinkage)",
	"| Source | Tier | Quality $Q_s$ | Threshold $\\Delta\\theta_s$ | 30d Samples (Featured%) | State |",
	"| :--- | :---: | :---: | :---: | :---: | :---: |",
	...srcRows,
	"",
	"#### 4. Source Discovery Radar Candidates (Approve in `/admin`)",
	"| Candidate | High-Score Hits | Probe Status | Detected HTTPS Feed |",
	"| :--- | :---: | :---: | :--- |",
	...candRows,
];

const report = lines.join("\n");
console.log(report);
if (process.env.GITHUB_OUTPUT) {
	fs.writeFileSync("intelligence-loop-report.md", report, "utf8");
}
