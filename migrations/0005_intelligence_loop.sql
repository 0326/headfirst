-- Self-evolving intelligence, privacy-safe edge telemetry, Bayesian source tuner,
-- and source discovery radar schema for 头号前沿 (headfirst.tech).

-- 1. 24-hour idempotent visitor deduplication lock (stores short daily salted hash, NEVER raw IPs; pruned daily).
CREATE TABLE IF NOT EXISTS telemetry_dedup (
	day         TEXT NOT NULL,
	dedup_key   TEXT NOT NULL,
	PRIMARY KEY (day, dedup_key)
);

-- 2. Daily aggregated funnel & UI module metrics (route PV/UV, referrer buckets, module impressions & unique clicks).
CREATE TABLE IF NOT EXISTS telemetry_daily_metrics (
	day         TEXT NOT NULL,
	metric_kind TEXT NOT NULL, -- 'route' | 'referrer' | 'module' | 'zero_query'
	target_key  TEXT NOT NULL,
	impressions INTEGER NOT NULL DEFAULT 0,
	uv_count    INTEGER NOT NULL DEFAULT 0,
	clicks      INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, metric_kind, target_key)
);
CREATE INDEX IF NOT EXISTS idx_telemetry_daily_day ON telemetry_daily_metrics(day DESC, metric_kind);

-- 3. Position-aware per-article daily engagement (slot = spotlight | stream_top5 | stream_rest | hot | topic | detail).
CREATE TABLE IF NOT EXISTS news_engagement_daily (
	day           TEXT NOT NULL,
	url_hash      TEXT NOT NULL,
	slot          TEXT NOT NULL,
	impressions   INTEGER NOT NULL DEFAULT 0,
	unique_clicks INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, url_hash, slot)
);
CREATE INDEX IF NOT EXISTS idx_news_engagement_hash ON news_engagement_daily(url_hash, day DESC);

-- 4. Dynamic source registry state (supports built-in 30 feeds + Option-A admin-promoted RSS sources,
--    Bayesian quality score Q_s, slew-limited threshold delta, T1 floor protection, and canary throttling).
CREATE TABLE IF NOT EXISTS source_registry_state (
	source_key          TEXT PRIMARY KEY,
	source_name         TEXT NOT NULL,
	feed_url            TEXT NOT NULL,
	source_tier         TEXT NOT NULL DEFAULT 'T2',       -- T1 | T1_5 | T2
	default_category    TEXT NOT NULL DEFAULT 'industry',
	require_keyword     INTEGER NOT NULL DEFAULT 1,
	use_item_source     INTEGER NOT NULL DEFAULT 0,
	fetch_limit         INTEGER NOT NULL DEFAULT 5,
	is_dynamic          INTEGER NOT NULL DEFAULT 0,       -- 1 when promoted from Radar via /admin (no deploy needed)
	status              TEXT NOT NULL DEFAULT 'active',   -- 'active' | 'throttled' | 'paused'
	quality_score       REAL NOT NULL DEFAULT 68.0,       -- Bayesian posterior Q_s (0-100)
	threshold_delta     INTEGER NOT NULL DEFAULT 0,       -- [-4, +8] added to TIER_THRESHOLDS (T1 clamped <= 0)
	locked_by_admin     INTEGER NOT NULL DEFAULT 0,       -- 1 freezes auto-tuning on this source
	sample_count_30d    INTEGER NOT NULL DEFAULT 0,
	featured_rate_30d   REAL NOT NULL DEFAULT 0,
	consecutive_fails   INTEGER NOT NULL DEFAULT 0,
	last_fetch_at       TEXT,
	last_fetch_status   TEXT,
	updated_at          TEXT NOT NULL
);

-- 5. Automated Source Discovery Radar candidate pool (Option A: human-approved one-click promotion in /admin).
CREATE TABLE IF NOT EXISTS source_candidates (
	candidate_key       TEXT PRIMARY KEY,                 -- normalized domain or 'gh:owner/repo'
	display_name        TEXT NOT NULL,
	homepage_url        TEXT NOT NULL,
	detected_feed_url   TEXT,                             -- auto-probed RSS/Atom XML endpoint if valid
	discovery_channel   TEXT NOT NULL DEFAULT 'aggregator', -- 'aggregator' | 'github' | 'search_gap'
	suggested_tier      TEXT NOT NULL DEFAULT 'T2',
	suggested_category  TEXT NOT NULL DEFAULT 'industry',
	hit_count           INTEGER NOT NULL DEFAULT 1,
	avg_ai_score        REAL NOT NULL DEFAULT 0,
	sample_title        TEXT,
	sample_url          TEXT,
	probe_status        TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'ready_to_promote' | 'no_feed' | 'probe_failed'
	probe_embodied_rate REAL NOT NULL DEFAULT 0,
	status              TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'promoted' | 'dismissed'
	first_seen_at       TEXT NOT NULL,
	last_seen_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_source_candidates_status ON source_candidates(status, hit_count DESC, avg_ai_score DESC);
