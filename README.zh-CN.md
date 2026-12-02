<div align="center">

# 头号前沿 · headfirst.tech

**具身智能第一站（First in Embodied AI）— 中立的跨基准榜单计分板、开放数据图谱与 AI 驱动热点资讯站**

[![线上站点](https://img.shields.io/badge/线上站点-headfirst.tech-2563eb?style=flat-square)](https://headfirst.tech)
[![开放数据](https://img.shields.io/badge/开放数据-CC--BY--4.0-16a34a?style=flat-square)](./open-data/README.zh-CN.md)
[![每日自动同步](https://img.shields.io/badge/数据快照-每日自动更新-0f172a?style=flat-square)](./.github/workflows/open-data-mirror.yml)
[![运行架构](https://img.shields.io/badge/Cloudflare-Workers%20SSR-f38020?style=flat-square)](https://workers.cloudflare.com)

[English](./README.md) · **简体中文** · [访问线上站点](https://headfirst.tech) · [每日开放数据与榜单](./open-data/README.zh-CN.md) · [`/llms.txt`](https://headfirst.tech/llms.txt)

</div>

---

## 项目简介

**头号前沿（headfirst.tech）** 是一个面向**具身智能与物理 AI（Embodied AI / Physical Intelligence）**的开放数据与 AI 自维护情报站。它将分散在各厂商与学术孤岛中的机器人策略榜单、Hugging Face LeRobot 数据集、arXiv `cs.RO` 论文以及分级行业资讯整合到一个中立、可溯源的平台，全栈运行在 **Cloudflare Workers 付费版（\$5/月）** 之上。

### 核心特色

- **中立跨基准计分板**：并排聚合真实世界榜单（**RoboArena**、**RoboChallenge Table30 / V2**）与仿真榜单（通过 AllenAI 评测框架聚合 **CALVIN**、**LIBERO**、**ManiSkill2**、**SimplerEnv**），每条数据均附带原文出处（`Provenance`）与跨基准不可直接比较警示（`comparabilityFlag`）。
- **活体具身数据图谱**：自动追踪 Hugging Face **LeRobot** 及主流机器人数据集（本体类型、FPS、相机数、Episodes、下载量与协议）、跨基准规范化 VLA 模型档案、仿真器对比与 arXiv `cs.RO` 自动分类论文流。
- **高信噪比分级资讯与事件聚簇**：按 **T1（一手官方实验室） / T1.5（核心开源仓库与社区） / T2（全球科技与机器人媒体）** 分级抓取，由 **DeepSeek（优先）+ Gemini（自动故障切换）** 完成打分去水文、中英文摘要撰写、跨源事件聚簇（“另外 N 家也报道了”）及事实核验日报生成。
- **开放数据与 Agent 原生分发**：每日通过 GitHub Actions 自动同步最新榜单与 CC-BY-4.0 数据快照至 [`open-data/`](./open-data/README.zh-CN.md)，并向读者与 AI Agent 开放 `/api/v1/*`、`/data/*`、RSS 与 `/llms.txt`。

---

## 功能模块

| 模块 | 路由 | 说明 |
| :--- | :--- | :--- |
| **每日精选与热点榜** | `/` · `/hot` | 分级抓取、AI 评分筛选、答案先行中文改写与跨信源事件热度聚簇 |
| **具身日报与多端推送** | `/digest` | 经二次事实核验的每日简报，支持 RSS 与飞书 / 钉钉群定时推送 |
| **跨基准策略榜单** | `/leaderboards` | 真机 vs 仿真 VLA 策略计分板，内置逐字出处溯源与可比性诚实注记 |
| **数据集浏览器** | `/datasets` | 实时 Hugging Face LeRobot 与机器人数据集索引，支持按本体/帧率/规模筛选 |
| **模型与论文库** | `/models` · `/papers` | 跨基准归并的模型档案页（`/models/:slug`）与 arXiv `cs.RO` 自动分类论文流 |
| **仿真器与术语表** | `/simulators` · `/glossary` | 主流具身仿真器特性对比矩阵与具身智能核心术语参考 |
| **每日开放数据快照** | [`open-data/`](./open-data/README.zh-CN.md) | GitHub Actions 每日自动提交的可读 Markdown 榜单 + CC-BY-4.0 JSON 数据集 |
| **轻量运营后台** | `/admin` | 基于 Cloudflare Zero Trust 保护的内容审核、人工覆写、一键抓取与 LLM 配额监控 |

---

## 系统架构

```text
  T1 / T1.5 / T2 分级信源（官方 · GitHub · 媒体）──定时 / POST /api/ingest/items──► Cloudflare D1
  HF 数据集 · arXiv cs.RO · 跨基准榜单                                                    │
                                                                                         ▼
                                            DeepSeek（主） → Gemini（备） → Workers AI
                                            评分筛选 · 双语摘要 · 跨源聚簇 · 事实核验日报
                                                                                         │
      React Router v7 SSR（/, /hot, /leaderboards, ...）◄── D1 / KV / R2 ── Hono（/api/v1, /data, RSS）
                                                                                         │
                                                        GitHub Actions（每日）──► open-data/（MD + JSON）
```

**技术栈**：React Router v7 (SSR) · Hono · Cloudflare Workers (D1 / KV / R2 / Workers AI) · Tailwind CSS v4 · Zod · Vitest

---

## 每日开放数据与榜单快照（`open-data/`）

仓库内置 GitHub Actions 工作流（[`open-data-mirror.yml`](./.github/workflows/open-data-mirror.yml)），每天 **北京时间 10:00（UTC 02:00）** 自动从线上 `https://headfirst.tech` 拉取最新数据并提交至 [`open-data/`](./open-data/README.zh-CN.md)：

- **可读 Markdown 榜单页**：[`open-data/README.zh-CN.md`](./open-data/README.zh-CN.md)（简体中文） · [`open-data/README.md`](./open-data/README.md)（English）
- **CC-BY-4.0 结构化 JSON**：`leaderboard.json`、`models.json`、`datasets.json`、`papers.json`、`news.json`、`hot.json`、`manifest.json`

本地手动导出快照：

```bash
BASE_URL=https://headfirst.tech node scripts/export-mirror.mjs
```

---

## 公开 API、订阅源与 Agent 发现

- **公开 JSON API**：
  - `GET /api/v1/news?mode=featured|all&category=...&q=...&limit=30`
  - `GET /api/v1/hot?limit=15`
  - `GET /data/index.json`（CC-BY-4.0 开放数据索引：`news.json`、`datasets.json`、`models.json`、`papers.json`、`leaderboard.json`）
- **订阅源与 AI 检索发现**：
  - `/llms.txt` · `/llms-full.txt` · `/feed.xml` · `/digest.rss` · `/sitemap.xml` · `/news-sitemap.xml`
- **外部信源推送接口**（支持公众号 / X / RSSHub / n8n 接入）：
  - `POST /api/ingest/items?enrich=1`（`Authorization: Bearer <INGEST_TOKEN>`）

---

## 本地开发

```bash
npm install
npm run db:reset:local   # 执行 D1 数据库迁移（0001–0004）并灌入本地种子数据
npm run dev              # 启动本地开发服务：http://localhost:5173
```

### 质量门禁

```bash
npm run typecheck   # react-router typegen && tsc 类型检查
npm run lint        # eslint 代码规范检查
npm run test        # vitest 单元测试（抓取器、LLM 故障切换、事件聚簇、API）
npm run check       # 完整校验：typecheck + lint + test + build + wrangler 干跑
```

---

## 部署指南（Cloudflare Workers 付费版）

### 方式一：GitHub Actions 自动部署（推荐）

合并到 `main` 分支（或在 **Actions → Deploy** 手动触发）后，[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) 会自动执行测试、远程 D1 迁移与 Worker 部署（仅改动 `open-data/**` 的每日快照提交会自动跳过，不浪费部署次数）：

1. 在 **Cloudflare Dashboard → Workers & Pages → `headfirst` → Settings → Variables and Secrets** 配置运行时密钥：
   - **后台 Zero Trust 保护**：`CF_ACCESS_TEAM_DOMAIN`、`CF_ACCESS_AUD`、`CF_ACCESS_ALLOWED_EMAILS`（管理员邮箱白名单）
   - **大模型密钥**：`DEEPSEEK_API_KEY`（主模型）、`GEMINI_API_KEY`（自动故障切换）
   - **外部推送鉴权**：`INGEST_TOKEN`
   - **可选配置**：`ADMIN_TOKEN`（或设置 `ADMIN_DISABLE_BEARER=true` 仅允许 Zero Trust 登录）、`GITHUB_TOKEN`、`FEISHU_WEBHOOK_URL`、`DINGTALK_WEBHOOK_URL`
2. 在 **GitHub 仓库 → Settings → Secrets and variables → Actions** 添加 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`。
3. 推送到 `main` 或手动触发 **Actions → Deploy**。

### 方式二：本地 Wrangler 手动部署

```bash
npx wrangler d1 migrations apply headfirst --remote
npm run deploy -- --secrets-file /path/to/worker-secrets.env
```

> `wrangler.json` 默认配置 `LLM_PROVIDER=auto`（按 DeepSeek → Gemini → Anthropic → Workers AI 顺序自动降级），并通过 KV 中的 `LLM_DAILY_LIMIT`（默认 `400`）控制每日调用上限。

---

## 数据严谨性与运营护栏

- **无出处不入库**：每条抽取的榜单分数必须携带源 URL 与逐字摘录（`Provenance`），低置信度记录统一标为 `unverified`。
- **诚实可比性注记**：不同基准与评测协议的分数明确标注 `comparabilityFlag`，避免误导性横向对比。
- **日报二次核验**：每日自动生成的具身日报须通过 Grounding Judge 事实校验后才会发布。
- **社区共建纠错**：如发现分数错误、模型遗漏或信源建议，欢迎提交 GitHub Issue 或点击 [headfirst.tech](https://headfirst.tech/leaderboards) 页面上的纠错按钮。

---

## 许可协议

- **开放数据（`open-data/` 与 `/data/*.json`）**：采用 [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/) 协议（转载请注明出处为 `headfirst.tech`）。
- **项目源码**：遵循本仓库许可说明。
