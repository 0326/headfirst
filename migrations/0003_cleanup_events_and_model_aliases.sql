-- Remove repeated hourly GitHub star samples. Keep the latest row per milestone.
DELETE FROM events
WHERE kind = 'star' AND title NOT LIKE '%+ stars milestone' AND id NOT IN (
  SELECT MAX(id) FROM events WHERE kind = 'star' AND title NOT LIKE '%+ stars milestone' AND url IS NOT NULL GROUP BY source_key, url
);
DELETE FROM events
WHERE kind IN ('news', 'release', 'funding') AND url IS NOT NULL AND id NOT IN (
  SELECT MAX(id) FROM events WHERE kind IN ('news', 'release', 'funding') AND url IS NOT NULL GROUP BY kind, source_key, url, title
);

-- Merge only confirmed official upstream aliases. Researcher fine-tunes stay separate.
DELETE FROM leaderboard_entries
WHERE model_slug IN ('robochallenge-rc-baseline-pi0-5','robochallenge-rc-baseline-pi0','robochallenge-spirit-ai-spirit-v1-5','roboarena-j2-vla','robochallenge-zsz-rdt-1b','robochallenge-hsk-cogact','roboarena-pi05-droid','roboarena-pi0-droid','roboarena-pi0-fast-droid')
  AND EXISTS (SELECT 1 FROM leaderboard_entries canonical
    WHERE canonical.benchmark_key = leaderboard_entries.benchmark_key
      AND canonical.metric = leaderboard_entries.metric
      AND canonical.model_slug = CASE lower(leaderboard_entries.model_slug)
        WHEN 'robochallenge-rc-baseline-pi0-5' THEN 'pi05' WHEN 'robochallenge-rc-baseline-pi0' THEN 'pi0'
        WHEN 'robochallenge-spirit-ai-spirit-v1-5' THEN 'spirit-v15' WHEN 'roboarena-j2-vla' THEN 'spirit-v16'
        WHEN 'robochallenge-zsz-rdt-1b' THEN 'rdt-1b' WHEN 'robochallenge-hsk-cogact' THEN 'cogact'
        WHEN 'roboarena-pi05-droid' THEN 'pi05' WHEN 'roboarena-pi0-droid' THEN 'pi0' WHEN 'roboarena-pi0-fast-droid' THEN 'pi0-fast' END);
UPDATE leaderboard_entries SET model_slug = CASE lower(model_slug)
  WHEN 'robochallenge-rc-baseline-pi0-5' THEN 'pi05' WHEN 'robochallenge-rc-baseline-pi0' THEN 'pi0'
  WHEN 'robochallenge-spirit-ai-spirit-v1-5' THEN 'spirit-v15' WHEN 'roboarena-j2-vla' THEN 'spirit-v16'
  WHEN 'robochallenge-zsz-rdt-1b' THEN 'rdt-1b' WHEN 'robochallenge-hsk-cogact' THEN 'cogact'
  WHEN 'roboarena-pi05-droid' THEN 'pi05'
  WHEN 'roboarena-pi0-droid' THEN 'pi0' WHEN 'roboarena-pi0-fast-droid' THEN 'pi0-fast' ELSE model_slug END
WHERE lower(model_slug) LIKE 'robochallenge-%' OR lower(model_slug) LIKE 'roboarena-%';
DELETE FROM models WHERE lower(slug) IN ('robochallenge-rc-baseline-pi0-5','robochallenge-rc-baseline-pi0','robochallenge-spirit-ai-spirit-v1-5','roboarena-j2-vla','robochallenge-zsz-rdt-1b','robochallenge-hsk-cogact','roboarena-pi05-droid','roboarena-pi0-droid','roboarena-pi0-fast-droid');
