-- headfirst.tech core schema. Every extracted fact references a provenance row.

CREATE TABLE IF NOT EXISTS sources (
	id          INTEGER PRIMARY KEY AUTOINCREMENT,
	key         TEXT NOT NULL UNIQUE,
	name        TEXT NOT NULL,
	kind        TEXT NOT NULL,           -- hf | arxiv | github | leaderboard | rss
	base_url    TEXT,
	last_run_at TEXT,
	status      TEXT DEFAULT 'idle'
);

CREATE TABLE IF NOT EXISTS provenance (
	id               INTEGER PRIMARY KEY AUTOINCREMENT,
	source_key       TEXT NOT NULL,
	url              TEXT NOT NULL,
	snapshot_key     TEXT,
	fetched_at       TEXT NOT NULL,
	verbatim_excerpt TEXT NOT NULL,
	confidence       REAL NOT NULL DEFAULT 1.0,
	verified         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS datasets (
	id          INTEGER PRIMARY KEY AUTOINCREMENT,
	hub_id      TEXT NOT NULL UNIQUE,
	name        TEXT NOT NULL,
	robot_type  TEXT,
	fps         INTEGER,
	cameras     INTEGER,
	episodes    INTEGER,
	downloads   INTEGER,
	license     TEXT,
	source_key  TEXT NOT NULL,
	updated_at  TEXT NOT NULL,
	preview_key TEXT
);
CREATE INDEX IF NOT EXISTS idx_datasets_downloads ON datasets(downloads DESC);
CREATE INDEX IF NOT EXISTS idx_datasets_robot_type ON datasets(robot_type);

CREATE TABLE IF NOT EXISTS models (
	id             INTEGER PRIMARY KEY AUTOINCREMENT,
	slug           TEXT NOT NULL UNIQUE,
	name           TEXT NOT NULL,
	family         TEXT,
	org            TEXT,
	paper_arxiv_id TEXT,
	specs_json     TEXT NOT NULL DEFAULT '{}',
	updated_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS papers (
	id                   INTEGER PRIMARY KEY AUTOINCREMENT,
	arxiv_id             TEXT NOT NULL UNIQUE,
	title                TEXT NOT NULL,
	abstract             TEXT NOT NULL,
	summary_two_sentence TEXT,
	embodiment           TEXT,
	tasks_json           TEXT NOT NULL DEFAULT '[]',
	benchmarks_json      TEXT NOT NULL DEFAULT '[]',
	published_at         TEXT NOT NULL,
	classified_at        TEXT
);
CREATE INDEX IF NOT EXISTS idx_papers_published ON papers(published_at DESC);

CREATE TABLE IF NOT EXISTS benchmarks (
	id                  INTEGER PRIMARY KEY AUTOINCREMENT,
	key                 TEXT NOT NULL UNIQUE,
	name                TEXT NOT NULL,
	kind                TEXT NOT NULL,        -- real | sim
	comparability_notes TEXT
);

CREATE TABLE IF NOT EXISTS leaderboard_entries (
	id                 INTEGER PRIMARY KEY AUTOINCREMENT,
	benchmark_key      TEXT NOT NULL,
	model_slug         TEXT NOT NULL,
	metric             TEXT NOT NULL,
	score              REAL,
	success_rate       REAL,
	rank               INTEGER,
	evaluated_at       TEXT NOT NULL,
	provenance_id      INTEGER NOT NULL REFERENCES provenance(id),
	verified           INTEGER NOT NULL DEFAULT 0,
	comparability_flag TEXT,
	UNIQUE(benchmark_key, model_slug, metric)
);
CREATE INDEX IF NOT EXISTS idx_lb_benchmark ON leaderboard_entries(benchmark_key);

CREATE TABLE IF NOT EXISTS events (
	id          INTEGER PRIMARY KEY AUTOINCREMENT,
	kind        TEXT NOT NULL,         -- funding | release | star | news
	title       TEXT NOT NULL,
	body        TEXT,
	source_key  TEXT NOT NULL,
	url         TEXT,
	occurred_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_occurred ON events(occurred_at DESC);

-- Community QC: researchers can flag wrong rows (free quality control).
CREATE TABLE IF NOT EXISTS issue_reports (
	id          INTEGER PRIMARY KEY AUTOINCREMENT,
	entity_type TEXT NOT NULL,
	entity_ref  TEXT NOT NULL,
	message     TEXT NOT NULL,
	reporter    TEXT,
	created_at  TEXT NOT NULL,
	resolved    INTEGER NOT NULL DEFAULT 0
);
