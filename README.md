# headfirst.tech

A neutral, AI-maintained **scoreboard + atlas for embodied intelligence**:
cross-benchmark robot-policy leaderboards, a live dataset index, a classified
arXiv paper stream, and a weekly digest — every fact carries a source and a date.

Built on **React Router v7 (SSR) + Hono + Cloudflare Workers**. One Worker does
it all: server-rendered pages (for GEO), the API, the cron-driven scraping
pipeline, and the queue consumer.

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

## Quality gates

```bash
npm run typecheck   # react-router typegen && tsc
npm run lint
npm run test        # vitest (adapters + guardrails)
npm run check       # typegen + tsc + build + wrangler dry-run (CI gate)
```

## Deploy (Cloudflare)

First provision the resources and put their real ids in `wrangler.json`:

```bash
npx wrangler d1 create headfirst
npx wrangler kv namespace create CACHE
npx wrangler r2 bucket create headfirst-snapshots
npx wrangler d1 migrations apply headfirst --remote
npm run deploy
```

Paste the printed `database_id` (D1) and `id` (KV) into `wrangler.json` before
deploying — the committed values are placeholders. All four bindings (D1, KV,
R2, Workers AI) are available on the free plan.

## Open data

Dumps are published under `/data` (CC-BY-4.0): `/data/index.json`,
`/data/datasets.json`, `/data/models.json`, `/data/papers.json`,
`/data/leaderboard.json`. Export a Hugging Face mirror with:

```bash
BASE_URL=https://headfirst.tech npm run export:mirror   # -> ./mirror/
```

## Routes

`/` dashboard · `/leaderboards` (real / sim / aggregate + sim-vs-real scatter) ·
`/datasets` · `/models` (+ `/models/:slug`) · `/papers` · `/simulators` ·
`/glossary` · `/digest` · `/about` · `/sitemap.xml` · `/robots.txt`.
