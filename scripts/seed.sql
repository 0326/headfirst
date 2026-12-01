-- Hand-initialized mirror for local dev (头号前沿 · headfirst.tech — 具身智能第一站).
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
DELETE FROM news_items;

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
 ('release', 'NVIDIA CES 2026: Cosmos 3, GR00T N1.6/N1.7, Isaac Lab-Arena', NULL, 'news', 'https://nvidianews.nvidia.com', '2026-11-28T08:00:00Z'),
 ('funding', 'Physical Intelligence raises $400M to scale generalist robot policies', NULL, 'robotics-rss', 'https://www.physicalintelligence.company', '2026-11-29T06:00:00Z'),
 ('release', 'Spirit AI tops both RoboArena and RoboChallenge', NULL, 'news', 'https://robochallenge.ai', '2026-11-30T02:00:00Z'),
 ('star', 'huggingface/lerobot momentum', NULL, 'github-repos', 'https://github.com/huggingface/lerobot', '2026-11-30T05:00:00Z');

-- Curated Embodied AI News Items (demonstrating multi-source story clustering, AI scoring, and Chinese editorial copy)
INSERT INTO news_items (
	url_hash, url, source_key, source_name, source_tier, category,
	raw_title, raw_body, title_zh, summary_zh, reason_zh, title_en, summary_en,
	tags_json, entities_json, ai_score, is_featured, story_key, heat_score,
	published_at, fetched_at, enriched_at, manual_override
) VALUES
(
	'seed_pi05_release',
	'https://www.physicalintelligence.company/blog/pi05',
	'physical-intelligence',
	'Physical Intelligence',
	'T1',
	'model',
	'π0.5: a Vision-Language-Action Model with Open-World Generalization',
	'Physical Intelligence introduces π0.5, a VLA trained with heterogeneous multi-robot data and high-level subtask prediction that generalizes to unseen homes.',
	'Physical Intelligence 发布 π0.5 通用 VLA 模型，首次实现未见过家庭环境的零样本长程操作',
	'Physical Intelligence 正式推出 π0.5 视觉-语言-动作模型，通过异构多机器人数据联合训练与高层子任务规划，在全新真实家庭厨房与卧室场景中完成整理、擦拭等长程任务。相比 π0，真机泛化成功率显著提升。',
	'π0.5 给出了 VLA 从受控实验室走向未见过真实家庭场景的完整训练范式与真机基准数据，对机器人基础模型路线具有风向标意义。',
	'Physical Intelligence unveils π0.5 VLA for open-world home generalization',
	'π0.5 combines heterogeneous multi-robot co-training with hierarchical subtask prediction to generalize to unseen real homes.',
	'["VLA","真机泛化","具身大模型"]',
	'["Physical Intelligence","π0.5"]',
	92,
	1,
	'st-2026-11-30-pi05',
	1820,
	'2026-11-30T08:30:00Z',
	'2026-11-30T08:35:00Z',
	'2026-11-30T08:36:00Z',
	0
),
(
	'seed_pi05_trr',
	'https://www.therobotreport.com/physical-intelligence-pi05-open-world-vla',
	'therobotreport',
	'The Robot Report',
	'T2',
	'model',
	'Physical Intelligence demonstrates π0.5 generalizing across unseen homes',
	'Industry analysis of Physical Intelligence π0.5 release and how cross-embodiment data lowers home robot deployment barriers.',
	'The Robot Report 解读 π0.5：异构数据混训如何降低家庭机器人泛化门槛',
	'报道梳理了 π0.5 在未见过家庭环境中的真机测试细节，并对比了当前主流人形与轮式操作平台在数据采集成本上的取舍。',
	'从产业落地视角补充了 π0.5 与其他通用策略的数据效率对比。',
	'The Robot Report analysis: how π0.5 lowers home robot generalization barriers',
	'Industry breakdown of π0.5 cross-embodiment co-training and deployment economics.',
	'["VLA","产业解读"]',
	'["Physical Intelligence","π0.5"]',
	76,
	1,
	'st-2026-11-30-pi05',
	1820,
	'2026-11-30T09:15:00Z',
	'2026-11-30T09:20:00Z',
	'2026-11-30T09:21:00Z',
	0
),
(
	'seed_nvidia_gr00t',
	'https://blogs.nvidia.com/blog/isaac-gr00t-cosmos-robotics',
	'nvidia-blog',
	'NVIDIA Robotics',
	'T1',
	'firsthand',
	'NVIDIA Expands Physical AI Stack with GR00T N1.6, Cosmos 3, and Isaac Lab-Arena',
	'NVIDIA announces major updates to its open humanoid foundation model GR00T N1.6, Cosmos 3 world foundation model, and Isaac Lab-Arena benchmark suite.',
	'NVIDIA 升级物理 AI 全家桶：推出 GR00T N1.6 人形基础模型、Cosmos 3 世界模型与 Isaac Lab-Arena',
	'NVIDIA 公布物理 AI 全栈更新，开放 GR00T N1.6 人形策略模型权重与 Cosmos 3 物理世界模型，并上线面向大规模并行仿真评测的 Isaac Lab-Arena。多家头部人形机器人厂商已宣布接入。',
	'覆盖从世界模型合成数据、仿真评测到人形策略微调的完整链路，直接影响国内外具身团队的底层工具选型。',
	'NVIDIA expands Physical AI stack with GR00T N1.6, Cosmos 3, and Isaac Lab-Arena',
	'Open humanoid foundation model updates alongside Cosmos 3 world models and Isaac Lab-Arena simulation benchmarks.',
	'["世界模型","人形机器人","仿真器"]',
	'["NVIDIA","GR00T N1.6","Cosmos 3"]',
	90,
	1,
	'st-2026-11-30-nvidia-gr00t',
	1640,
	'2026-11-30T06:20:00Z',
	'2026-11-30T06:30:00Z',
	'2026-11-30T06:31:00Z',
	0
),
(
	'seed_nvidia_ieee',
	'https://spectrum.ieee.org/nvidia-cosmos-gr00t-humanoid-stack',
	'ieee-robotics',
	'IEEE Spectrum',
	'T2',
	'hardware',
	'Inside NVIDIA’s Bet on World Models for Humanoid Robots',
	'IEEE Spectrum examines how synthetic video rollouts from Cosmos 3 pair with real teleoperation datasets for GR00T training.',
	'IEEE Spectrum 深度评析：NVIDIA 为何押注世界模型补齐人形机器人真机数据缺口',
	'文章拆解了 Cosmos 3 合成物理视频与真机遥操作数据混训的实际增益，并指出灵巧手接触力学仿真仍是 sim-to-real 的核心难点。',
	'客观呈现世界模型合成数据在真机迁移中的能力边界，避免盲目乐观。',
	'Inside NVIDIA’s bet on world models for humanoid robots',
	'Deep dive into pairing Cosmos 3 synthetic rollouts with real teleop data and remaining sim-to-real bottlenecks.',
	'["世界模型","Sim-to-Real"]',
	'["NVIDIA","Cosmos 3","GR00T"]',
	78,
	1,
	'st-2026-11-30-nvidia-gr00t',
	1640,
	'2026-11-30T07:10:00Z',
	'2026-11-30T07:15:00Z',
	'2026-11-30T07:16:00Z',
	0
),
(
	'seed_lerobot_v04',
	'https://github.com/huggingface/lerobot/releases/tag/v0.4.0',
	'gh-lerobot',
	'GitHub · LeRobot',
	'T1_5',
	'opensource',
	'huggingface/lerobot v0.4.0: Unified Dataset v3 Format and Async Policy Inference',
	'LeRobot v0.4.0 ships Dataset v3 streaming format, native SO-101 / ALOHA hardware support, and low-latency async inference.',
	'Hugging Face LeRobot 发布 v0.4.0：升级 Dataset v3 流式格式并支持低延迟异步推理',
	'LeRobot v0.4.0 正式发布，引入更高效的 Dataset v3 存储格式以应对万级机器人数据集增长，新增 SO-101 与双臂 ALOHA 原生驱动，并通过异步动作分块推理降低真机控制延迟。',
	'LeRobot 已成开源具身生态事实标准，本次 v0.4.0 对数据管线和端侧推理延迟有直接工程收益。',
	'Hugging Face LeRobot v0.4.0 introduces Dataset v3 and async policy inference',
	'Adds Dataset v3 streaming format, SO-101/ALOHA drivers, and low-latency asynchronous action-chunk inference.',
	'["开源框架","数据集","端侧推理"]',
	'["Hugging Face","LeRobot"]',
	84,
	1,
	'st-2026-11-29-lerobot-v04',
	1290,
	'2026-11-29T18:40:00Z',
	'2026-11-29T18:45:00Z',
	'2026-11-29T18:46:00Z',
	0
),
(
	'seed_spirit_sota',
	'https://robochallenge.ai',
	'robochallenge',
	'RoboChallenge',
	'T1',
	'paper',
	'Spirit v1.5 Tops RoboChallenge Table30 and RoboArena Real-Robot Leaderboards',
	'Spirit AI achieves 50.33% real-world task success rate (66.09 score) on RoboChallenge Table30 while leading RoboArena.',
	'Spirit v1.5 同时登顶 RoboChallenge Table30 与 RoboArena 两大真机评测榜单',
	'在 Dexmal 与 Hugging Face 联合维护的真机基准 RoboChallenge Table30 上，Spirit v1.5 取得 50.33% 成功率（总分 66.09），领先基线 π0.5 约 7.6 个百分点，并在众包真机盲测 RoboArena 同步居首。',
	'跨两大独立真机评测体系双榜登顶，是近期少见的高可信度真机泛化实证，可在头号前沿「榜单」页查看完整对比。',
	'Spirit v1.5 tops both RoboChallenge Table30 and RoboArena real-robot boards',
	'Reaches 50.33% success rate (66.09 score) on Table30 while leading pairwise real-world DROID evaluations on RoboArena.',
	'["真机评测","VLA","SOTA"]',
	'["Spirit AI","RoboChallenge","RoboArena"]',
	87,
	1,
	'st-2026-11-29-spirit-sota',
	1380,
	'2026-11-29T14:20:00Z',
	'2026-11-29T14:25:00Z',
	'2026-11-29T14:26:00Z',
	0
);
