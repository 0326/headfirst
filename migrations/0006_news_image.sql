-- Persist real-time article cover images extracted from RSS/Atom feeds or og:image metadata.
ALTER TABLE news_items ADD COLUMN image_url TEXT;
