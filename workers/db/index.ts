import {
	computeFeatured,
	computeStoryHeat,
	type Dataset,
	type EventItem,
	type HotStory,
	type IssueReport,
	type LeaderboardEntry,
	type Model,
	type NewsCategory,
	type NewsItem,
	type NewsItemWithRelated,
	type Paper,
	type Provenance,
	type SourceTier,
} from "../../shared/schema";

/**
 * Thin typed query layer over D1. Loaders call these; the ingestion pipeline
 * calls the upserts. All reads return camelCase domain objects (shared/schema).
 */

export async function listDatasets(
	db: D1Database,
	opts: { limit?: number; robotType?: string } = {},
): Promise<Dataset[]> {
	const limit = Math.min(opts.limit ?? 100, 500);
	const stmt = opts.robotType
		? db
				.prepare(
					"SELECT * FROM datasets WHERE robot_type = ? ORDER BY downloads DESC LIMIT ?",
				)
				.bind(opts.robotType, limit)
		: db
				.prepare("SELECT * FROM datasets ORDER BY downloads DESC LIMIT ?")
				.bind(limit);
	const { results } = await stmt.all();
	return results.map(rowToDataset);
}

export async function listPapers(
	db: D1Database,
	opts: { limit?: number } = {},
): Promise<Paper[]> {
	const limit = Math.min(opts.limit ?? 50, 200);
	const { results } = await db
		.prepare("SELECT * FROM papers ORDER BY published_at DESC LIMIT ?")
		.bind(limit)
		.all();
	return results.map(rowToPaper);
}

export async function listModels(db: D1Database): Promise<Model[]> {
	const { results } = await db
		.prepare("SELECT * FROM models ORDER BY updated_at DESC")
		.all();
	return results.map(rowToModel);
}

export async function getModel(
	db: D1Database,
	slug: string,
): Promise<Model | null> {
	const row = await db
		.prepare("SELECT * FROM models WHERE slug = ?")
		.bind(slug)
		.first();
	return row ? rowToModel(row as Record<string, unknown>) : null;
}

