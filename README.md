<div align="center">

# headfirst.tech · 头号前沿

**First in Embodied AI — Neutral Cross-Benchmark Scoreboard, Open Dataset Atlas & AI-Curated Intelligence Hub**

[![Live Site](https://img.shields.io/badge/Live-headfirst.tech-2563eb?style=flat-square)](https://headfirst.tech)
[![Open Data](https://img.shields.io/badge/Open%20Data-CC--BY--4.0-16a34a?style=flat-square)](./open-data/README.md)
[![Daily Mirror](https://img.shields.io/badge/Snapshot-Auto--Updated%20Daily-0f172a?style=flat-square)](./.github/workflows/open-data-mirror.yml)
[![Runtime](https://img.shields.io/badge/Cloudflare-Workers%20SSR-f38020?style=flat-square)](https://workers.cloudflare.com)

**English** · [简体中文](./README.zh-CN.md) · [Live Site](https://headfirst.tech) · [Open Data & Scoreboard](./open-data/README.md) · [`/llms.txt`](https://headfirst.tech/llms.txt)

</div>

---

## Overview

**headfirst.tech** (*头号前沿 · 具身智能第一站*) is an open-data, AI-maintained intelligence hub for **Embodied AI & Physical Intelligence**. It unifies fragmented robot policy benchmarks, Hugging Face LeRobot datasets, arXiv `cs.RO` VLA papers, and tiered frontier news into a single neutral, provenance-backed platform running on **Cloudflare Workers Paid (\$5/month)**.

### Why headfirst.tech?

- **Neutral Cross-Benchmark Scoreboard**: Aggregates real-world (**RoboArena**, **RoboChallenge Table30 / V2**) and simulation (**CALVIN**, **LIBERO**, **ManiSkill2**, **SimplerEnv** via AllenAI harness) results side-by-side — with explicit comparability warnings (`comparabilityFlag`) and verbatim source provenance (`Provenance`).
- **Live Embodied Data Atlas**: Tracks Hugging Face **LeRobot** & robotics datasets (robot type, FPS, cameras, episodes, downloads, license), canonical cross-benchmark VLA models, simulators, and auto-classified arXiv `cs.RO` papers.
- **High-Signal Tiered News & Story Clustering**: Ingests official labs (`T1`), core open-source repos (`T1.5`), and global robotics/tech media (`T2`). Uses **DeepSeek (primary) + Gemini (automatic failover)** to score, filter noise, write bilingual summaries, cluster multi-source coverage, and publish grounding-verified daily digests.
- **Open Data & Agent-Native Distribution**: Every dataset, leaderboard row, and hot story is exported daily to [`open-data/`](./open-data/README.md) (CC-BY-4.0) and exposed via clean public JSON APIs (`/api/v1/*`, `/data/*`), RSS feeds, and `/llms.txt`.

---

## Core Modules

| Surface | Route | Description |
| :--- | :--- | :--- |
| **Curated Feed & Hot Board** | `/` · `/hot` | Tiered embodied AI news with AI scoring, bilingual rewrites, and cross-source heat clustering |
| **Daily Digest** | `/digest` | Grounding-verified daily briefing with Feishu / DingTalk webhook & RSS broadcast |
| **Cross-Benchmark Leaderboards** | `/leaderboards` | Real-world vs. simulation VLA policy scoreboard with provenance excerpts and honesty flags |
| **Dataset Explorer** | `/datasets` | Live Hugging Face LeRobot & robotics dataset browser filterable by robot type, FPS, and episodes |
| **Model & Paper Indexes** | `/models` · `/papers` | Canonical VLA model profiles (`/models/:slug`) and auto-classified arXiv `cs.RO` paper stream |
| **Simulators & Glossary** | `/simulators` · `/glossary` | Comparison matrix of physics/embodied simulators and structured terminology reference |
| **Daily Open-Data Snapshot** | [`open-data/`](./open-data/README.md) | Auto-committed Markdown scoreboard + CC-BY-4.0 JSON dumps updated daily via GitHub Actions |
| **Operations Console** | `/admin` | Cloudflare Access–protected moderation, manual overrides, one-click ingestion, and LLM budget monitor |

---

## Architecture

```text
  T1 / T1.5 / T2 Feeds (Labs · GitHub · Press) ──cron / POST /api/ingest/items──► Cloudflare D1
  HF Datasets · arXiv cs.RO · Leaderboards                                            │
                                                                                      ▼
                                         DeepSeek (primary) → Gemini (failover) → Workers AI
                                         scoring · bilingual rewrite · clustering · grounded digest
                                                                                      │
     React Router v7 SSR (/, /hot, /leaderboards, ...) ◄── D1 / KV / R2 ── Hono (/api/v1, /data, RSS)
                                                                                      │
                                                      GitHub Actions (daily) ──► open-data/ (MD + JSON)
```

**Tech Stack**: React Router v7 (SSR) · Hono · Cloudflare Workers (D1, KV, R2, Workers AI) · Tailwind CSS v4 · Zod · Vitest

---

## Open Data & Daily Scoreboard (`open-data/`)

A GitHub Actions workflow ([`open-data-mirror.yml`](./.github/workflows/open-data-mirror.yml)) exports fresh snapshots from `https://headfirst.tech` every day at **02:00 UTC** and commits them directly to [`open-data/`](./open-data/README.md):

- **Human-readable scoreboards**: [`open-data/README.md`](./open-data/README.md) (English) · [`open-data/README.zh-CN.md`](./open-data/README.zh-CN.md) (简体中文)
- **Machine-readable CC-BY-4.0 dumps**: `leaderboard.json`, `models.json`, `datasets.json`, `papers.json`, `news.json`, `hot.json`, `manifest.json`

To export a snapshot manually:

```bash
BASE_URL=https://headfirst.tech node scripts/export-mirror.mjs
```

---

## Public APIs, Feeds & Agent Discovery

- **Public JSON APIs**:
  - `GET /api/v1/news?mode=featured|all&category=...&q=...&limit=30`
  - `GET /api/v1/hot?limit=15`
  - `GET /data/index.json` (CC-BY-4.0 dump index: `news.json`, `datasets.json`, `models.json`, `papers.json`, `leaderboard.json`)
- **Feeds & AI Discovery**:
  - `/llms.txt` · `/llms-full.txt` · `/feed.xml` · `/digest.rss` · `/sitemap.xml` · `/news-sitemap.xml`
- **External Push Ingestion** (WeChat OA / X / RSSHub / n8n):
  - `POST /api/ingest/items?enrich=1` (`Authorization: Bearer <INGEST_TOKEN>`)

---

## Local Development

```bash
npm install
npm run db:reset:local   # apply D1 migrations (0001–0004) + seed local database
npm run dev              # start local dev server at http://localhost:5173
```

### Quality Gates

```bash
npm run typecheck   # react-router typegen && tsc
npm run lint        # eslint
npm run test        # vitest (adapters, LLM failover, clustering, APIs)
npm run check       # typecheck + lint + test + build + wrangler dry-run
```

---

## Deployment (Cloudflare Workers Paid)

### Option A: Automated via GitHub Actions (Recommended)

Merges to `main` (and manual runs of **Actions → Deploy**) automatically verify, apply remote D1 migrations, and deploy via [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) (commits touching only `open-data/**` are automatically ignored):

1. Configure runtime secrets in **Cloudflare Dashboard → Workers & Pages → `headfirst` → Settings → Variables and Secrets**:
   - **Admin Zero Trust**: `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `CF_ACCESS_ALLOWED_EMAILS` (fail-closed allowlist)
   - **LLM Providers**: `DEEPSEEK_API_KEY` (primary), `GEMINI_API_KEY` (automatic failover)
   - **External Push**: `INGEST_TOKEN`
   - **Optional**: `ADMIN_TOKEN` (or `ADMIN_DISABLE_BEARER=true` for Zero-Trust-only), `GITHUB_TOKEN`, `FEISHU_WEBHOOK_URL`, `DINGTALK_WEBHOOK_URL`
2. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in **GitHub Repo → Settings → Secrets and variables → Actions**.
3. Push to `main` or trigger **Actions → Deploy**.

### Option B: Manual Deploy via Wrangler

```bash
npx wrangler d1 migrations apply headfirst --remote
npm run deploy -- --secrets-file /path/to/worker-secrets.env
```

> `wrangler.json` sets `LLM_PROVIDER=auto` (DeepSeek → Gemini → Anthropic → Workers AI) with a daily KV budget guard (`LLM_DAILY_LIMIT`, default `400`).

---

## Data Integrity & Operating Guardrails

- **Provenance or Drop**: Every extracted benchmark number requires a source URL + verbatim excerpt; low-confidence rows render as `unverified`.
- **Honesty Layer**: Cross-benchmark comparisons always carry a `comparabilityFlag`.
- **Grounded Digests**: Daily briefings pass a second-pass grounding judge before publication.
- **Community QC**: Found a wrong score or missing model? Open a GitHub Issue or use the report button on [headfirst.tech](https://headfirst.tech/leaderboards).

---

## License

- **Open Data (`open-data/` & `/data/*.json`)**: [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/) (attribution to `headfirst.tech`).
- **Source Code**: See repository terms.
