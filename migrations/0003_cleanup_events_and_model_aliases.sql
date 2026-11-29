-- Remove repeated hourly GitHub star samples. Keep the earliest row per URL.
DELETE FROM events
WHERE kind = 'star' AND id NOT IN (
  SELECT MIN(id) FROM events WHERE kind = 'star' AND url IS NOT NULL GROUP BY source_key, url
);

-- Merge the historical prefixed aliases that are known to be π0/π0.5 rows.
DELETE FROM leaderboard_entries
WHERE model_slug IN ('robochallenge-pi05_droid','robochallenge-pi0_droid','roboarena-pi05_droid','roboarena-pi0_droid','allenai-pi05_generalist','allenai-pi0_generalist')
  AND EXISTS (SELECT 1 FROM leaderboard_entries canonical
    WHERE canonical.benchmark_key = leaderboard_entries.benchmark_key
      AND canonical.metric = leaderboard_entries.metric
      AND canonical.model_slug = CASE WHEN lower(leaderboard_entries.model_slug) LIKE '%pi05%' THEN 'pi05' ELSE 'pi0' END);
UPDATE leaderboard_entries SET model_slug = CASE
  WHEN lower(model_slug) LIKE '%pi05%' THEN 'pi05'
  WHEN lower(model_slug) LIKE '%pi0%' THEN 'pi0'
  ELSE model_slug END
WHERE lower(model_slug) IN ('robochallenge-pi05_droid','robochallenge-pi0_droid','roboarena-pi05_droid','roboarena-pi0_droid','allenai-pi05_generalist','allenai-pi0_generalist');
DELETE FROM models WHERE lower(slug) IN ('robochallenge-pi05_droid','robochallenge-pi0_droid','roboarena-pi05_droid','roboarena-pi0_droid','allenai-pi05_generalist','allenai-pi0_generalist');