export async function listEvents(
	db: D1Database,
	limit = 20,
): Promise<EventItem[]> {
	const { results } = await db
		.prepare(`SELECT * FROM events
			ORDER BY CASE kind WHEN 'news' THEN 5 WHEN 'funding' THEN 5 WHEN 'release' THEN 4 WHEN 'star' THEN 2 ELSE 1 END
			* exp(-((julianday('now') - julianday(occurred_at)) * 0.35)) DESC, occurred_at DESC LIMIT ?`)
		.bind(limit)
		.all();
	const seen = new Set<string>();
	return results.map((r) => ({
		kind: r.kind as EventItem["kind"],
		title: r.title as string,
		body: (r.body as string) ?? null,
		sourceKey: r.source_key as string,
		url: (r.url as string) ?? null,
		occurredAt: r.occurred_at as string,
	})).filter((event) => {
		const key = event.url ?? event.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

export interface LeaderboardRow extends LeaderboardEntry {
	benchmarkKind: "real" | "sim";
	benchmarkName: string;
	modelName: string;
}

// Canonical slugs adopted by the RoboArena adapter. Keep the old detail URLs
// readable; only hide their superseded rows from current leaderboard views.
const ROBOARENA_LEGACY_SLUGS = new Map([
	["roboarena-dreaming-zebra", "dreamzero"],
	["roboarena-cosmos3-nano-policy", "cosmos3-nano-policy"],
]);

function isVerifiedRoboArenaElo(row: LeaderboardRow): boolean {
	return row.benchmarkKey === "roboarena" && row.metric === "elo"
		&& row.provenance.sourceKey === "roboarena" && row.provenance.verified;
}

function hideSupersededRoboArenaRows(rows: LeaderboardRow[]): LeaderboardRow[] {
	const timestamps = new Map<string, number>();
	for (const row of rows) {
		if (!isVerifiedRoboArenaElo(row)) continue;
		const time = Date.parse(row.evaluatedAt);
		if (Number.isFinite(time) && time >= (timestamps.get(row.modelSlug) ?? -Infinity)) {
			timestamps.set(row.modelSlug, time);
		}
	}
	return rows.filter((row) => {
		const canonical = ROBOARENA_LEGACY_SLUGS.get(row.modelSlug);
		if (!canonical || !isVerifiedRoboArenaElo(row)) return true;
		const canonicalTime = timestamps.get(canonical);
		return canonicalTime === undefined || !(canonicalTime >= Date.parse(row.evaluatedAt));
	});
}

export async function listLeaderboard(
	db: D1Database,
	opts: { kind?: "real" | "sim"; modelSlug?: string } = {},
): Promise<LeaderboardRow[]> {
	const base = `
		SELECT le.*, b.kind AS benchmark_kind, b.name AS benchmark_name,
		       b.comparability_notes AS comparability_notes,
		       m.name AS model_name,
		       p.url AS prov_url, p.verbatim_excerpt AS prov_excerpt, p.snapshot_key AS prov_snapshot,
		       p.fetched_at AS prov_fetched, p.confidence AS prov_confidence,
		       p.source_key AS prov_source, p.verified AS prov_verified
		FROM leaderboard_entries le
		JOIN benchmarks b ON b.key = le.benchmark_key
		LEFT JOIN models m ON m.slug = le.model_slug
		JOIN provenance p ON p.id = le.provenance_id`;
	const where: string[] = [];
	const values: string[] = [];
	if (opts.kind) {
		where.push("b.kind = ?");
		values.push(opts.kind);
	}
	if (opts.modelSlug) {
		where.push("le.model_slug = ?");
		values.push(opts.modelSlug);
	}
	const stmt = db.prepare(`${base}${where.length ? ` WHERE ${where.join(" AND ")}` : ""}
		ORDER BY b.kind, b.key, le.rank IS NULL, le.rank, COALESCE(le.success_rate, le.score) DESC, le.model_slug`)
		.bind(...values);
	const { results } = await stmt.all();
	const rows: LeaderboardRow[] = results.map((r) => ({
		benchmarkKey: r.benchmark_key as string,
		modelSlug: r.model_slug as string,
		metric: r.metric as string,
		score: (r.score as number) ?? null,
		successRate: (r.success_rate as number) ?? null,
		rank: (r.rank as number) ?? null,
		evaluatedAt: r.evaluated_at as string,
		comparabilityFlag: (r.comparability_flag as string) ?? null,
		benchmarkKind: r.benchmark_kind as "real" | "sim",
		benchmarkName: r.benchmark_name as string,
		modelName: (r.model_name as string) ?? (r.model_slug as string),
		provenance: {
			sourceKey: r.prov_source as string,
			url: r.prov_url as string,
			snapshotKey: (r.prov_snapshot as string | null) ?? undefined,
			fetchedAt: r.prov_fetched as string,
			verbatimExcerpt: r.prov_excerpt as string,
			confidence: r.prov_confidence as number,
			verified: Boolean(r.prov_verified),
		},
	}));
	return opts.modelSlug ? rows : hideSupersededRoboArenaRows(rows);
}

export async function listLeaderboardForModel(
	db: D1Database,
	modelSlug: string,
): Promise<LeaderboardRow[]> {
	return listLeaderboard(db, { modelSlug });
}

export async function countAll(db: D1Database): Promise<{
	datasets: number;
	models: number;
	papers: number;
	benchmarks: number;
	lastUpdated: string | null;
}> {
	const [d, m, p, b, lu] = await db.batch<Record<string, unknown>>([
		db.prepare("SELECT COUNT(*) AS n FROM datasets"),
		db.prepare("SELECT COUNT(*) AS n FROM models"),
		db.prepare("SELECT COUNT(*) AS n FROM papers"),
		db.prepare("SELECT COUNT(*) AS n FROM benchmarks"),
		db.prepare("SELECT MAX(fetched_at) AS t FROM provenance"),
	]);
	return {
		datasets: (d.results[0]?.n as number) ?? 0,
		models: (m.results[0]?.n as number) ?? 0,
		papers: (p.results[0]?.n as number) ?? 0,
		benchmarks: (b.results[0]?.n as number) ?? 0,
		lastUpdated: (lu.results[0]?.t as string) ?? null,
	};
}

export async function countOpenIssueReports(db: D1Database): Promise<number> {
	const row = await db
		.prepare("SELECT COUNT(*) AS n FROM issue_reports WHERE resolved = 0")
		.first();
	return (row?.n as number) ?? 0;
}

export async function listIssueReports(
	db: D1Database,
	opts: { status?: "open" | "resolved" | "all"; limit?: number } = {},
): Promise<IssueReport[]> {
	const status = opts.status ?? "open";
	const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
	const where =
		status === "open"
			? "WHERE resolved = 0"
			: status === "resolved"
				? "WHERE resolved = 1"
				: "";
	const { results } = await db
		.prepare(`SELECT * FROM issue_reports ${where} ORDER BY created_at DESC, id DESC LIMIT ?`)
		.bind(limit)
		.all();
	return results.map(rowToIssueReport);
}

export async function setIssueReportResolved(
	db: D1Database,
	id: number,
	resolved: boolean,
): Promise<IssueReport | null> {
	const row = await db
		.prepare("UPDATE issue_reports SET resolved = ? WHERE id = ? RETURNING *")
		.bind(resolved ? 1 : 0, id)
		.first();
	return row ? rowToIssueReport(row as Record<string, unknown>) : null;
}

// ---- upserts (used by the ingestion pipeline) ----

export function prepareDatasetUpsert(db: D1Database, d: Dataset): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO datasets (hub_id, name, robot_type, fps, cameras, episodes, downloads, license, source_key, updated_at, preview_key, metadata_json)
			 VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
			 ON CONFLICT(hub_id) DO UPDATE SET
			   name=excluded.name, robot_type=COALESCE(excluded.robot_type, datasets.robot_type),
			   fps=COALESCE(excluded.fps, datasets.fps), cameras=COALESCE(excluded.cameras, datasets.cameras),
			   episodes=COALESCE(excluded.episodes, datasets.episodes), downloads=excluded.downloads,
			   license=COALESCE(excluded.license, datasets.license), updated_at=excluded.updated_at,
			   preview_key=COALESCE(excluded.preview_key, datasets.preview_key),
			   metadata_json=COALESCE(excluded.metadata_json, datasets.metadata_json)`,
		)
		.bind(
			d.hubId,
			d.name,
			d.robotType,
			d.fps,
			d.cameras,
			d.episodes,
			d.downloads,
			d.license,
			d.sourceKey,
			d.updatedAt,
			d.previewKey,
			d.metadata ? JSON.stringify(d.metadata) : null,
		);
}

export function preparePaperUpsert(db: D1Database, p: Paper): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO papers (arxiv_id, title, abstract, summary_two_sentence, embodiment, tasks_json, benchmarks_json, published_at, classified_at)
			 VALUES (?,?,?,?,?,?,?,?,?)
			 ON CONFLICT(arxiv_id) DO UPDATE SET
			   title=excluded.title, abstract=excluded.abstract,
			   summary_two_sentence=excluded.summary_two_sentence, embodiment=excluded.embodiment,
			   tasks_json=excluded.tasks_json, benchmarks_json=excluded.benchmarks_json,
			   classified_at=excluded.classified_at
			 WHERE excluded.classified_at IS NOT NULL OR papers.classified_at IS NULL
			    OR papers.title != excluded.title OR papers.abstract != excluded.abstract`,
		)
		.bind(
			p.arxivId,
			p.title,
			p.abstract,
			p.summaryTwoSentence,
			p.embodiment,
			JSON.stringify(p.tasks),
			JSON.stringify(p.benchmarks),
			p.publishedAt,
			p.classifiedAt,
		);
}

export function prepareModelUpsert(db: D1Database, m: Model): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO models (slug, name, family, org, paper_arxiv_id, specs_json, updated_at)
			 VALUES (?,?,?,?,?,?,?)
			 ON CONFLICT(slug) DO UPDATE SET
			   name=excluded.name,
			   family=COALESCE(excluded.family, models.family),
			   org=COALESCE(excluded.org, models.org),
			   paper_arxiv_id=COALESCE(excluded.paper_arxiv_id, models.paper_arxiv_id),
			   specs_json=CASE
			     WHEN json_valid(models.specs_json) AND json_valid(excluded.specs_json)
			       THEN json_patch(models.specs_json, excluded.specs_json)
			     ELSE excluded.specs_json
			   END,
			   updated_at=MAX(models.updated_at, excluded.updated_at)`,
		)
		.bind(
			m.slug,
			m.name,
			m.family,
			m.org,
			m.paperArxivId,
			JSON.stringify(m.specs),
			m.updatedAt,
		);
}

function prepareProvenanceInsert(
	db: D1Database,
	p: Provenance,
): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO provenance (source_key, url, snapshot_key, fetched_at, verbatim_excerpt, confidence, verified)
			 VALUES (?,?,?,?,?,?,?)`,
		)
		.bind(
			p.sourceKey,
			p.url,
			p.snapshotKey ?? null,
			p.fetchedAt,
			p.verbatimExcerpt,
			p.confidence,
			p.verified ? 1 : 0,
		);
}

