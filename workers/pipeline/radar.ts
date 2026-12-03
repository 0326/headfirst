import { DomUtils, parseDocument } from "htmlparser2";
import type { NewsCategory, SourceTier } from "../../shared/schema";
import { EMBODIED_NEWS_FEEDS, EMBODIED_RE } from "../sources/news";
import { TIER_PRIOR_MEAN, syncBuiltinSources } from "./tuner";

export interface SourceCandidateRow {
	candidateKey: string;
	displayName: string;
	homepageUrl: string;
	detectedFeedUrl: string | null;
	discoveryChannel: "aggregator" | "github" | "search_gap";
	suggestedTier: SourceTier;
	suggestedCategory: NewsCategory;
	hitCount: number;
	avgAiScore: number;
	sampleTitle: string | null;
	sampleUrl: string | null;
	probeStatus: "pending" | "ready_to_promote" | "no_feed" | "probe_failed";
	probeEmbodiedRate: number;
	status: "pending" | "promoted" | "dismissed";
	firstSeenAt: string;
	lastSeenAt: string;
}

const IGNORED_DISCOVERY_HOSTS = new Set([
	"news.google.com",
	"google.com",
	"youtube.com",
	"youtu.be",
	"x.com",
	"twitter.com",
	"t.co",
	"reddit.com",
	"news.ycombinator.com",
	"mp.weixin.qq.com",
	"weixin.qq.com",
	"zhihu.com",
	"bilibili.com",
	"weibo.com",
	"arxiv.org",
	"huggingface.co",
	"headfirst.tech",
]);

/** Strict SSRF guard: only allow public HTTPS domain names (reject IPs, localhost, internal TLDs). */
export function isSafePublicHttpsUrl(rawUrl: string): boolean {
	try {
		const u = new URL(rawUrl);
		if (u.protocol !== "https:") return false;
		const host = u.hostname.toLowerCase();
		if (
			host === "localhost" ||
			host.endsWith(".local") ||
			host.endsWith(".internal") ||
			host.endsWith(".localhost") ||
			/^\d+\.\d+\.\d+\.\d+$/.test(host) ||
			host.includes(":")
		) {
			return false;
		}
		return host.includes(".");
	} catch {
		return false;
	}
}

export function normalizeDomain(rawUrl: string): string | null {
	if (!isSafePublicHttpsUrl(rawUrl)) return null;
	try {
		const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
		if (IGNORED_DISCOVERY_HOSTS.has(host)) return null;
		return host;
	} catch {
		return null;
	}
}

function rowToCandidate(r: Record<string, unknown>): SourceCandidateRow {
	return {
		candidateKey: String(r.candidate_key),
		displayName: String(r.display_name),
		homepageUrl: String(r.homepage_url),
		detectedFeedUrl: (r.detected_feed_url as string) ?? null,
		discoveryChannel: ((r.discovery_channel as SourceCandidateRow["discoveryChannel"]) || "aggregator"),
		suggestedTier: ((r.suggested_tier as SourceTier) || "T2"),
		suggestedCategory: ((r.suggested_category as NewsCategory) || "industry"),
		hitCount: Number(r.hit_count ?? 1),
		avgAiScore: Number(r.avg_ai_score ?? 0),
		sampleTitle: (r.sample_title as string) ?? null,
		sampleUrl: (r.sample_url as string) ?? null,
		probeStatus: ((r.probe_status as SourceCandidateRow["probeStatus"]) || "pending"),
		probeEmbodiedRate: Number(r.probe_embodied_rate ?? 0),
		status: ((r.status as SourceCandidateRow["status"]) || "pending"),
		firstSeenAt: String(r.first_seen_at),
		lastSeenAt: String(r.last_seen_at),
	};
}

/**
 * Validate whether an XML document is a real RSS/Atom feed and compute the fraction
 * of recent entries matching Embodied AI / Consumer Robotics keywords.
 */
