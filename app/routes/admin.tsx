import { useCallback, useEffect, useState } from "react";
import type { Route } from "./+types/admin";
import type { IssueReport, NewsCategory, NewsItem, SourceTier } from "../../shared/schema";
import { Badge, Card, PageHeader } from "../components/ui";

interface AdminStatus {
	counts: { datasets: number; models: number; papers: number; benchmarks: number; lastUpdated: string | null };
	openIssues: number;
	newsStats?: { total: number; featured: number; todayFeatured: number; pendingEnrich: number };
	llm?: { mode: string; chain: string[]; dailyCalls: number; dailyLimit: number };
	sources: Array<{ key: string; cadence: string; lastRunAt: string | null }>;
}

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "后台管理 | 头号前沿 · headfirst.tech" },
		{ name: "robots", content: "noindex, nofollow" },
	];
}

export default function Admin() {
	const [token, setToken] = useState("");
	const [authedToken, setAuthedToken] = useState("");
	const [status, setStatus] = useState<AdminStatus | null>(null);
	const [news, setNews] = useState<NewsItem[]>([]);
	const [issues, setIssues] = useState<IssueReport[]>([]);
	const [busy, setBusy] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	// Manual push form state
	const [pushUrl, setPushUrl] = useState("");
	const [pushTitle, setPushTitle] = useState("");
	const [pushSource, setPushSource] = useState("微信公众号 / X");
	const [pushTier, setPushTier] = useState<SourceTier>("T1_5");
	const [pushBody, setPushBody] = useState("");

	const apiFetch = useCallback(async <T,>(path: string, tok: string, init?: RequestInit): Promise<T> => {
		const res = await fetch(path, {
			...init,
			headers: {
				Authorization: `Bearer ${tok}`,
				"Content-Type": "application/json",
				...(init?.headers ?? {}),
			},
		});
		const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
		if (!res.ok) {
			throw new Error(data.error || `HTTP ${res.status}`);
		}
		return data;
	}, []);

	const loadAll = useCallback(async (tok: string) => {
		setBusy("load");
		setError(null);
		try {
			const [st, nw, iss] = await Promise.all([
				apiFetch<AdminStatus>("/api/admin/status", tok),
				apiFetch<{ items: NewsItem[] }>("/api/admin/news?limit=40", tok),
				apiFetch<{ issues: IssueReport[] }>("/api/admin/issues?status=open&limit=30", tok),
			]);
			setStatus(st);
			setNews(nw.items);
			setIssues(iss.issues);
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
			setStatus(null);
		} finally {
			setBusy(null);
		}
	}, [apiFetch]);

	useEffect(() => {
		const saved = window.sessionStorage.getItem("hf_admin_token");
		if (saved) {
			setToken(saved);
			setAuthedToken(saved);
		}
	}, []);

	useEffect(() => {
		if (!authedToken) return;
		void loadAll(authedToken);
	}, [authedToken, loadAll]);

	function handleLogin(e: React.FormEvent) {
		e.preventDefault();
		const trimmed = token.trim();
		if (!trimmed) return;
		window.sessionStorage.setItem("hf_admin_token", trimmed);
		setAuthedToken(trimmed);
	}

	function handleLogout() {
		window.sessionStorage.removeItem("hf_admin_token");
		setAuthedToken("");
		setStatus(null);
		setNews([]);
		setIssues([]);
	}

	async function runAction(label: string, path: string) {
		setBusy(label);
		setNotice(null);
		setError(null);
		try {
			const res = await apiFetch<Record<string, unknown>>(path, authedToken, { method: "POST" });
			setNotice(`${label}完成：${JSON.stringify(res).slice(0, 220)}`);
			await loadAll(authedToken);
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			setBusy(null);
		}
	}

	async function handlePush(e: React.FormEvent) {
		e.preventDefault();
		if (!pushUrl.trim() || !pushTitle.trim()) return;
		setBusy("push");
		setNotice(null);
		setError(null);
		try {
			const res = await apiFetch<Record<string, unknown>>("/api/ingest/items?enrich=1", authedToken, {
				method: "POST",
				body: JSON.stringify({
					url: pushUrl.trim(),
					title: pushTitle.trim(),
					sourceName: pushSource.trim() || "外部推送",
					sourceTier: pushTier,
					body: pushBody.trim() || undefined,
				}),
			});
			setNotice(`推送成功：${JSON.stringify(res)}`);
			setPushUrl("");
			setPushTitle("");
			setPushBody("");
			await loadAll(authedToken);
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			setBusy(null);
		}
	}

	async function toggleFeatured(item: NewsItem) {
		if (!item.id) return;
		try {
			const res = await apiFetch<{ item: NewsItem }>(`/api/admin/news/${item.id}`, authedToken, {
				method: "PATCH",
				body: JSON.stringify({ isFeatured: !item.isFeatured }),
			});
			setNews((prev) => prev.map((n) => (n.id === item.id ? res.item : n)));
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
	}

	async function updateCategory(item: NewsItem, category: NewsCategory) {
		if (!item.id) return;
		try {
			const res = await apiFetch<{ item: NewsItem }>(`/api/admin/news/${item.id}`, authedToken, {
				method: "PATCH",
				body: JSON.stringify({ category }),
			});
			setNews((prev) => prev.map((n) => (n.id === item.id ? res.item : n)));
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
	}

	async function resolveIssue(id: number) {
		try {
			await apiFetch(`/api/admin/issues/${id}`, authedToken, {
				method: "PATCH",
				body: JSON.stringify({ resolved: true }),
			});
			setIssues((prev) => prev.filter((i) => i.id !== id));
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
	}

	if (!authedToken) {
		return (
			<div className="mx-auto max-w-md py-8">
				<PageHeader title="头号前沿 · 后台管理" lede="请输入 Cloudflare Worker 配置的 ADMIN_TOKEN 登录。" />
				<Card>
					<form onSubmit={handleLogin} className="space-y-4">
						<div>
							<label className="mb-1 block text-xs font-medium text-muted">ADMIN_TOKEN</label>
							<input
								type="password"
								value={token}
								onChange={(e) => setToken(e.target.value)}
								placeholder="Bearer token"
								className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-clay focus:outline-none"
							/>
						</div>
						<button
							type="submit"
							className="w-full rounded-lg bg-ink px-4 py-2 text-sm font-medium text-canvas hover:bg-clay-deep"
						>
							登录后台
						</button>
					</form>
				</Card>
			</div>
		);
	}

	return (
		<div className="space-y-8">
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
				<div>
					<h1 className="text-3xl text-ink">头号前沿 · 运营后台</h1>
					<p className="mt-1 text-sm text-muted">
						LLM 路由：{status?.llm?.chain.join(" → ") || "读取中…"} · 今日调用{" "}
						<span className="tnum font-medium text-ink">
							{status?.llm?.dailyCalls ?? 0} / {status?.llm?.dailyLimit ?? 400}
						</span>
					</p>
				</div>
				<div className="flex items-center gap-2">
					<button
						onClick={() => void loadAll(authedToken)}
						disabled={busy !== null}
						className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink hover:border-clay"
					>
						刷新状态
					</button>
					<button
						onClick={handleLogout}
						className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-muted hover:text-ink"
					>
						退出
					</button>
				</div>
			</div>

			{error ? (
				<div className="rounded-lg border border-real/40 bg-clay-bg px-4 py-2.5 text-sm text-clay-deep">
					{error}
				</div>
			) : null}
			{notice ? (
				<div className="rounded-lg border border-good/40 bg-[#eaf0e8] px-4 py-2.5 text-xs text-good">
					{notice}
				</div>
			) : null}

			{/* Quick overview + pipeline controls */}
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<Card className="p-4">
					<div className="text-xs text-faint">资讯总量 / 精选</div>
					<div className="tnum mt-1 text-2xl text-ink">
						{status?.newsStats?.total ?? 0} / {status?.newsStats?.featured ?? 0}
					</div>
				</Card>
				<Card className="p-4">
					<div className="text-xs text-faint">待 AI 评分改写</div>
					<div className="tnum mt-1 text-2xl text-clay-deep">
						{status?.newsStats?.pendingEnrich ?? 0}
					</div>
				</Card>
				<Card className="p-4">
					<div className="text-xs text-faint">榜单 / 模型 / 数据集</div>
					<div className="tnum mt-1 text-2xl text-ink">
						{status?.counts.benchmarks ?? 0} / {status?.counts.models ?? 0} / {status?.counts.datasets ?? 0}
					</div>
				</Card>
				<Card className="p-4">
					<div className="text-xs text-faint">待处理社区纠错</div>
					<div className="tnum mt-1 text-2xl text-ink">{status?.openIssues ?? 0}</div>
				</Card>
			</div>

			<Card>
				<h2 className="mb-3 text-lg text-ink">一键触发流水线</h2>
				<div className="flex flex-wrap gap-2">
					<button
						onClick={() => void runAction("抓取具身资讯源", "/api/ingest/hourly?source=embodied-news")}
						disabled={busy !== null}
						className="rounded-lg bg-ink px-3.5 py-2 text-xs font-medium text-canvas hover:bg-clay-deep disabled:opacity-50"
					>
						{busy === "抓取具身资讯源" ? "抓取中…" : "1. 抓取具身资讯源"}
					</button>
					<button
						onClick={() => void runAction("AI 中文打分与改写", "/api/news/enrich?limit=10")}
						disabled={busy !== null}
						className="rounded-lg bg-clay px-3.5 py-2 text-xs font-medium text-white hover:bg-clay-deep disabled:opacity-50"
					>
						{busy === "AI 中文打分与改写" ? "DeepSeek/Gemini 处理中…" : "2. 运行 AI 评分与中文改写（10条）"}
					</button>
					<button
						onClick={() => void runAction("生成今日具身日报", "/api/digest/generate")}
						disabled={busy !== null}
						className="rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:border-clay disabled:opacity-50"
					>
						{busy === "生成今日具身日报" ? "生成中…" : "3. 重新生成今日日报"}
					</button>
					<button
						onClick={() => void runAction("推送日报到群机器人", "/api/notify/daily")}
						disabled={busy !== null}
						className="rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:border-clay disabled:opacity-50"
					>
						{busy === "推送日报到群机器人" ? "推送中…" : "4. 推送日报至飞书/钉钉"}
					</button>
				</div>
			</Card>

			{/* Manual external push (for WeChat / X / manual tips) */}
			<Card>
				<h2 className="mb-1 text-lg text-ink">手动录入 / 外部信源推送（支持公众号、X 帖子）</h2>
				<p className="mb-4 text-xs text-muted">
					也可由外部脚本调用 <code className="rounded bg-surface-soft px-1">POST /api/ingest/items?enrich=1</code> 自动推入。
				</p>
				<form onSubmit={handlePush} className="grid gap-3 sm:grid-cols-2">
					<input
						type="url"
						required
						value={pushUrl}
						onChange={(e) => setPushUrl(e.target.value)}
						placeholder="原文 URL（https://...）"
						className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
					/>
					<input
						type="text"
						required
						value={pushTitle}
						onChange={(e) => setPushTitle(e.target.value)}
						placeholder="原标题或核心要点"
						className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
					/>
					<input
						type="text"
						value={pushSource}
						onChange={(e) => setPushSource(e.target.value)}
						placeholder="来源名称（如 宇树科技公众号 / @karpathy）"
						className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
					/>
					<select
						value={pushTier}
						onChange={(e) => setPushTier(e.target.value as SourceTier)}
						className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
					>
						<option value="T1">T1 一手官方（精选门槛 60）</option>
						<option value="T1_5">T1.5 前沿开源/官号（精选门槛 65）</option>
						<option value="T2">T2 行业媒体/社区（精选门槛 74）</option>
					</select>
					<textarea
						rows={3}
						value={pushBody}
						onChange={(e) => setPushBody(e.target.value)}
						placeholder="粘贴正文节选（供 DeepSeek/Gemini 精准提炼摘要与打分）"
						className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink sm:col-span-2"
					/>
					<div className="sm:col-span-2">
						<button
							type="submit"
							disabled={busy !== null}
							className="rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas hover:bg-clay-deep disabled:opacity-50"
						>
							{busy === "push" ? "提交并 AI 处理中…" : "推送并立即 AI 精选改写"}
						</button>
					</div>
				</form>
			</Card>

			{/* News moderation */}
			<Card>
				<h2 className="mb-3 text-lg text-ink">最新资讯审核与精选管理</h2>
				<div className="overflow-x-auto">
					<table className="w-full text-left text-xs">
						<thead>
							<tr className="border-b border-border text-faint">
								<th className="py-2 pr-3">评分</th>
								<th className="py-2 pr-3">状态</th>
								<th className="py-2 pr-3">分类</th>
								<th className="py-2 pr-3">标题 / 来源</th>
								<th className="py-2 text-right">操作</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-border">
							{news.map((item) => (
								<tr key={item.urlHash}>
									<td className="tnum py-2.5 pr-3 font-medium text-ink">
										{item.aiScore ?? "—"}
									</td>
									<td className="py-2.5 pr-3">
										<Badge tone={item.isFeatured ? "good" : "neutral"}>
											{item.isFeatured ? "精选" : "普通"}
										</Badge>
									</td>
									<td className="py-2.5 pr-3">
										<select
											value={item.category}
											onChange={(e) => void updateCategory(item, e.target.value as NewsCategory)}
											className="rounded border border-border bg-canvas px-1.5 py-0.5 text-xs"
										>
											<option value="firsthand">一手</option>
											<option value="model">VLA/模型</option>
											<option value="hardware">本体/硬件</option>
											<option value="industry">行业/融资</option>
											<option value="paper">论文</option>
											<option value="opensource">开源</option>
										</select>
									</td>
									<td className="max-w-md py-2.5 pr-3">
										<a
											href={item.url}
											target="_blank"
											rel="noreferrer"
											className="font-medium text-ink hover:text-clay"
										>
											{item.titleZh ?? item.rawTitle}
										</a>
										<div className="text-[11px] text-faint">
											{item.sourceName} ({item.sourceTier}) · {item.publishedAt.slice(0, 10)}
										</div>
									</td>
									<td className="py-2.5 text-right">
										<button
											onClick={() => void toggleFeatured(item)}
											className="rounded border border-border px-2 py-1 text-xs hover:border-clay hover:text-clay-deep"
										>
											{item.isFeatured ? "移出精选" : "设为精选"}
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</Card>

			{issues.length > 0 ? (
				<Card>
					<h2 className="mb-3 text-lg text-ink">待处理社区纠错</h2>
					<ul className="divide-y divide-border text-xs">
						{issues.map((issue) => (
							<li key={issue.id} className="flex items-start justify-between gap-3 py-2.5">
								<div>
									<div className="font-medium text-ink">
										[{issue.entityType}] {issue.entityRef}
									</div>
									<p className="mt-0.5 text-muted">{issue.message}</p>
								</div>
								<button
									onClick={() => void resolveIssue(issue.id)}
									className="shrink-0 rounded border border-border px-2.5 py-1 hover:border-good hover:text-good"
								>
									标记已解决
								</button>
							</li>
						))}
					</ul>
				</Card>
			) : null}
		</div>
	);
}
