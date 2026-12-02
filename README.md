# 头号前沿 · headfirst.tech

**具身智能第一站（First in Embodied AI）** — 一个运行在 **Cloudflare Workers 付费版（\$5/月）** 的 AI 驱动具身智能热点资讯站与跨基准数据图谱：

- **每日精选与热点榜（`/` · `/hot`）**：按 T1（一手官方）/ T1.5（前沿开源）/ T2（行业媒体）分级抓取具身资讯，由 **DeepSeek（优先）+ Gemini（自动故障切换）** 评分精选、撰写中文答案先行标题与推荐理由，并跨源聚簇计算事件热度（“另外 N 家也报道了”）。
- **具身日报与多端分发（`/digest` · `/feed.xml` · `/digest.rss` · `/llms.txt`）**：自动编排并事实核验的具身日报，开放给读者与 AI Agent 的 JSON API（`/api/v1/news` · `/api/v1/hot`）与可选飞书/钉钉群每日推送。
- **具身垂类数据护城河（`/leaderboards` · `/datasets` · `/models` · `/papers` · `/simulators`）**：跨厂商真实世界与仿真机器人策略榜单（RoboArena、RoboChallenge、AllenAI VLA）、Hugging Face LeRobot 数据集浏览器、arXiv `cs.RO` 自动分类论文流与 CC-BY 开放数据转储。
- **轻量运营后台（`/admin`）**：一键触发抓取/AI 精选/日报生成、手动录入或外部推送公众号与 X 资讯（`POST /api/ingest/items`）、调整评分与精选状态、查看 LLM 每日调用配额。
- **每日自动更新的开放数据与榜单快照（[`open-data/`](./open-data/README.md)）**：GitHub Actions 每日自动从线上拉取最新跨基准榜单、热点事件、LeRobot 数据集与 arXiv 论文，生成可读 Markdown 榜单与 CC-BY-4.0 JSON 快照。

Built on **React Router v7 (SSR) + Hono + Cloudflare Workers (D1 / KV / R2 / Workers AI)**.

## Architecture

```
 embodied news feeds (T1/T1.5/T2) ──cron / POST /api/ingest/items──► D1 news_items
 HF · arXiv · GitHub · Leaderboards                                        │
                                                                           ▼
                                               DeepSeek (primary) → Gemini (fallback) → Workers AI
                                               score + Chinese rewrite + story clustering + daily digest
                                                                           │
   React Router SSR (/, /hot, /digest, /leaderboards, /admin) ◄── D1/KV ── Hono /api/v1 + /data + RSS
```

## Develop

```bash
npm install
npm run db:reset:local   # apply migrations (0001–0004) + seed local D1
npm run dev              # http://localhost:5173
```

## Quality gates

```bash
npm run typecheck   # react-router typegen && tsc
npm run lint
npm run test        # vitest (adapters, LLM providers, clustering, APIs)
npm run check       # typecheck + lint + tests + build + Wrangler dry run
```

## Deploy (Cloudflare Workers Paid)

### Option A: Automated via GitHub Actions (Recommended)

Merges to `main` (and manual runs of **Actions → Deploy**) automatically run checks, apply remote D1 migrations, and deploy via `.github/workflows/deploy.yml`:

1. In **Cloudflare Dashboard → Workers & Pages → `headfirst` → Settings → Variables and Secrets**, add your runtime secrets once:
   - `CF_ACCESS_TEAM_DOMAIN` (your Zero Trust team domain, e.g. `myteam.cloudflareaccess.com`)
   - `CF_ACCESS_AUD` (Cloudflare Access Application Audience tag protecting `/admin*` and `/api/admin*`)
   - `CF_ACCESS_ALLOWED_EMAILS` (**required** comma-separated finite admin email allowlist — fail-closed)
   - `DEEPSEEK_API_KEY` (primary Chinese editorial LLM)
   - `GEMINI_API_KEY` (automatic failover LLM)
   - `INGEST_TOKEN` (headless external push token for `POST /api/ingest/items`)
   - Optional: `ADMIN_TOKEN` (programmatic CLI fallback; omit or set `ADMIN_DISABLE_BEARER=true` for Zero-Trust-only), `GITHUB_TOKEN`, `FEISHU_WEBHOOK_URL`, `DINGTALK_WEBHOOK_URL`
2. In **GitHub Repo → Settings → Secrets and variables → Actions**, add:
   - `CLOUDFLARE_API_TOKEN` (Workers Scripts Edit + D1 Edit permissions)
   - `CLOUDFLARE_ACCOUNT_ID` (your Cloudflare Account ID)
3. Merge to `main` or click **Actions → Deploy → Run workflow**.

### Option B: Manual local deploy

1. Apply D1 migrations (including `0004_news_hub.sql`):

```bash
npx wrangler d1 migrations apply headfirst --remote
```

2. Configure Worker secrets (keep the secrets file outside the repository):

```env
ADMIN_TOKEN=your-strong-admin-token
INGEST_TOKEN=your-external-push-token
DEEPSEEK_API_KEY=sk-...
GEMINI_API_KEY=AIza...
# Optional:
# GITHUB_TOKEN=ghp_...
# FEISHU_WEBHOOK_URL=https://open.feishu.cn/open-apis/bot/v2/hook/...
# DINGTALK_WEBHOOK_URL=https://oapi.dingtalk.com/robot/send?access_token=...
```

3. Deploy:

```bash
npm run deploy -- --secrets-file /path/to/worker-secrets.env
```

By default `wrangler.json` sets `LLM_PROVIDER=auto`, which prioritizes **DeepSeek** (`deepseek-chat`) and automatically falls back to **Gemini** (`gemini-2.5-flash`) → Anthropic → Workers AI if a provider errors or is not configured. Daily LLM calls are guarded by `LLM_DAILY_LIMIT` (default `400`).

## APIs & Feeds

- **Public News & Hot API**: `GET /api/v1/news?mode=featured|all&category=...&q=...` · `GET /api/v1/hot`
- **External Push API** (WeChat OA / X / RSSHub / n8n): `POST /api/ingest/items?enrich=1` with `Authorization: Bearer <INGEST_TOKEN>`
- **Admin APIs** (`Authorization: Bearer <ADMIN_TOKEN>`):
  - `POST /api/ingest/:bucket` (`?source=embodied-news`)
  - `POST /api/news/enrich?limit=10`
  - `POST /api/digest/generate`
  - `POST /api/notify/daily`
  - `GET /api/admin/status` · `GET /api/admin/news` · `PATCH /api/admin/news/:id`
  - `GET /api/admin/issues` · `PATCH /api/admin/issues/:id`
- **Feeds & Agent Discovery**: `/feed.xml` · `/digest.rss` · `/llms.txt` · `/data/index.json` (CC-BY-4.0)

## Routes

`/` curated feed · `/hot` hot stories board · `/digest` daily briefing · `/leaderboards` · `/datasets` · `/models` (+ `/models/:slug`) · `/papers` · `/simulators` · `/glossary` · `/about` · `/admin` · `/feed.xml` · `/digest.rss` · `/llms.txt` · `/sitemap.xml` · `/robots.txt`.
