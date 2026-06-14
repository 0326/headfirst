import type {
	Dataset,
	EventItem,
	LeaderboardEntry,
	Model,
	Paper,
	Provenance,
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
		.prepare("SELECT * FROM events ORDER BY occurred_at DESC LIMIT ?")
		.bind(limit)
		.all();
	return results.map((r) => ({
		kind: r.kind as EventItem["kind"],
		title: r.title as string,
		body: (r.body as string) ?? null,
		sourceKey: r.source_key as string,
		url: (r.url as string) ?? null,
		occurredAt: r.occurred_at as string,
	}));
}

export interface LeaderboardRow extends LeaderboardEntry {
	benchmarkKind: "real" | "sim";
	benchmarkName: string;
	modelName: string;
}

export async function listLeaderboard(
	db: D1Database,
	opts: { kind?: "real" | "sim" } = {},
): Promise<LeaderboardRow[]> {
	const base = `
		SELECT le.*, b.kind AS benchmark_kind, b.name AS benchmark_name,
		       b.comparability_notes AS comparability_notes,
		       m.name AS model_name,
		       p.url AS prov_url, p.verbatim_excerpt AS prov_excerpt,
		       p.fetched_at AS prov_fetched, p.confidence AS prov_confidence,
		       p.source_key AS prov_source, p.verified AS prov_verified
		FROM leaderboard_entries le
		JOIN benchmarks b ON b.key = le.benchmark_key
		LEFT JOIN models m ON m.slug = le.model_slug
		JOIN provenance p ON p.id = le.provenance_id`;
	const stmt = opts.kind
		? db
				.prepare(`${base} WHERE b.kind = ? ORDER BY le.success_rate DESC`)
				.bind(opts.kind)
		: db.prepare(`${base} ORDER BY b.kind, le.success_rate DESC`);
	const { results } = await stmt.all();
	return results.map((r) => ({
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
			fetchedAt: r.prov_fetched as string,
			verbatimExcerpt: r.prov_excerpt as string,
			confidence: r.prov_confidence as number,
			verified: Boolean(r.prov_verified),
		},
	}));
}

export async function listLeaderboardForModel(
	db: D1Database,
	modelSlug: string,
): Promise<LeaderboardRow[]> {
	const all = await listLeaderboard(db, {});
	return all.filter((r) => r.modelSlug === modelSlug);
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

// ---- upserts (used by the ingestion pipeline) ----

export async function upsertDataset(db: D1Database, d: Dataset): Promise<void> {
	await db
		.prepare(
			`INSERT INTO datasets (hub_id, name, robot_type, fps, cameras, episodes, downloads, license, source_key, updated_at, preview_key)
			 VALUES (?,?,?,?,?,?,?,?,?,?,?)
			 ON CONFLICT(hub_id) DO UPDATE SET
			   name=excluded.name, robot_type=excluded.robot_type, fps=excluded.fps,
			   cameras=excluded.cameras, episodes=excluded.episodes, downloads=excluded.downloads,
			   license=excluded.license, updated_at=excluded.updated_at, preview_key=excluded.preview_key`,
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
		)
		.run();
}

export async function upsertPaper(db: D1Database, p: Paper): Promise<void> {
	await db
		.prepare(
			`INSERT INTO papers (arxiv_id, title, abstract, summary_two_sentence, embodiment, tasks_json, benchmarks_json, published_at, classified_at)
			 VALUES (?,?,?,?,?,?,?,?,?)
			 ON CONFLICT(arxiv_id) DO UPDATE SET
			   title=excluded.title, abstract=excluded.abstract,
			   summary_two_sentence=excluded.summary_two_sentence, embodiment=excluded.embodiment,
			   tasks_json=excluded.tasks_json, benchmarks_json=excluded.benchmarks_json,
			   classified_at=excluded.classified_at`,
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
		)
		.run();
}

export async function upsertModel(db: D1Database, m: Model): Promise<void> {
	await db
		.prepare(
			`INSERT INTO models (slug, name, family, org, paper_arxiv_id, specs_json, updated_at)
			 VALUES (?,?,?,?,?,?,?)
			 ON CONFLICT(slug) DO UPDATE SET
			   name=excluded.name, family=excluded.family, org=excluded.org,
			   paper_arxiv_id=excluded.paper_arxiv_id, specs_json=excluded.specs_json,
			   updated_at=excluded.updated_at`,
		)
		.bind(
			m.slug,
			m.name,
			m.family,
			m.org,
			m.paperArxivId,
			JSON.stringify(m.specs),
			m.updatedAt,
		)
		.run();
}

export async function insertProvenance(
	db: D1Database,
	p: Provenance,
): Promise<number> {
	const res = await db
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
		)
		.run();
	return res.meta.last_row_id as number;
}

export async function upsertLeaderboardEntry(
	db: D1Database,
	e: LeaderboardEntry,
): Promise<void> {
	const provId = await insertProvenance(db, e.provenance);
	await db
		.prepare(
			`INSERT INTO leaderboard_entries (benchmark_key, model_slug, metric, score, success_rate, rank, evaluated_at, provenance_id, verified, comparability_flag)
			 VALUES (?,?,?,?,?,?,?,?,?,?)
			 ON CONFLICT(benchmark_key, model_slug, metric) DO UPDATE SET
			   score=excluded.score, success_rate=excluded.success_rate, rank=excluded.rank,
			   evaluated_at=excluded.evaluated_at, provenance_id=excluded.provenance_id,
			   verified=excluded.verified, comparability_flag=excluded.comparability_flag`,
		)
		.bind(
			e.benchmarkKey,
			e.modelSlug,
			e.metric,
			e.score,
			e.successRate,
			e.rank,
			e.evaluatedAt,
			provId,
			e.provenance.verified ? 1 : 0,
			e.comparabilityFlag,
		)
		.run();
}

export async function upsertBenchmark(
	db: D1Database,
	b: { key: string; name: string; kind: string; comparabilityNotes: string | null },
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO benchmarks (key, name, kind, comparability_notes) VALUES (?,?,?,?)
			 ON CONFLICT(key) DO UPDATE SET name=excluded.name, kind=excluded.kind, comparability_notes=excluded.comparability_notes`,
		)
		.bind(b.key, b.name, b.kind, b.comparabilityNotes)
		.run();
}

export async function insertEvent(db: D1Database, e: EventItem): Promise<void> {
	await db
		.prepare(
			`INSERT INTO events (kind, title, body, source_key, url, occurred_at) VALUES (?,?,?,?,?,?)`,
		)
		.bind(e.kind, e.title, e.body, e.sourceKey, e.url, e.occurredAt)
		.run();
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
