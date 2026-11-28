# CLAUDE.md — headfirst.tech

A neutral, AI-maintained scoreboard + atlas for embodied intelligence. This file
is the contract for AI coding agents extending the project. Read it before adding
a data source, a page, or an LLM step.

## Stack

- **Runtime:** Cloudflare Workers (one Worker does it all: SSR, API, cron, queue).
- **Render:** React Router v7 framework mode (`ssr: true`) — every content route
  is server-rendered for GEO. Interactive bits (charts) are hydration islands.
- **API:** Hono, mounted in `workers/app.ts` for `/api/*` and `/data/*`.
- **Storage:** D1 (structured records), KV (cache/cursors), R2 (raw provenance
  snapshots + open-data dumps). Ingestion is inline (cron → enrich → write), no
  message queue — keeps the project deployable on the Workers free plan.
- **LLM:** Workers AI (binding `AI`) or Anthropic Claude API (`LLM_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`) via `workers/llm/` — callers never depend on a concrete provider.
- **Validation:** Zod. All data contracts live in `shared/schema.ts`.

## Layout

```
app/                 React Router app (SSR)
  routes/*.tsx       one file per route; loader reads D1 via context.cloudflare.env
  components/        ui.tsx (design system), charts.tsx (client islands)
  lib/               utils, static editorial content
  app.css            Anthropic design tokens (Tailwind v4 @theme)
workers/
  app.ts             entry: fetch (Hono | RR) + scheduled + queue
  api.ts             Hono routes (/api, /data)
  db/index.ts        typed D1 query + upsert layer
  sources/
    *.ts             one modular SourceAdapter per data source
    models.ts        canonical cross-benchmark model alias registry
  pipeline/          ingest (scrape→R2→process), process (validate+enrich+write), enrich, digest
  llm/               provider abstraction + prompts
shared/schema.ts     Zod schemas + types (isomorphic; client + worker)
migrations/          D1 SQL
scripts/seed.sql     hand-initialized mirror data for local dev
```

## How to add a data source

1. Create `workers/sources/<name>.ts` exporting a `SourceAdapter`
   (`key`, `cadence`, `fetchRaw`, `normalize`). `normalize` must return
   `IngestRecord[]` validated by the Zod schema.
2. Register it in `workers/sources/index.ts`.
3. That's it — the pipeline archives raw to R2 (provenance), then enriches and
   upserts each record inline. One source failing degrades gracefully.

## How to add a page

1. Add `app/routes/<name>.tsx` with `meta`, `loader` (read D1 via
   `context.cloudflare.env.DB` using `workers/db`), and a default component.
2. Register the route in `app/routes.ts`.
3. Wrap loader queries in `safeQuery(...)` so a missing/empty table never 500s.
4. Render a `<SourceTag>` with source + date — provenance is a first-class UI element.

## Guardrails (non-negotiable)

- Every extracted number must carry a source URL + verbatim excerpt
  (`Provenance` in `shared/schema.ts`). No provenance → drop the row.
- Low-confidence rows: `verified: false`, rendered as "unverified", never as fact.
- Cross-benchmark scores are NOT directly comparable — carry a `comparabilityFlag`
  and surface it in the UI. Never present a single fake unified ranking.
- A second LLM pass (judge) gates any summary/digest before publish.

## Commands

```
npm run db:reset:local   # apply migrations + seed local D1
npm run dev              # local dev (Vite + Miniflare)
npm run typecheck        # react-router typegen && tsc
npm run lint
npm run test             # vitest
npm run check            # typegen + tsc + build + wrangler dry-run (CI gate)
```

## Design

Anthropic/Claude visual language: warm ivory canvas, clay/coral accent, editorial
serif headings, sans body, tabular monospace numerics (`.tnum`) for table
alignment. Neutral and restrained — it's a scoreboard, not a marketing site.
Tokens live in `app/app.css` (`@theme`).
