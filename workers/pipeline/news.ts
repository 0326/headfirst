import {
	computeFeatured,
	computeStoryHeat,
	type ExternalNewsPushItem,
	type NewsItem,
} from "../../shared/schema";
import {
	applyNewsEnrichment,
	listRecentStoryCandidates,
	listUnenrichedNews,
	prepareNewsUpsert,
} from "../db";
import type { LlmEnv } from "../llm";
import { analyzeNewsItem } from "../llm/prompts";
import { canonicalizeNewsUrl, hashNewsUrl, normalizeImageUrl } from "../sources/news";
import { getSourceTuningMap } from "./tuner";

export interface NewsEnrichSummary {
	processed: number;
	featured: number;
	clustered: number;
	failed: number;
}

/**
 * Lightweight og:image / twitter:image lookup for featured articles whose RSS
 * entry did not include a cover image. Reads only the first ~32 KB of HTML
 * with a strict timeout so enrichment stays fast inside Workers.
 */
export async function fetchOgImage(articleUrl: string): Promise<string | null> {
	try {
		const parsed = new URL(articleUrl);
		if (parsed.hostname === "news.google.com") return null;
		const res = await fetch(articleUrl, {
			headers: {
				"User-Agent": "headfirst.tech/0.1 (+https://headfirst.tech)",
				Accept: "text/html,application/xhtml+xml",
			},
			redirect: "follow",
			signal: AbortSignal.timeout(3_000),
		});
		if (!res.ok) return null;
		const ct = res.headers.get("content-type") ?? "";
		if (!ct.toLowerCase().includes("text/html")) return null;

		const reader = res.body?.getReader();
		let headHtml = "";
		if (reader) {
			const decoder = new TextDecoder();
			while (headHtml.length < 32_768) {
				const { done, value } = await reader.read();
				if (done) break;
				headHtml += decoder.decode(value, { stream: true });
				if (headHtml.includes("</head>")) break;
			}
			reader.cancel().catch(() => {});
		} else {
			headHtml = (await res.text()).slice(0, 32_768);
		}

		const patterns = [
			/<meta[^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["'][^>]+content=["']([^"']+)["']/i,
			/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["']/i,
		];
		for (const re of patterns) {
			const m = headHtml.match(re);
			if (m?.[1]) {
				const resolved = normalizeImageUrl(m[1], res.url || articleUrl);
				if (resolved) return resolved;
			}
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * Process unenriched news items in D1 with DeepSeek (primary) / Gemini (fallback):
 * - Prioritizes higher-quality sources first so daily LLM budget goes to high-signal feeds
 * - Scores 0-100 objectively (`aiScore` is NEVER mutated by source penalties)
 * - Applies source-specific Bayesian `thresholdDelta` when deciding `isFeatured`
 * - Clusters against recent active stories so multi-source coverage rolls up
 * - Resolves real source og:image for featured stories that lacked an RSS image
 */
export async function enrichPendingNews(
	env: LlmEnv,
	limit = 10,
): Promise<NewsEnrichSummary> {
	const [rawPending, tuningMap] = await Promise.all([
		listUnenrichedNews(env.DB, Math.min(limit * 2, 48)),
		getSourceTuningMap(env.DB),
	]);
	const summary: NewsEnrichSummary = {
		processed: 0,
		featured: 0,
		clustered: 0,
		failed: 0,
	};
	if (rawPending.length === 0) return summary;

	// Sort within tier priority by learned Bayesian qualityScore so scarce LLM budget serves best sources first
	const pending = [...rawPending]
		.sort((a, b) => {
			const tierOrder = (t: string) => (t === "T1" ? 3 : t === "T1_5" ? 2 : 1);
			const td = tierOrder(b.sourceTier) - tierOrder(a.sourceTier);
			if (td !== 0) return td;
			const qa = tuningMap.get(a.sourceKey)?.qualityScore ?? 68;
			const qb = tuningMap.get(b.sourceKey)?.qualityScore ?? 68;
			if (qb !== qa) return qb - qa;
			return b.publishedAt.localeCompare(a.publishedAt);
		})
		.slice(0, limit);

	const candidates = await listRecentStoryCandidates(env.DB, 72);
	const candidateKeys = new Set(candidates.map((c) => c.storyKey));

	for (const item of pending) {
		if (!item.id) continue;
		try {
			const analysis = await analyzeNewsItem(
				env,
				{
					sourceName: item.sourceName,
					sourceTier: item.sourceTier,
					rawTitle: item.rawTitle,
					rawBody: item.rawBody,
					url: item.url,
				},
				candidates,
			);
			if (!analysis) {
				summary.failed++;
				continue;
			}

			const score = analysis.relevant ? analysis.score : Math.min(analysis.score, 25);
			const delta = tuningMap.get(item.sourceKey)?.thresholdDelta ?? 0;
			const isFeatured = analysis.relevant && computeFeatured(item.sourceTier, score, delta);
			const llmMatched =
				analysis.matchedStoryKey && candidateKeys.has(analysis.matchedStoryKey)
					? analysis.matchedStoryKey
					: null;
			const matched =
				llmMatched ??
				findDeterministicStoryMatch(analysis.titleZh, analysis.entities, candidates);
			const storyKey = matched ?? makeStoryKey(analysis.entities, analysis.titleZh, item.urlHash);
			if (matched) summary.clustered++;

			const heatScore = computeStoryHeat({
				distinctSources: matched ? 2 : 1,
				t1Count: item.sourceTier === "T1" ? 1 : 0,
				maxScore: score,
				latestPublishedAt: item.publishedAt,
			});

			const resolvedImage =
				item.imageUrl ?? (isFeatured ? await fetchOgImage(item.url) : null);

			await applyNewsEnrichment(env.DB, item.id, {
				category: analysis.category,
				imageUrl: resolvedImage,
				titleZh: analysis.titleZh.trim(),
				summaryZh: analysis.summaryZh.trim(),
				reasonZh: analysis.reasonZh.trim(),
				titleEn: analysis.titleEn?.trim() || null,
				summaryEn: analysis.summaryEn?.trim() || null,
				tags: analysis.tags,
				entities: analysis.entities,
				aiScore: score,
				isFeatured,
				storyKey,
				heatScore,
				enrichedAt: new Date().toISOString(),
			});

			if (!matched && analysis.relevant && score >= 55) {
				candidates.unshift({
					storyKey,
					title: analysis.titleZh.trim(),
					entities: analysis.entities,
				});
				candidateKeys.add(storyKey);
			}

			summary.processed++;
			if (isFeatured) summary.featured++;
		} catch (err) {
			console.warn("news enrichment failed", item.id, item.url, err);
			summary.failed++;
		}
	}

	return summary;
}

/**
 * Ingest news items pushed from external collectors (WeChat OA, X/Twitter,
 * RSSHub, n8n, or manual admin input).
 */
export async function ingestExternalNewsItems(
	env: LlmEnv,
	rawItems: ExternalNewsPushItem[],
	opts: { enrich?: boolean } = {},
): Promise<{ accepted: number; enrichSummary?: NewsEnrichSummary }> {
	const now = new Date().toISOString();
	const statements: D1PreparedStatement[] = [];

	for (const raw of rawItems) {
		const canonicalUrl = canonicalizeNewsUrl(raw.url);
		const urlHash = hashNewsUrl(canonicalUrl);
		const publishedAt =
			raw.publishedAt && Number.isFinite(Date.parse(raw.publishedAt))
				? new Date(raw.publishedAt).toISOString()
				: now;
		const preEnriched = Boolean(raw.titleZh && raw.summaryZh);
		const aiScore = raw.aiScore ?? null;
		const isFeatured =
			raw.isFeatured ?? (aiScore != null ? computeFeatured(raw.sourceTier, aiScore) : false);
		const item: NewsItem = {
			urlHash,
			url: canonicalUrl,
			sourceKey: raw.sourceKey,
			sourceName: raw.sourceName,
			sourceTier: raw.sourceTier,
			category: raw.category ?? "industry",
			rawTitle: raw.title,
			rawBody: raw.body ?? null,
			imageUrl: normalizeImageUrl(raw.imageUrl, canonicalUrl),
			titleZh: raw.titleZh ?? null,
			summaryZh: raw.summaryZh ?? null,
			reasonZh: raw.reasonZh ?? null,
			titleEn: raw.title,
			summaryEn: raw.body ? (raw.body.length > 260 ? `${raw.body.slice(0, 257)}…` : raw.body) : null,
			tags: raw.tags ?? [],
			entities: raw.entities ?? [],
			aiScore,
			isFeatured,
			storyKey: preEnriched ? makeStoryKey(raw.entities ?? [], raw.titleZh ?? raw.title, urlHash) : null,
			heatScore: aiScore != null
				? computeStoryHeat({
						distinctSources: 1,
						t1Count: raw.sourceTier === "T1" ? 1 : 0,
						maxScore: aiScore,
						latestPublishedAt: publishedAt,
					})
				: 0,
			publishedAt,
			fetchedAt: now,
			enrichedAt: preEnriched ? now : null,
			manualOverride: preEnriched && raw.isFeatured !== undefined,
		};
		statements.push(prepareNewsUpsert(env.DB, item));
	}

	if (statements.length > 0) {
		await env.DB.batch(statements);
	}

	const enrichSummary = opts.enrich
		? await enrichPendingNews(env, Math.min(rawItems.length, 10))
		: undefined;
	return { accepted: statements.length, enrichSummary };
}

function makeStoryKey(entities: string[], title: string, fallbackHash: string): string {
	const slugParts = entities
		.slice(0, 2)
		.map((e) => e.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-").replace(/^-+|-+$/g, ""))
		.filter(Boolean);
	const day = new Date().toISOString().slice(0, 10);
	const tail = fallbackHash.replace(/^u_/, "").slice(0, 8);
	const prefix = slugParts.length ? slugParts.join("-") : title.slice(0, 8).replace(/\s+/g, "-");
	return `st-${day}-${prefix}-${tail}`.slice(0, 64);
}

/**
 * Deterministic fallback event matcher: matches a new article to an active
 * story when they share at least one canonical entity AND strong keyword overlap.
 */
export function findDeterministicStoryMatch(
	title: string,
	entities: string[],
	candidates: Array<{ storyKey: string; title: string; entities: string[] }>,
): string | null {
	const entSet = new Set(entities.map((e) => e.trim().toLowerCase()).filter((e) => e.length >= 2));
	const tokens = extractTokens(title);
	if (tokens.size < 2) return null;

	let bestKey: string | null = null;
	let bestScore = 0;

	for (const cand of candidates) {
		const candEnts = cand.entities.map((e) => e.trim().toLowerCase());
		const sharedEnts = candEnts.filter((e) => entSet.has(e)).length;
		const candTokens = extractTokens(cand.title);
		let overlap = 0;
		for (const tok of tokens) {
			if (candTokens.has(tok)) overlap++;
		}
		const union = tokens.size + candTokens.size - overlap;
		const jaccard = union > 0 ? overlap / union : 0;
		const score = jaccard + sharedEnts * 0.25;
		if ((sharedEnts >= 1 && jaccard >= 0.28) || jaccard >= 0.55) {
			if (score > bestScore) {
				bestScore = score;
				bestKey = cand.storyKey;
			}
		}
	}
	return bestKey;
}

function extractTokens(text: string): Set<string> {
	const cleaned = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
	const out = new Set<string>();
	for (const word of cleaned.split(/\s+/)) {
		if (!word) continue;
		if (/^[\u4e00-\u9fa5]+$/.test(word)) {
			// Emit Chinese bigrams for robust cross-headline matching.
			for (let i = 0; i < word.length - 1; i++) {
				out.add(word.slice(i, i + 2));
			}
		} else if (word.length >= 2) {
			out.add(word);
		}
	}
	return out;
}