export function prepareLeaderboardUpsert(
	db: D1Database,
	e: LeaderboardEntry,
): D1PreparedStatement[] {
	const entry = db
		.prepare(
			`INSERT INTO leaderboard_entries (benchmark_key, model_slug, metric, score, success_rate, rank, evaluated_at, provenance_id, verified, comparability_flag)
			 VALUES (?,?,?,?,?,?,?,last_insert_rowid(),?,?)
			 ON CONFLICT(benchmark_key, model_slug, metric) DO UPDATE SET
			   score=excluded.score, success_rate=excluded.success_rate, rank=excluded.rank,
			   evaluated_at=excluded.evaluated_at, provenance_id=excluded.provenance_id,
			   verified=excluded.verified, comparability_flag=excluded.comparability_flag
			 WHERE excluded.verified >= leaderboard_entries.verified`,
		)
		.bind(
			e.benchmarkKey,
			e.modelSlug,
			e.metric,
			e.score,
			e.successRate,
			e.rank,
			e.evaluatedAt,
			e.provenance.verified ? 1 : 0,
			e.comparabilityFlag,
		);
	return [prepareProvenanceInsert(db, e.provenance), entry];
}

export function prepareBenchmarkUpsert(
	db: D1Database,
	b: { key: string; name: string; kind: string; comparabilityNotes: string | null },
): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO benchmarks (key, name, kind, comparability_notes) VALUES (?,?,?,?)
			 ON CONFLICT(key) DO UPDATE SET name=excluded.name, kind=excluded.kind, comparability_notes=excluded.comparability_notes`,
		)
		.bind(b.key, b.name, b.kind, b.comparabilityNotes);
}

export async function upsertBenchmark(
	db: D1Database,
	b: { key: string; name: string; kind: string; comparabilityNotes: string | null },
): Promise<void> {
	await prepareBenchmarkUpsert(db, b).run();
}

export function prepareEventInsert(db: D1Database, e: EventItem): D1PreparedStatement {
	const duplicateWhere = e.url
		? "kind = ? AND source_key = ? AND url IS ? AND title = ?"
		: "kind = ? AND source_key = ? AND url IS ? AND occurred_at = ? AND title = ?";
	const duplicateArgs = e.url
		? [e.kind, e.sourceKey, e.url, e.title]
		: [e.kind, e.sourceKey, e.url, e.occurredAt, e.title];
	return db
		.prepare(
			`INSERT INTO events (kind, title, body, source_key, url, occurred_at) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (
				SELECT 1 FROM events WHERE ${duplicateWhere}
			)`,
		)
		.bind(e.kind, e.title, e.body, e.sourceKey, e.url, e.occurredAt, ...duplicateArgs);
}

// ---- row mappers ----

function rowToDataset(r: Record<string, unknown>): Dataset {
	return {
		hubId: r.hub_id as string,
		name: r.name as string,
		robotType: (r.robot_type as string) ?? null,
		fps: (r.fps as number) ?? null,
		cameras: (r.cameras as number) ?? null,
		episodes: (r.episodes as number) ?? null,
		downloads: (r.downloads as number) ?? null,
		license: (r.license as string) ?? null,
		sourceKey: r.source_key as string,
		updatedAt: r.updated_at as string,
		previewKey: (r.preview_key as string) ?? null,
		metadata: r.metadata_json ? (JSON.parse(r.metadata_json as string) as Dataset["metadata"]) : undefined,
	};
}

function rowToPaper(r: Record<string, unknown>): Paper {
	return {
		arxivId: r.arxiv_id as string,
		title: r.title as string,
		abstract: r.abstract as string,
		summaryTwoSentence: (r.summary_two_sentence as string) ?? null,
		embodiment: (r.embodiment as string) ?? null,
		tasks: JSON.parse((r.tasks_json as string) ?? "[]"),
		benchmarks: JSON.parse((r.benchmarks_json as string) ?? "[]"),
		publishedAt: r.published_at as string,
		classifiedAt: (r.classified_at as string) ?? null,
	};
}

function rowToModel(r: Record<string, unknown>): Model {
	return {
		slug: r.slug as string,
		name: r.name as string,
		family: (r.family as string) ?? null,
		org: (r.org as string) ?? null,
		paperArxivId: (r.paper_arxiv_id as string) ?? null,
		specs: JSON.parse((r.specs_json as string) ?? "{}"),
		updatedAt: r.updated_at as string,
	};
}

function rowToIssueReport(r: Record<string, unknown>): IssueReport {
	return {
		id: r.id as number,
		entityType: r.entity_type as string,
		entityRef: r.entity_ref as string,
		message: r.message as string,
		reporter: (r.reporter as string) ?? null,
		createdAt: r.created_at as string,
		resolved: Boolean(r.resolved),
	};
}

// ---- Embodied AI news hub (头号前沿) ----

function rowToNewsItem(r: Record<string, unknown>): NewsItem {
	return {
		id: r.id as number,
		urlHash: r.url_hash as string,
		url: r.url as string,
		sourceKey: r.source_key as string,
		sourceName: r.source_name as string,
		sourceTier: ((r.source_tier as SourceTier) || "T2"),
		category: ((r.category as NewsCategory) || "industry"),
		rawTitle: r.raw_title as string,
		rawBody: (r.raw_body as string) ?? null,
		imageUrl: (r.image_url as string) ?? null,
		titleZh: (r.title_zh as string) ?? null,
		summaryZh: (r.summary_zh as string) ?? null,
		reasonZh: (r.reason_zh as string) ?? null,
		titleEn: (r.title_en as string) ?? null,
		summaryEn: (r.summary_en as string) ?? null,
		tags: safeParseStringArray(r.tags_json),
		entities: safeParseStringArray(r.entities_json),
		aiScore: r.ai_score == null ? null : Number(r.ai_score),
		isFeatured: Boolean(r.is_featured),
		storyKey: (r.story_key as string) ?? null,
		heatScore: Number(r.heat_score ?? 0),
		publishedAt: r.published_at as string,
		fetchedAt: r.fetched_at as string,
		enrichedAt: (r.enriched_at as string) ?? null,
		manualOverride: Boolean(r.manual_override),
	};
}

function safeParseStringArray(raw: unknown): string[] {
	if (typeof raw !== "string") return [];
	try {
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
	} catch {
		return [];
	}
}

function tierRank(tier: SourceTier): number {
	return tier === "T1" ? 3 : tier === "T1_5" ? 2 : 1;
}

export async function listNewsItems(
	db: D1Database,
	opts: {
		mode?: "featured" | "all";
		category?: NewsCategory | "all";
		query?: string;
		limit?: number;
		dedupeStories?: boolean;
	} = {},
): Promise<NewsItemWithRelated[]> {
	const mode = opts.mode ?? "featured";
	const limit = Math.min(Math.max(opts.limit ?? 50, 1), 150);
	const dedupeStories = opts.dedupeStories ?? true;
	const where: string[] = [];
	const values: unknown[] = [];

	if (mode === "featured") {
		where.push("is_featured = 1");
	}
	if (opts.category && opts.category !== "all") {
		where.push("category = ?");
		values.push(opts.category);
	}
	const q = opts.query?.trim();
	if (q) {
		const like = `%${q}%`;
		where.push(
			"(title_zh LIKE ? OR summary_zh LIKE ? OR raw_title LIKE ? OR raw_body LIKE ? OR tags_json LIKE ? OR entities_json LIKE ?)",
		);
		values.push(like, like, like, like, like, like);
	}

	const fetchLimit = dedupeStories ? Math.min(limit * 3, 250) : limit;
	const sql = `SELECT * FROM news_items ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY published_at DESC, id DESC LIMIT ?`;
	const { results } = await db.prepare(sql).bind(...values, fetchLimit).all();
	const items = results.map(rowToNewsItem);

	if (!dedupeStories || items.length === 0) {
		return items.slice(0, limit).map((item) => ({ ...item, relatedCount: 0, relatedItems: [] }));
	}

	// Fetch sibling coverage for any story_keys present in this page so we can render "另外 N 家也报道了".
	const storyKeys = [...new Set(items.map((i) => i.storyKey).filter((k): k is string => Boolean(k)))];
	const siblingsByStory = new Map<string, NewsItem[]>();
	// D1 allows at most 100 bound parameters per statement. A sitemap or
	// feed can pull up to 250 candidates, including more than 100 stories.
	for (let offset = 0; offset < storyKeys.length; offset += 100) {
		const batch = storyKeys.slice(offset, offset + 100);
		const placeholders = batch.map(() => "?").join(",");
		const sibRes = await db
			.prepare(`SELECT * FROM news_items WHERE story_key IN (${placeholders}) ORDER BY published_at DESC`)
			.bind(...batch)
			.all();
		for (const row of sibRes.results) {
			const item = rowToNewsItem(row);
			if (!item.storyKey) continue;
			const group = siblingsByStory.get(item.storyKey) ?? [];
			group.push(item);
			siblingsByStory.set(item.storyKey, group);
		}
	}

	const seenStories = new Set<string>();
	const out: NewsItemWithRelated[] = [];
	for (const item of items) {
		const key = item.storyKey || item.urlHash;
		if (seenStories.has(key)) continue;
		seenStories.add(key);

		const group = item.storyKey ? (siblingsByStory.get(item.storyKey) ?? [item]) : [item];
		// Pick the highest-signal representative in the group (featured + highest score + best tier).
		const sorted = [...group].sort((a, b) => {
			if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
			const scoreDiff = (b.aiScore ?? -1) - (a.aiScore ?? -1);
			if (scoreDiff !== 0) return scoreDiff;
			const tierDiff = tierRank(b.sourceTier) - tierRank(a.sourceTier);
			if (tierDiff !== 0) return tierDiff;
			return b.publishedAt.localeCompare(a.publishedAt);
		});
		const lead = sorted[0] ?? item;
		const related = sorted
			.filter((s) => s.urlHash !== lead.urlHash)
			.map((s) => ({
				id: s.id,
				url: s.url,
				sourceName: s.sourceName,
				sourceTier: s.sourceTier,
				titleZh: s.titleZh,
				rawTitle: s.rawTitle,
				publishedAt: s.publishedAt,
			}));
		out.push({
			...lead,
			relatedCount: related.length,
			relatedItems: related,
		});
		if (out.length >= limit) break;
	}
	return out;
}

/**
 * Fetch a single news item by urlHash along with any sibling multi-source coverage
 * sharing the same story_key, used by canonical `/news/:hash` briefing pages.
 */
export async function getNewsItemByHash(
	db: D1Database,
	urlHash: string,
): Promise<NewsItemWithRelated | null> {
	const row = await db
		.prepare("SELECT * FROM news_items WHERE url_hash = ? LIMIT 1")
		.bind(urlHash)
		.first();
	if (!row) return null;
	const item = rowToNewsItem(row);

	if (!item.storyKey) {
		return { ...item, relatedCount: 0, relatedItems: [] };
	}

	const sibRes = await db
		.prepare("SELECT * FROM news_items WHERE story_key = ? ORDER BY published_at DESC LIMIT 20")
		.bind(item.storyKey)
		.all();
	const related = sibRes.results
		.map(rowToNewsItem)
		.filter((s) => s.urlHash !== item.urlHash)
		.map((s) => ({
			id: s.id,
			url: s.url,
			sourceName: s.sourceName,
			sourceTier: s.sourceTier,
			titleZh: s.titleZh,
			rawTitle: s.rawTitle,
			publishedAt: s.publishedAt,
		}));

	return {
		...item,
		relatedCount: related.length,
		relatedItems: related,
	};
}

/**
 * Query curated/relevant news items matching a TopicHub's keywords and optional categories.
 */
export async function listNewsForTopic(
	db: D1Database,
	opts: { keywords: string[]; categories?: NewsCategory[]; limit?: number },
): Promise<NewsItemWithRelated[]> {
	const limit = Math.min(Math.max(opts.limit ?? 30, 1), 60);
	const orClauses: string[] = [];
	const values: unknown[] = [];

	if (opts.categories?.length) {
		const placeholders = opts.categories.map(() => "?").join(",");
		orClauses.push(`category IN (${placeholders})`);
		values.push(...opts.categories);
	}
	for (const kw of opts.keywords.slice(0, 12)) {
		const like = `%${kw}%`;
		orClauses.push(
			"(title_zh LIKE ? OR summary_zh LIKE ? OR raw_title LIKE ? OR tags_json LIKE ? OR entities_json LIKE ?)",
		);
		values.push(like, like, like, like, like);
	}
	if (orClauses.length === 0) return [];

	const sql = `SELECT * FROM news_items
		WHERE (ai_score IS NULL OR ai_score >= 55) AND (${orClauses.join(" OR ")})
		ORDER BY is_featured DESC, published_at DESC
		LIMIT ?`;
	const { results } = await db.prepare(sql).bind(...values, limit * 2).all();
	const items = results.map(rowToNewsItem);

	const seen = new Set<string>();
	const out: NewsItemWithRelated[] = [];
	for (const item of items) {
		const key = item.storyKey || item.urlHash;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push({ ...item, relatedCount: 0, relatedItems: [] });
		if (out.length >= limit) break;
	}
	return out;
}

export async function listHotStories(
	db: D1Database,
	opts: { limit?: number; days?: number } = {},
): Promise<HotStory[]> {
	const limit = Math.min(Math.max(opts.limit ?? 15, 1), 50);
	const days = Math.min(Math.max(opts.days ?? 14, 1), 60);
	const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();
	const { results } = await db
		.prepare(
			`SELECT * FROM news_items
			 WHERE published_at >= ? AND (ai_score IS NULL OR ai_score >= 50)
			 ORDER BY published_at DESC LIMIT 250`,
		)
		.bind(cutoff)
		.all();

	const items = results.map(rowToNewsItem);
	if (items.length === 0) {
		// Fall back to latest items if all seeded items are older than the window.
		const fallback = await db
			.prepare("SELECT * FROM news_items WHERE (ai_score IS NULL OR ai_score >= 50) ORDER BY published_at DESC LIMIT 60")
			.all();
		items.push(...fallback.results.map(rowToNewsItem));
	}

	const groups = new Map<string, NewsItem[]>();
	for (const item of items) {
		const key = item.storyKey || item.urlHash;
		const list = groups.get(key) ?? [];
		list.push(item);
		groups.set(key, list);
	}

	const cutoff48hDay = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
	const clicksByHash = new Map<string, number>();
	try {
		const clickRes = await db
			.prepare(
				`SELECT url_hash, SUM(unique_clicks) AS clk
				 FROM news_engagement_daily
				 WHERE day >= ?
				 GROUP BY url_hash`,
			)
			.bind(cutoff48hDay)
			.all();
		for (const r of clickRes.results) {
			clicksByHash.set(String(r.url_hash), Number(r.clk ?? 0));
		}
	} catch {
		// Graceful no-op before migration 0005 or in unit test mocks
	}

	const nowMs = Date.now();
	const stories: HotStory[] = [];
	for (const [storyKey, group] of groups) {
		const sorted = [...group].sort((a, b) => {
			const scoreDiff = (b.aiScore ?? 55) - (a.aiScore ?? 55);
			if (scoreDiff !== 0) return scoreDiff;
			const tierDiff = tierRank(b.sourceTier) - tierRank(a.sourceTier);
			if (tierDiff !== 0) return tierDiff;
			return b.publishedAt.localeCompare(a.publishedAt);
		});
		const lead = sorted[0];
		const distinctSources = new Set(group.map((g) => g.sourceName)).size;
		const t1Count = group.filter((g) => g.sourceTier === "T1").length;
		const maxScore = Math.max(...group.map((g) => g.aiScore ?? 58));
		const uniqueClicks48h = group.reduce(
			(sum, g) => sum + (clicksByHash.get(g.urlHash) ?? 0),
			0,
		);
		const latestPublishedAt = group.reduce(
			(latest, g) => (g.publishedAt > latest ? g.publishedAt : latest),
			lead.publishedAt,
		);
		const heatScore = computeStoryHeat({
			distinctSources,
			t1Count,
			maxScore,
			latestPublishedAt,
			uniqueClicks48h,
			nowMs,
		});
		stories.push({
			storyKey,
			heatScore,
			sourceCount: distinctSources,
			t1Count,
			maxScore,
			latestPublishedAt,
			lead,
			coverage: sorted.map((g) => ({
				id: g.id,
				url: g.url,
				sourceName: g.sourceName,
				sourceTier: g.sourceTier,
				titleZh: g.titleZh,
				rawTitle: g.rawTitle,
				aiScore: g.aiScore,
				publishedAt: g.publishedAt,
			})),
		});
	}

	stories.sort((a, b) => b.heatScore - a.heatScore || b.latestPublishedAt.localeCompare(a.latestPublishedAt));
	return stories.slice(0, limit);
}

export async function listUnenrichedNews(db: D1Database, limit = 12): Promise<NewsItem[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM news_items
			 WHERE enriched_at IS NULL AND manual_override = 0
			 ORDER BY CASE source_tier WHEN 'T1' THEN 1 WHEN 'T1_5' THEN 2 ELSE 3 END, published_at DESC
			 LIMIT ?`,
		)
		.bind(Math.min(Math.max(limit, 1), 50))
		.all();
	return results.map(rowToNewsItem);
}

