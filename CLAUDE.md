# CLAUDE.md — 头号前沿 · headfirst.tech

**头号前沿（headfirst.tech）— 具身智能第一站（First in Embodied AI）**：An AI-curated Chinese/English embodied-intelligence hot news hub + neutral cross-benchmark scoreboard & atlas running natively on Cloudflare Workers.

## Stack

- **Runtime:** Cloudflare Workers Paid (one Worker handles SSR, Hono API, cron ingestion, AI editorial enrichment, and webhook push).
- **Render:** React Router v7 framework mode (`ssr: true`), Chinese default (`zh`) with full EN toggle (`app/lib/i18n.ts`).
- **API:** Hono mounted in `workers/app.ts` for `/api/*` and `/data/*`.
- **Storage:** D1 (structured records + `news_items`), KV (cache, cursors, daily digest, daily LLM budget counter), R2 (raw provenance snapshots).
- **LLM:** `workers/llm/index.ts` — `LLM_PROVIDER=auto` prioritizes **DeepSeek** (`DEEPSEEK_API_KEY`, default `deepseek-chat`) with automatic failover to **Gemini** (`GEMINI_API_KEY`, default `gemini-2.5-flash`), then Anthropic, then Workers AI. Guarded by `LLM_DAILY_LIMIT` in KV.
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

## Commands

```bash
npm run db:reset:local   # apply migrations + seed local D1
npm run dev              # local dev (Vite + Miniflare)
npm run typecheck        # react-router typegen && tsc
npm run lint
npm run test             # vitest
npm run check            # typecheck + lint + test + build + wrangler dry-run
```
