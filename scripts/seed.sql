-- Hand-initialized mirror for local dev (the product plan's "weekend v0" seed).
-- Real-world numbers come from the cited leaderboards/papers (verified=1).
-- Representative simulation rows are marked verified=0 to demonstrate the
-- "unverified" guardrail UI; live ingest replaces them.

DELETE FROM leaderboard_entries;
DELETE FROM provenance;
DELETE FROM benchmarks;
DELETE FROM models;
DELETE FROM datasets;
DELETE FROM papers;
DELETE FROM events;

-- Benchmarks
INSERT OR REPLACE INTO benchmarks (key, name, kind, comparability_notes) VALUES
 ('robochallenge', 'RoboChallenge Table30', 'real', 'Real-robot suite; committee-governed. Table30 retired 2026-05-27.'),
 ('roboarena', 'RoboArena', 'real', 'Crowd-sourced real-world pairwise comparisons on DROID.'),
 ('libero', 'LIBERO', 'sim', 'Known shortcut-solvability; scores not directly comparable across protocols.'),
 ('simplerenv', 'SimplerEnv', 'sim', 'Simulation proxy for real eval; protocol-sensitive.'),
 ('calvin', 'CALVIN', 'sim', 'Long-horizon language-conditioned manipulation in sim.'),
 ('maniskill', 'ManiSkill', 'sim', 'SAPIEN-based articulated manipulation.');

-- Models
INSERT OR REPLACE INTO models (slug, name, family, org, paper_arxiv_id, specs_json, updated_at) VALUES
 ('spirit-v15', 'Spirit v1.5', 'Spirit', 'Spirit AI', NULL, '{"type":"VLA"}', '2026-05-20'),
 ('pi05', 'π0.5', 'pi', 'Physical Intelligence', '2504.16054', '{"type":"VLA"}', '2026-04-01'),
 ('pi0', 'π0', 'pi', 'Physical Intelligence', '2410.24164', '{"type":"VLA"}', '2025-11-01'),
 ('openvla', 'OpenVLA', 'OpenVLA', 'Stanford', '2406.09246', '{"type":"VLA","params":"7B"}', '2025-09-01'),
 ('octo', 'Octo', 'Octo', 'UC Berkeley', '2405.12213', '{"type":"policy"}', '2025-08-01'),
 ('gr00t-n16', 'GR00T N1.6', 'GR00T', 'NVIDIA', NULL, '{"type":"VLA"}', '2026-01-05');

-- Provenance (explicit ids referenced by leaderboard_entries)
INSERT INTO provenance (id, source_key, url, snapshot_key, fetched_at, verbatim_excerpt, confidence, verified) VALUES
 (1, 'robochallenge', 'https://robochallenge.ai', NULL, '2026-05-20T00:00:00Z', 'Spirit v1.5 total 66.09, success 50.33%', 1.0, 1),
 (2, 'robochallenge', 'https://arxiv.org/abs/2510.17950', NULL, '2026-05-20T00:00:00Z', 'rc_baseline/pi0.5: 42.67% success (61.84)', 1.0, 1),
 (3, 'robochallenge', 'https://arxiv.org/abs/2510.17950', NULL, '2026-05-20T00:00:00Z', 'pi0: 28.33% success', 1.0, 1),
 (4, 'roboarena', 'https://robo-arena.github.io', NULL, '2026-05-20T00:00:00Z', 'Spirit AI tops RoboArena leaderboard', 0.8, 1),
 (5, 'allenai-vla', 'https://allenai.github.io/vla-evaluation-harness/leaderboard', NULL, '2026-05-20T00:00:00Z', 'representative LIBERO figure pending live ingest', 0.4, 0),
 (6, 'allenai-vla', 'https://allenai.github.io/vla-evaluation-harness/leaderboard', NULL, '2026-05-20T00:00:00Z', 'representative LIBERO figure pending live ingest', 0.4, 0),
 (7, 'allenai-vla', 'https://allenai.github.io/vla-evaluation-harness/leaderboard', NULL, '2026-05-20T00:00:00Z', 'representative LIBERO figure pending live ingest', 0.4, 0),
 (8, 'allenai-vla', 'https://allenai.github.io/vla-evaluation-harness/leaderboard', NULL, '2026-05-20T00:00:00Z', 'representative SimplerEnv figure pending live ingest', 0.4, 0),
 (9, 'allenai-vla', 'https://allenai.github.io/vla-evaluation-harness/leaderboard', NULL, '2026-05-20T00:00:00Z', 'representative π0.5 LIBERO figure pending live ingest', 0.4, 0);

-- Leaderboard entries
INSERT INTO leaderboard_entries (benchmark_key, model_slug, metric, score, success_rate, rank, evaluated_at, provenance_id, verified, comparability_flag) VALUES
 ('robochallenge', 'spirit-v15', 'success_rate', 66.09, 50.33, 1, '2026-05-20', 1, 1, 'Real-robot Table30; not comparable to simulation scores.'),
 ('robochallenge', 'pi05', 'success_rate', 61.84, 42.67, 2, '2026-05-15', 2, 1, 'Real-robot Table30; not comparable to simulation scores.'),
 ('robochallenge', 'pi0', 'success_rate', NULL, 28.33, 3, '2026-05-15', 3, 1, 'Real-robot Table30; not comparable to simulation scores.'),
 ('roboarena', 'spirit-v15', 'elo', NULL, NULL, 1, '2026-05-18', 4, 1, NULL),
 ('libero', 'pi05', 'success_rate', NULL, 91.0, 1, '2026-05-01', 9, 0, 'Simulation; representative, unverified — pending live ingest.'),
 ('libero', 'openvla', 'success_rate', NULL, 76.5, 1, '2026-05-01', 5, 0, 'Simulation; representative, unverified — pending live ingest.'),
 ('libero', 'pi0', 'success_rate', NULL, 85.2, 2, '2026-05-01', 6, 0, 'Simulation; representative, unverified — pending live ingest.'),
 ('libero', 'octo', 'success_rate', NULL, 71.0, 3, '2026-05-01', 7, 0, 'Simulation; representative, unverified — pending live ingest.'),
 ('simplerenv', 'openvla', 'success_rate', NULL, 64.0, 1, '2026-05-01', 8, 0, 'Simulation; representative, unverified — pending live ingest.');

-- Datasets (representative LeRobot index rows)
INSERT OR REPLACE INTO datasets (hub_id, name, robot_type, fps, cameras, episodes, downloads, license, source_key, updated_at, preview_key) VALUES
 ('lerobot/aloha_static_coffee', 'aloha_static_coffee', 'aloha', 50, 4, 50, 12000, 'apache-2.0', 'hf-datasets', '2026-05-01', NULL),
 ('lerobot/droid', 'droid', 'franka', 15, 3, 76000, 88000, 'mit', 'hf-datasets', '2026-04-20', NULL),
 ('lerobot/pusht', 'pusht', 'simulated', 10, 1, 206, 45000, 'apache-2.0', 'hf-datasets', '2026-03-15', NULL),
 ('lerobot/so100_pick', 'so100_pick', 'so100', 30, 2, 120, 9000, 'apache-2.0', 'hf-datasets', '2026-05-10', NULL),
 ('nvidia/PhysicalAI-Robotics', 'PhysicalAI-Robotics', 'gr00t', 30, 3, 5000, 33000, 'cc-by-4.0', 'hf-datasets', '2026-01-05', NULL);

-- Papers
INSERT OR REPLACE INTO papers (arxiv_id, title, abstract, summary_two_sentence, embodiment, tasks_json, benchmarks_json, published_at, classified_at) VALUES
 ('2510.17950', 'RoboChallenge: A Real-Robot Benchmark Suite', 'We introduce RoboChallenge, a committee-governed real-robot evaluation suite...', 'Introduces a committee-governed real-robot benchmark with 80k+ task executions. Establishes Table30 as a standardized real-world manipulation suite.', 'multi', '["manipulation"]', '["robochallenge"]', '2025-10-20', '2026-05-20'),
 ('2506.18123', 'RoboArena: Crowd-sourced Real-World Robot Evaluation', 'RoboArena enables pairwise real-world comparisons of robot policies on DROID...', 'A Chatbot-Arena-style platform for real-world robot policy comparison. Provides hard-to-game real-world signal via crowd-sourced pairwise battles.', 'franka', '["manipulation"]', '["roboarena"]', '2025-06-22', '2026-05-20');

-- Events
INSERT INTO events (kind, title, body, source_key, url, occurred_at) VALUES
 ('release', 'NVIDIA CES 2026: Cosmos 3, GR00T N1.6/N1.7, Isaac Lab-Arena', NULL, 'news', 'https://nvidianews.nvidia.com', '2026-01-05'),
 ('funding', 'Physical Intelligence raises $400M to scale generalist robot policies', NULL, 'robotics-rss', 'https://www.physicalintelligence.company', '2026-05-15'),
 ('release', 'Spirit AI tops both RoboArena and RoboChallenge', NULL, 'news', 'https://robochallenge.ai', '2026-05-18'),
 ('star', 'huggingface/lerobot momentum', NULL, 'github-repos', 'https://github.com/huggingface/lerobot', '2026-05-19');
