# CLAUDE.md — 头号前沿 · headfirst.tech

**头号前沿（headfirst.tech）— 具身智能第一站（First in Embodied AI）**：An AI-curated Chinese/English embodied-intelligence hot news hub + neutral cross-benchmark scoreboard & atlas running natively on Cloudflare Workers.

## Stack

- **Runtime:** Cloudflare Workers Paid (one Worker handles SSR, Hono API, cron ingestion, AI editorial enrichment, and webhook push).
- **Render:** React Router v7 framework mode (`ssr: true`), Chinese default (`zh`) with full EN toggle (`app/lib/i18n.ts`).
- **API:** Hono mounted in `workers/app.ts` for `/api/*` and `/data/*`.
- **Storage:** D1 (structured records + `news_items`), KV (cache, cursors, daily digest, daily LLM budget counter), R2 (raw provenance snapshots).
- **LLM:** `workers/llm/index.ts` — `LLM_PROVIDER=auto` prioritizes **DeepSeek** (`DEEPSEEK_API_KEY`, default `deepseek-chat`) with automatic failover to **Gemini** (`GEMINI_API_KEY`, default `gemini-3.5-flash-lite`), then Anthropic, then Workers AI. Guarded by `LLM_DAILY_LIMIT` in KV.
- **Validation:** Zod. All data contracts live in `shared/schema.ts`.

## Layout

```
app/
  routes/*.tsx       SSR routes: home (/), hot (/hot), digest (/digest), leaderboards,
                     datasets, models, papers, simulators, glossary, about, admin,
                     feed.xml, digest.rss, llms.txt, sitemap.xml, robots.txt
  components/        ui.tsx, NewsCard.tsx, charts.tsx, LanguageToggle.tsx
  lib/               i18n.ts (zh default), utils.ts, content.ts
  app.css            Warm ivory + clay editorial tokens (Tailwind v4 @theme)
workers/
  app.ts             entry: fetch (Hono | RR) + scheduled
  api.ts             Hono routes (/api/v1/*, /api/ingest/*, /api/admin/*, /data/*)
  db/index.ts        typed D1 queries + upserts (news, stories, leaderboards, datasets, papers)
  sources/
    news.ts          tiered Embodied AI RSS/Atom adapter (T1 / T1_5 / T2)
    *.ts             modular SourceAdapters (HF, arXiv, GitHub, RoboArena, RoboChallenge, AllenAI)
    models.ts        canonical cross-benchmark model alias registry
  pipeline/          ingest, process, enrich, news (scoring + clustering + external push), digest, notify, scheduled
  llm/               DeepSeek + Gemini + Anthropic + Workers AI providers & prompts
shared/schema.ts     Zod schemas, tier thresholds, and story heat scoring helpers
migrations/          D1 SQL (0001_init .. 0004_news_hub)
scripts/seed.sql     local dev seed data (leaderboards + clustered Chinese/English news)
```

## Guardrails (non-negotiable)

- Never fabricate companies, benchmarks, or numbers in news rewrites or leaderboard extractions.
- Every extracted leaderboard number carries a source URL + verbatim excerpt (`Provenance`). Low-confidence rows render as `unverified`.
- Cross-benchmark scores carry a `comparabilityFlag`.
- Daily digests pass a second-pass grounding judge before publish.
- Manual admin overrides (`manual_override = 1`) on `news_items` are never overwritten by automatic ingestion/enrichment.

## Operating Principles (Solo Part-Time + 95% AI Automation)

This project is operated by a **solo part-time maintainer (target ≤ 2h/week)** with **95% AI automation**. Every new feature or content workflow MUST pass this filter before implementation:

- **Automate production, distribution, and health monitoring**:
  - Data ingestion, scoring, clustering, daily digests, open-data snapshots (`open-data/` via GitHub Actions), and webhook/newsletter broadcasts must run unattended.
  - Prefer official APIs, RSS/Atom, GitHub Releases, and clean external push (`POST /api/ingest/items`) over brittle custom scrapers for high-anti-bot platforms.
  - Surface failures via passive alerts (only ping on broken feeds, schema drift, or budget limits); avoid dashboards that require daily manual checking.
- **Invest the 5% human effort only in non-replicable moats**:
  - **Exclusive, low-frequency structured tables** that cannot be scraped from generic RSS (e.g., real hardware pricing/shipping tracker, Demo authenticity audit, open-source VLA reproduction requirements).
  - **Weekly human editorial judgment** (brief opinionated commentary on top weekly stories) rather than competing on 24/7 breaking-news speed.
  - **Open-data & Agent/GEO distribution**: keep `open-data/` (auto-updated Markdown leaderboards + CC-BY JSON), `/llms.txt`, and public `/api/v1/*` crisp so GitHub, Hugging Face, search engines, and AI Agents continuously drive passive traffic and community PRs.
- **Explicit anti-goals (do not build)**:
  - No 24/7 breaking-news race against full-time media teams.
  - No fragile anti-bot scrapers for closed social platforms that demand weekend maintenance.
  - No heavy two-way community chat/forum moderation; stick to one-way high-signal broadcasts (site, RSS, weekly digest, webhook bots, GitHub PR/Issue QC).

## Commands

```bash
npm run db:reset:local   # apply migrations + seed local D1
npm run dev              # local dev (Vite + Miniflare)
npm run typecheck        # react-router typegen && tsc
npm run lint
npm run test             # vitest
npm run check            # typecheck + lint + test + build + wrangler dry-run
```