export function evaluateFeedXml(body: string): { valid: boolean; entryCount: number; embodiedRate: number } {
	if (!body || (!body.includes("<rss") && !body.includes("<feed") && !body.includes("<RDF"))) {
		return { valid: false, entryCount: 0, embodiedRate: 0 };
	}
	try {
		const doc = parseDocument(body, { xmlMode: true });
		const entries = [
			...DomUtils.getElementsByTagName("item", doc.children),
			...DomUtils.getElementsByTagName("entry", doc.children),
		].slice(0, 15);
		if (entries.length === 0) {
			return { valid: false, entryCount: 0, embodiedRate: 0 };
		}
		let matched = 0;
		for (const entry of entries) {
			const text = DomUtils.textContent(entry).slice(0, 1000);
			if (EMBODIED_RE.test(text)) matched++;
		}
		return {
			valid: true,
			entryCount: entries.length,
			embodiedRate: Math.round((matched / entries.length) * 1000) / 1000,
		};
	} catch {
		return { valid: false, entryCount: 0, embodiedRate: 0 };
	}
}

/**
 * Probe a candidate domain for an active HTTPS RSS/Atom feed (HTML `<link rel="alternate">`
 * first, followed by standard feed paths). Capped strictly to avoid slow crawls.
 */
export async function probeCandidateFeed(homepageUrl: string): Promise<{
	feedUrl: string | null;
	probeStatus: SourceCandidateRow["probeStatus"];
	embodiedRate: number;
}> {
	if (!isSafePublicHttpsUrl(homepageUrl)) {
		return { feedUrl: null, probeStatus: "probe_failed", embodiedRate: 0 };
	}
	const origin = new URL(homepageUrl).origin;
	const candidateUrls: string[] = [];

	// 1. Inspect homepage <link rel="alternate" type="application/rss+xml|atom+xml">
	try {
		const res = await fetch(origin, {
			headers: { "User-Agent": "headfirst.tech/2.0 (+https://headfirst.tech)" },
			signal: AbortSignal.timeout(4_500),
		});
		if (res.ok) {
			const html = (await res.text()).slice(0, 120_000);
			const parsed = parseDocument(html, { xmlMode: false });
			const links = DomUtils.getElementsByTagName("link", parsed.children);
			for (const l of links) {
				const rel = (l.attribs?.rel ?? "").toLowerCase();
				const type = (l.attribs?.type ?? "").toLowerCase();
				const href = l.attribs?.href?.trim();
				if (rel.includes("alternate") && (type.includes("rss") || type.includes("atom") || type.includes("xml")) && href) {
					try {
						const resolved = new URL(href, origin).toString();
						if (isSafePublicHttpsUrl(resolved)) candidateUrls.push(resolved);
					} catch {
						// Ignore malformed href
					}
				}
			}
		}
	} catch {
		// Fall through to well-known feed paths
	}

	for (const suffix of ["/feed", "/rss.xml", "/feed.xml", "/rss", "/atom.xml"]) {
		candidateUrls.push(`${origin}${suffix}`);
	}

	const uniqueProbes = [...new Set(candidateUrls)].slice(0, 4);
	for (const feedUrl of uniqueProbes) {
		try {
			const res = await fetch(feedUrl, {
				headers: {
					"User-Agent": "headfirst.tech/2.0 (+https://headfirst.tech)",
					Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
				},
				signal: AbortSignal.timeout(4_500),
			});
			if (!res.ok) continue;
			const xml = (await res.text()).slice(0, 250_000);
			const evalRes = evaluateFeedXml(xml);
			if (evalRes.valid) {
				return {
					feedUrl,
					probeStatus: "ready_to_promote",
					embodiedRate: evalRes.embodiedRate,
				};
			}
		} catch {
			// Try next path
		}
	}

	return { feedUrl: null, probeStatus: "no_feed", embodiedRate: 0 };
}

/**
 * Daily Source Discovery Radar:
 * 1. Mines high-scoring (`ai_score >= 74`) articles from aggregator/community streams & external pushes
 *    to surface recurring publishers/domains not yet in `source_registry_state`.
 * 2. Discovers fast-rising Embodied AI / Humanoid / VLA GitHub repositories with active release feeds.
 * 3. Probes up to 3 top pending candidates per daily run for valid RSS/Atom XML endpoints (Option A: awaits admin click).
 */
