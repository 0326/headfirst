# headfirst.tech

A neutral, AI-maintained **scoreboard + atlas for embodied intelligence**:
cross-benchmark robot-policy leaderboards, a live dataset index, a classified
arXiv paper stream, and a weekly digest — every fact carries a source and a date.

Built on **React Router v7 (SSR) + Hono + Cloudflare Workers**. One Worker renders
the site, serves the API, and runs the scheduled ingestion pipeline.

## Architecture

```
 data sources ──cron──► ingest (scrape → R2 snapshot → process)
 HF · arXiv · GitHub          │
 RoboArena · RoboChallenge    ▼
 AllenAI              process: validate → LLM enrich + guardrails → D1
                                                   │
   React Router SSR loaders ◄── D1 ── Hono /api + /data (CC-BY dumps)
   (islands: charts, report-issue)
```

- **D1** — normalized records (datasets, models, papers, benchmarks, leaderboard
  entries, provenance, events, issue reports).
- **R2** — raw provenance snapshots + open-data dumps.
- **KV** — scrape cursors, cache, the judged weekly digest.
- **Workers AI** — paper classification, digest drafting, judge QC (swappable;
  Claude API is the upgrade path).

Ingestion runs inline in the cron handler (no message queue) so the project
deploys on the Workers **free** plan.

Every extracted number carries a source URL + verbatim excerpt; numbers absent
from their excerpt are flagged **unverified** rather than published as fact, and
cross-benchmark scores carry a "not directly comparable" honesty flag.

See [CLAUDE.md](CLAUDE.md) for conventions (how to add a source / a page).

## Develop

```bash
npm install
npm run db:reset:local   # apply migrations + seed the local D1 mirror
npm run dev              # http://localhost:5173
```

`npm run dev` uses local D1, KV and R2 bindings. The seed command replaces the
existing seed tables, so use it when initializing or deliberately resetting local data.

## Quality gates

```bash
npm run typecheck   # react-router typegen && tsc
npm run lint
npm run test        # vitest (adapters + guardrails)
npm run check       # typecheck + lint + tests + build + Wrangler dry run
```

## Deploy (Cloudflare)

The production D1, KV and R2 bindings are set in `wrangler.json`. If you deploy
into another Cloudflare account, provision those resources there and update the
binding targets first.

```bash
npx wrangler d1 migrations apply headfirst --remote
npm run deploy -- --secrets-file /path/to/worker-secrets.env
```

Keep the secrets file outside the repository and set `ADMIN_TOKEN` in it. Once
the Worker secret is in place, subsequent deploys can use `npm run deploy`.
Manual requests to `POST /api/ingest/:bucket` and `POST /api/digest/generate`
require an `Authorization: Bearer <token>` header. For local testing, set a
separate token in the Git-ignored `.dev.vars` file.

Add `?source=<adapter-key>` to a manual ingestion request to rerun one source.
The response records the source status, counts, and any failed stage. Scheduled
runs emit the same summary in Workers Logs as `ingestion.completed`.

Use `scripts/seed.sql` for local development. It deletes existing rows before
loading sample records.

## Open data

Dumps are published under `/data` (CC-BY-4.0): `/data/index.json`,
`/data/datasets.json`, `/data/models.json`, `/data/papers.json`,
`/data/leaderboard.json`. When storage is unavailable, dump endpoints return
a non-cacheable JSON `503`. Export a Hugging Face mirror with:

```bash
BASE_URL=https://headfirst.tech npm run export:mirror   # -> ./mirror/
```

## Routes

`/` dashboard · `/leaderboards` (real / sim / aggregate + sim-vs-real scatter) ·
`/datasets` · `/models` (+ `/models/:slug`) · `/papers` · `/simulators` ·
`/glossary` · `/digest` · `/digest.rss` · `/about` · `/sitemap.xml` · `/robots.txt`.
