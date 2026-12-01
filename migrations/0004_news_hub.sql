-- Embodied AI hot news & story clustering schema for 头号前沿 (headfirst.tech).

CREATE TABLE IF NOT EXISTS news_items (
	id              INTEGER PRIMARY KEY AUTOINCREMENT,
	url_hash        TEXT NOT NULL UNIQUE,
	url             TEXT NOT NULL,
	source_key      TEXT NOT NULL,
	source_name     TEXT NOT NULL,
	source_tier     TEXT NOT NULL DEFAULT 'T2',       -- T1 | T1_5 | T2
	category        TEXT NOT NULL DEFAULT 'industry', -- firsthand | model | hardware | industry | paper | opensource
	raw_title       TEXT NOT NULL,
	raw_body        TEXT,
	title_zh        TEXT,
	summary_zh      TEXT,
	reason_zh       TEXT,
	title_en        TEXT,
	summary_en      TEXT,
	tags_json       TEXT NOT NULL DEFAULT '[]',
	entities_json   TEXT NOT NULL DEFAULT '[]',
	ai_score        INTEGER,
	is_featured     INTEGER NOT NULL DEFAULT 0,
	story_key       TEXT,
	heat_score      REAL NOT NULL DEFAULT 0,
	published_at    TEXT NOT NULL,
	fetched_at      TEXT NOT NULL,
	enriched_at     TEXT,
	manual_override INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_news_featured_pub ON news_items(is_featured, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_category_pub ON news_items(category, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_story ON news_items(story_key);
CREATE INDEX IF NOT EXISTS idx_news_heat ON news_items(heat_score DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_unenriched ON news_items(enriched_at, published_at DESC);

-- Backfill existing URL-backed news/release/funding events into news_items safely.
INSERT OR IGNORE INTO news_items (
	url_hash, url, source_key, source_name, source_tier, category,
	raw_title, raw_body, title_en, summary_en,
	ai_score, is_featured, story_key, heat_score, published_at, fetched_at
)
SELECT
	'ev:' || id,
	url,
	source_key,
	CASE source_key
		WHEN 'robotics-rss' THEN 'Robotics RSS'
		WHEN 'community-hot' THEN 'Community Pulse'
		ELSE source_key
	END,
	CASE kind WHEN 'release' THEN 'T1_5' ELSE 'T2' END,
	CASE kind WHEN 'release' THEN 'firsthand' WHEN 'funding' THEN 'industry' ELSE 'industry' END,
	title,
	body,
	title,
	body,
	NULL,
	0,
	'ev-' || id,
	0,
	occurred_at,
	occurred_at
FROM events
WHERE url IS NOT NULL AND kind IN ('news', 'release', 'funding');