export async function listRecentStoryCandidates(
	db: D1Database,
	hours = 72,
): Promise<Array<{ storyKey: string; title: string; entities: string[] }>> {
	const cutoff = new Date(Date.now() - hours * 3_600_000).toISOString();
	const { results } = await db
		.prepare(
			`SELECT story_key, title_zh, raw_title, entities_json
			 FROM news_items
			 WHERE story_key IS NOT NULL AND enriched_at IS NOT NULL AND published_at >= ?
			 ORDER BY ai_score DESC, published_at DESC
			 LIMIT 30`,
		)
		.bind(cutoff)
		.all();

	const seen = new Set<string>();
	const out: Array<{ storyKey: string; title: string; entities: string[] }> = [];
	for (const r of results) {
		const storyKey = r.story_key as string;
		if (!storyKey || seen.has(storyKey)) continue;
		seen.add(storyKey);
		out.push({
			storyKey,
			title: (r.title_zh as string) || (r.raw_title as string),
			entities: safeParseStringArray(r.entities_json),
		});
		if (out.length >= 12) break;
	}
	return out;
}

export async function countNewsStats(db: D1Database): Promise<{
	total: number;
	featured: number;
	todayFeatured: number;
	pendingEnrich: number;
}> {
	const today = new Date().toISOString().slice(0, 10);
	const [tot, feat, tod, pend] = await db.batch<Record<string, unknown>>([
		db.prepare("SELECT COUNT(*) AS n FROM news_items"),
		db.prepare("SELECT COUNT(*) AS n FROM news_items WHERE is_featured = 1"),
		db.prepare("SELECT COUNT(*) AS n FROM news_items WHERE is_featured = 1 AND published_at >= ?").bind(today),
		db.prepare("SELECT COUNT(*) AS n FROM news_items WHERE enriched_at IS NULL AND manual_override = 0"),
	]);
	return {
		total: (tot.results[0]?.n as number) ?? 0,
		featured: (feat.results[0]?.n as number) ?? 0,
		todayFeatured: (tod.results[0]?.n as number) ?? 0,
		pendingEnrich: (pend.results[0]?.n as number) ?? 0,
	};
}