export async function runSourceDiscoveryRadar(
	db: D1Database,
	now = new Date(),
	opts: { enableNetworkProbe?: boolean } = {},
): Promise<{ discoveredOrUpdated: number; probed: number; readyToPromote: number }> {
	await syncBuiltinSources(db);
	const enableProbe = opts.enableNetworkProbe ?? true;
	const nowIso = now.toISOString();
	const cutoff14d = new Date(now.getTime() - 14 * 86_400_000).toISOString();

	const [regRes, recentHighSignal] = await Promise.all([
		db.prepare("SELECT source_key, source_name, feed_url FROM source_registry_state").all(),
		db
			.prepare(
				`SELECT url, source_name, category, ai_score, title_zh, raw_title
				 FROM news_items
				 WHERE ai_score >= 74 AND published_at >= ?
				 ORDER BY ai_score DESC, published_at DESC
				 LIMIT 200`,
			)
			.bind(cutoff14d)
			.all(),
	]);

	const knownDomains = new Set<string>();
	const knownNames = new Set<string>();
	const knownFeedUrls = new Set<string>();
	for (const f of EMBODIED_NEWS_FEEDS) {
		knownNames.add(f.sourceName.toLowerCase());
		knownFeedUrls.add(f.url.toLowerCase());
		const d = normalizeDomain(f.url);
		if (d && d !== "github.com") knownDomains.add(d);
	}
	for (const r of regRes.results) {
		knownNames.add(String(r.source_name).toLowerCase());
		knownFeedUrls.add(String(r.feed_url).toLowerCase());
		const d = normalizeDomain(String(r.feed_url));
		if (d && d !== "github.com") knownDomains.add(d);
	}

	// Aggregate external domains & publisher names from high-scoring stories
	const grouped = new Map<
		string,
		{
			displayName: string;
			homepageUrl: string;
			detectedFeedUrl: string | null;
			channel: "aggregator" | "github";
			tier: SourceTier;
			category: NewsCategory;
			hits: number;
			scoreSum: number;
			sampleTitle: string;
			sampleUrl: string;
		}
	>();

	for (const r of recentHighSignal.results) {
		const url = String(r.url);
		const sourceName = String(r.source_name).trim();
		const score = Number(r.ai_score ?? 75);
		const cat = ((r.category as NewsCategory) || "industry");
		const title = String(r.title_zh || r.raw_title || "");

		// Case A: GitHub repository link surfaced in news
		const ghMatch = url.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i);
		if (ghMatch) {
			const repo = ghMatch[1].replace(/\.git$/i, "");
			const atomUrl = `https://github.com/${repo}/releases.atom`;
			if (knownFeedUrls.has(atomUrl.toLowerCase())) continue;
			const key = `gh:${repo.toLowerCase()}`;
			const cur = grouped.get(key);
			if (cur) {
				cur.hits++;
				cur.scoreSum += score;
			} else {
				grouped.set(key, {
					displayName: `GitHub · ${repo.split("/")[1] || repo}`,
					homepageUrl: `https://github.com/${repo}`,
					detectedFeedUrl: atomUrl,
					channel: "github",
					tier: "T1_5",
					category: "opensource",
					hits: 1,
					scoreSum: score,
					sampleTitle: title,
					sampleUrl: url,
				});
			}
			continue;
		}

		// Case B: Direct non-aggregator domain URL
		const domain = normalizeDomain(url);
		if (domain && domain !== "github.com") {
			if (knownDomains.has(domain) || knownNames.has(sourceName.toLowerCase())) continue;
			const cur = grouped.get(domain);
			if (cur) {
				cur.hits++;
				cur.scoreSum += score;
			} else {
				grouped.set(domain, {
					displayName: sourceName && !sourceName.includes("快讯") ? sourceName : domain,
					homepageUrl: `https://${domain}`,
					detectedFeedUrl: null,
					channel: "aggregator",
					tier: "T2",
					category: cat,
					hits: 1,
					scoreSum: score,
					sampleTitle: title,
					sampleUrl: url,
				});
			}
			continue;
		}

		// Case C: Google News wrapper URL where `<source>` gave us a recurring reputable publisher name
		if (url.includes("news.google.com") && sourceName && !knownNames.has(sourceName.toLowerCase())) {
			const key = `pub:${sourceName.toLowerCase().replace(/\s+/g, "-")}`;
			const cur = grouped.get(key);
			if (cur) {
				cur.hits++;
				cur.scoreSum += score;
			} else {
				grouped.set(key, {
					displayName: sourceName,
					homepageUrl: url,
					detectedFeedUrl: null,
					channel: "aggregator",
					tier: "T2",
					category: cat,
					hits: 1,
					scoreSum: score,
					sampleTitle: title,
					sampleUrl: url,
				});
			}
		}
	}

	// Also query GitHub API for newly active high-star embodied-AI repos (lightweight single request)
	if (enableProbe) {
		try {
			const ghSearchUrl =
				"https://api.github.com/search/repositories?q=(embodied-ai+OR+humanoid+OR+lerobot+OR+vla)+stars:>400&sort=updated&order=desc&per_page=8";
			const res = await fetch(ghSearchUrl, {
				headers: {
					"User-Agent": "headfirst.tech/2.0 (+https://headfirst.tech)",
					Accept: "application/vnd.github+json",
				},
				signal: AbortSignal.timeout(5_000),
			});
			if (res.ok) {
				const data = (await res.json()) as {
					items?: Array<{ full_name?: string; html_url?: string; description?: string; stargazers_count?: number }>;
				};
				for (const repo of data.items ?? []) {
					if (!repo.full_name || !repo.html_url) continue;
					const atomUrl = `https://github.com/${repo.full_name}/releases.atom`;
					if (knownFeedUrls.has(atomUrl.toLowerCase())) continue;
					const key = `gh:${repo.full_name.toLowerCase()}`;
					if (!grouped.has(key)) {
						grouped.set(key, {
							displayName: `GitHub · ${repo.full_name.split("/")[1] || repo.full_name}`,
							homepageUrl: repo.html_url,
							detectedFeedUrl: atomUrl,
							channel: "github",
							tier: "T1_5",
							category: "opensource",
							hits: 2,
							scoreSum: 156,
							sampleTitle: `${repo.full_name} (★${repo.stargazers_count ?? 0}): ${(repo.description ?? "").slice(0, 90)}`,
							sampleUrl: repo.html_url,
						});
					}
				}
			}
		} catch {
			// Optional enrichment; never fail radar
		}
	}

	const upserts: D1PreparedStatement[] = [];
	for (const [key, g] of grouped) {
		// Require >= 2 high-score appearances for aggregator publishers/domains so one-off flukes don't clutter /admin
		if (g.channel === "aggregator" && g.hits < 2) continue;
		const avgScore = Math.round((g.scoreSum / g.hits) * 10) / 10;
		const initialProbeStatus = g.detectedFeedUrl ? "ready_to_promote" : "pending";
		upserts.push(
			db
				.prepare(
					`INSERT INTO source_candidates (
						candidate_key, display_name, homepage_url, detected_feed_url,
						discovery_channel, suggested_tier, suggested_category,
						hit_count, avg_ai_score, sample_title, sample_url,
						probe_status, probe_embodied_rate, status, first_seen_at, last_seen_at
					) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
					ON CONFLICT(candidate_key) DO UPDATE SET
						hit_count = MAX(source_candidates.hit_count, excluded.hit_count),
						avg_ai_score = excluded.avg_ai_score,
						sample_title = COALESCE(excluded.sample_title, source_candidates.sample_title),
						sample_url = COALESCE(excluded.sample_url, source_candidates.sample_url),
						detected_feed_url = COALESCE(source_candidates.detected_feed_url, excluded.detected_feed_url),
						last_seen_at = excluded.last_seen_at`,
				)
				.bind(
					key,
					g.displayName,
					g.homepageUrl,
					g.detectedFeedUrl,
					g.channel,
					g.tier,
					g.category,
					g.hits,
					avgScore,
					g.sampleTitle.slice(0, 180),
					g.sampleUrl,
					initialProbeStatus,
					g.detectedFeedUrl ? 1.0 : 0,
					nowIso,
					nowIso,
				),
		);
	}
	if (upserts.length > 0) {
		await db.batch(upserts);
	}

	// Probe up to 3 unprobed domain candidates per run
	let probed = 0;
	if (enableProbe) {
		const { results: toProbe } = await db
			.prepare(
				`SELECT candidate_key, homepage_url FROM source_candidates
				 WHERE status = 'pending' AND probe_status = 'pending' AND candidate_key NOT LIKE 'pub:%'
				 ORDER BY hit_count DESC, avg_ai_score DESC
				 LIMIT 3`,
			)
			.all();

		for (const r of toProbe) {
			const cKey = String(r.candidate_key);
			const home = String(r.homepage_url);
			const probe = await probeCandidateFeed(home);
			probed++;
			await db
				.prepare(
					`UPDATE source_candidates
					 SET detected_feed_url = COALESCE(?, detected_feed_url),
					     probe_status = ?,
					     probe_embodied_rate = ?
					 WHERE candidate_key = ?`,
				)
				.bind(probe.feedUrl, probe.probeStatus, probe.embodiedRate, cKey)
				.run();
		}
	}

	const readyRow = await db
		.prepare(
			"SELECT COUNT(*) AS n FROM source_candidates WHERE status = 'pending' AND probe_status = 'ready_to_promote'",
		)
		.first();

	return {
		discoveredOrUpdated: upserts.length,
		probed,
		readyToPromote: Number(readyRow?.n ?? 0),
	};
}

