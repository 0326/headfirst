import type {
	Dataset,
	EventItem,
	IssueReport,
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
			snapshotKey: (r.prov_snapshot as string | null) ?? undefined,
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
	const duplicateWhere = e.kind === "star"
		? "kind = ? AND source_key = ? AND url IS ? AND title = ?"
		: "kind = ? AND source_key = ? AND url IS ? AND occurred_at = ? AND title = ?";
	const duplicateArgs = e.kind === "star"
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