export function prepareNewsUpsert(db: D1Database, item: NewsItem): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO news_items (
				url_hash, url, source_key, source_name, source_tier, category,
				raw_title, raw_body, image_url, title_zh, summary_zh, reason_zh, title_en, summary_en,
				tags_json, entities_json, ai_score, is_featured, story_key, heat_score,
				published_at, fetched_at, enriched_at, manual_override
			) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
			ON CONFLICT(url_hash) DO UPDATE SET
				raw_body = COALESCE(news_items.raw_body, excluded.raw_body),
				image_url = COALESCE(news_items.image_url, excluded.image_url),
				fetched_at = excluded.fetched_at,
				title_zh = CASE WHEN news_items.manual_override = 0 AND news_items.enriched_at IS NULL THEN COALESCE(excluded.title_zh, news_items.title_zh) ELSE news_items.title_zh END,
				summary_zh = CASE WHEN news_items.manual_override = 0 AND news_items.enriched_at IS NULL THEN COALESCE(excluded.summary_zh, news_items.summary_zh) ELSE news_items.summary_zh END,
				reason_zh = CASE WHEN news_items.manual_override = 0 AND news_items.enriched_at IS NULL THEN COALESCE(excluded.reason_zh, news_items.reason_zh) ELSE news_items.reason_zh END`,
		)
		.bind(
			item.urlHash,
			item.url,
			item.sourceKey,
			item.sourceName,
			item.sourceTier,
			item.category,
			item.rawTitle,
			item.rawBody,
			item.imageUrl ?? null,
			item.titleZh,
			item.summaryZh,
			item.reasonZh,
			item.titleEn,
			item.summaryEn,
			JSON.stringify(item.tags),
			JSON.stringify(item.entities),
			item.aiScore,
			item.isFeatured ? 1 : 0,
			item.storyKey,
			item.heatScore,
			item.publishedAt,
			item.fetchedAt,
			item.enrichedAt,
			item.manualOverride ? 1 : 0,
		);
}

export async function applyNewsEnrichment(
	db: D1Database,
	id: number,
	patch: {
		category: NewsCategory;
		imageUrl?: string | null;
		titleZh: string;
		summaryZh: string;
		reasonZh: string;
		titleEn: string | null;
		summaryEn: string | null;
		tags: string[];
		entities: string[];
		aiScore: number;
		isFeatured: boolean;
		storyKey: string;
		heatScore: number;
		enrichedAt: string;
	},
): Promise<void> {
	await db
		.prepare(
			`UPDATE news_items
			 SET category = ?, image_url = COALESCE(image_url, ?), title_zh = ?, summary_zh = ?, reason_zh = ?,
			     title_en = COALESCE(?, title_en), summary_en = COALESCE(?, summary_en),
			     tags_json = ?, entities_json = ?, ai_score = ?, is_featured = ?,
			     story_key = ?, heat_score = ?, enriched_at = ?
			 WHERE id = ? AND manual_override = 0`,
		)
		.bind(
			patch.category,
			patch.imageUrl ?? null,
			patch.titleZh,
			patch.summaryZh,
			patch.reasonZh,
			patch.titleEn,
			patch.summaryEn,
			JSON.stringify(patch.tags),
			JSON.stringify(patch.entities),
			patch.aiScore,
			patch.isFeatured ? 1 : 0,
			patch.storyKey,
			patch.heatScore,
			patch.enrichedAt,
			id,
		)
		.run();
}

export async function patchAdminNewsItem(
	db: D1Database,
	id: number,
	patch: {
		aiScore?: number;
		isFeatured?: boolean;
		category?: NewsCategory;
		titleZh?: string;
		summaryZh?: string;
		reasonZh?: string;
		storyKey?: string;
	},
): Promise<NewsItem | null> {
	const existing = await db.prepare("SELECT * FROM news_items WHERE id = ?").bind(id).first();
	if (!existing) return null;
	const current = rowToNewsItem(existing as Record<string, unknown>);
	const nextScore = patch.aiScore ?? current.aiScore;
	const nextFeatured =
		patch.isFeatured ??
		(patch.aiScore != null ? computeFeatured(current.sourceTier, patch.aiScore) : current.isFeatured);
	const row = await db
		.prepare(
			`UPDATE news_items
			 SET ai_score = ?, is_featured = ?, category = ?,
			     title_zh = ?, summary_zh = ?, reason_zh = ?, story_key = ?,
			     manual_override = 1, enriched_at = COALESCE(enriched_at, ?)
			 WHERE id = ?
			 RETURNING *`,
		)
		.bind(
			nextScore,
			nextFeatured ? 1 : 0,
			patch.category ?? current.category,
			patch.titleZh ?? current.titleZh,
			patch.summaryZh ?? current.summaryZh,
			patch.reasonZh ?? current.reasonZh,
			patch.storyKey ?? current.storyKey,
			new Date().toISOString(),
			id,
		)
		.first();
	return row ? rowToNewsItem(row as Record<string, unknown>) : null;
}