export async function listSourceCandidates(
	db: D1Database,
	status: "pending" | "promoted" | "dismissed" | "all" = "pending",
): Promise<SourceCandidateRow[]> {
	const sql =
		status === "all"
			? "SELECT * FROM source_candidates ORDER BY hit_count DESC, avg_ai_score DESC LIMIT 60"
			: "SELECT * FROM source_candidates WHERE status = ? ORDER BY CASE probe_status WHEN 'ready_to_promote' THEN 0 ELSE 1 END, hit_count DESC, avg_ai_score DESC LIMIT 60";
	const stmt = status === "all" ? db.prepare(sql) : db.prepare(sql).bind(status);
	const { results } = await stmt.all();
	return results.map((r) => rowToCandidate(r as Record<string, unknown>));
}

/**
 * Option A Human-in-the-Loop Promotion:
 * Promotes a radar candidate (with admin-verified HTTPS feed URL) directly into
 * `source_registry_state` with `is_dynamic = 1` — live immediately on the next hourly cron with zero redeploy!
 */
export async function promoteSourceCandidate(
	db: D1Database,
	candidateKey: string,
	override: {
		feedUrl?: string;
		displayName?: string;
		tier?: SourceTier;
		category?: NewsCategory;
		requireKeyword?: boolean;
	} = {},
): Promise<{ ok: boolean; error?: string; sourceKey?: string }> {
	const raw = await db
		.prepare("SELECT * FROM source_candidates WHERE candidate_key = ?")
		.bind(candidateKey)
		.first();
	if (!raw) return { ok: false, error: "Candidate not found" };
	const cand = rowToCandidate(raw as Record<string, unknown>);

	const feedUrl = (override.feedUrl?.trim() || cand.detectedFeedUrl || "").trim();
	if (!feedUrl || !isSafePublicHttpsUrl(feedUrl)) {
		return { ok: false, error: "A valid public https:// RSS/Atom feed URL is required to promote" };
	}

	const tier = override.tier ?? cand.suggestedTier;
	const category = override.category ?? cand.suggestedCategory;
	const displayName = (override.displayName?.trim() || cand.displayName).slice(0, 60);
	const requireKeyword =
		override.requireKeyword ?? (!feedUrl.endsWith("releases.atom") && cand.probeEmbodiedRate < 0.55);
	const slug = candidateKey
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 40);
	const sourceKey = `dyn-${slug}`;
	const now = new Date().toISOString();

	await db.batch([
		db
			.prepare(
				`INSERT INTO source_registry_state (
					source_key, source_name, feed_url, source_tier, default_category,
					require_keyword, use_item_source, fetch_limit, is_dynamic,
					status, quality_score, threshold_delta, updated_at
				) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1, 'active', ?, 0, ?)
				ON CONFLICT(source_key) DO UPDATE SET
					source_name = excluded.source_name,
					feed_url = excluded.feed_url,
					source_tier = excluded.source_tier,
					default_category = excluded.default_category,
					require_keyword = excluded.require_keyword,
					status = 'active',
					updated_at = excluded.updated_at`,
			)
			.bind(
				sourceKey,
				displayName,
				feedUrl,
				tier,
				category,
				requireKeyword ? 1 : 0,
				feedUrl.endsWith("releases.atom") ? 2 : 4,
				TIER_PRIOR_MEAN[tier],
				now,
			),
		db
			.prepare("UPDATE source_candidates SET status = 'promoted', detected_feed_url = ? WHERE candidate_key = ?")
			.bind(feedUrl, candidateKey),
	]);

	return { ok: true, sourceKey };
}

export async function dismissSourceCandidate(db: D1Database, candidateKey: string): Promise<boolean> {
	const res = await db
		.prepare("UPDATE source_candidates SET status = 'dismissed' WHERE candidate_key = ?")
		.bind(candidateKey)
		.run();
	return (res.meta?.changes ?? 0) > 0;
}
