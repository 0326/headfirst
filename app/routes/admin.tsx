import { useCallback, useEffect, useState } from "react";
import { data } from "react-router";
import { LogOut, RefreshCw, ShieldCheck, ShieldAlert } from "lucide-react";
import type { Route } from "./+types/admin";
import type { IssueReport, NewsCategory, NewsItem, SourceTier } from "../../shared/schema";
import {
	isCloudflareAccessConfigured,
	verifyCloudflareAccess,
	type AccessEnv,
} from "../../workers/auth/access";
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

export async function loader({ request, context }: Route.LoaderArgs) {
	const env = context.cloudflare.env as Env & AccessEnv;
	if (!isCloudflareAccessConfigured(env)) {
		return { authState: "unconfigured" as const, email: null };
	}
	const identity = await verifyCloudflareAccess(request, env);
	if (!identity) {
		return data(
			{ authState: "unauthorized" as const, email: null },
			{ status: 401, headers: { "Cache-Control": "no-store" } },
		);
	}
	return data(
		{ authState: "authenticated" as const, email: identity.email },
		{ headers: { "Cache-Control": "no-store" } },
	);
}

export default function Admin({ loaderData }: Route.ComponentProps) {
	if (loaderData.authState === "unconfigured") {
		return <AccessSetupGuide />;
	}
	if (loaderData.authState === "unauthorized") {
		return <AccessDenied />;
	}
	return <AdminConsole email={loaderData.email} />;
}

function AccessSetupGuide() {
	return (
		<div className="mx-auto max-w-2xl py-6">
			<PageHeader
				title="头号前沿 · Cloudflare Access 认证未启用"
				lede="为避免浏览器端 Token 泄露风险，/admin 后台已切换为 Cloudflare Zero Trust（Access）免密单点认证，不再支持前端输入或缓存 ADMIN_TOKEN。"
			/>
			<Card className="space-y-4 text-sm text-muted">
				<div className="flex items-center gap-2 font-semibold text-ink">
					<ShieldAlert className="h-4 w-4 text-warn" />
					<span>3 步完成 Cloudflare Access 接入（免费套餐支持 50 用户）</span>
				</div>
				<ol className="list-decimal space-y-2.5 pl-5 leading-relaxed">
					<li>
						打开 <strong>Cloudflare Zero Trust → Access → Applications → Add an application → Self-hosted</strong>，
						添加域名路径 <code className="rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/admin*</code>
						（并添加第二条路径或同一应用下的 <code className="rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/api/admin*</code>、
						<code className="rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/api/ingest*</code>、
						<code className="rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/api/news/enrich</code>、
						<code className="rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/api/digest/generate</code>、
						<code className="rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/api/notify*</code>）。
					</li>
					<li>
						配置 <strong>Policy（策略）</strong>：Action 选 <strong>Allow</strong>，Include 选 <strong>Emails</strong> 填入你自己的邮箱（推荐开启 Email One-Time PIN 或 GitHub 登录）。
					</li>
					<li>
						保存应用后复制 <strong>Application Audience (AUD) Tag</strong>，到{" "}
						<strong>Workers &amp; Pages → headfirst → Settings → Variables and Secrets</strong> 添加：
						<ul className="mt-2 space-y-1 pl-4 text-xs">
							<li>
								<code className="rounded bg-surface-soft px-1.5 py-0.5 text-ink">CF_ACCESS_TEAM_DOMAIN</code>
								（如 <code className="text-ink">your-team.cloudflareaccess.com</code>）
							</li>
							<li>
								<code className="rounded bg-surface-soft px-1.5 py-0.5 text-ink">CF_ACCESS_AUD</code>
								（上面复制的 AUD Tag，建议选 Secret）
							</li>
							<li>
								<code className="rounded bg-surface-soft px-1.5 py-0.5 text-ink">CF_ACCESS_ALLOWED_EMAILS</code>
								（可选，逗号分隔的管理员邮箱白名单）
							</li>
						</ul>
					</li>
				</ol>
			</Card>
		</div>
	);
}

function AccessDenied() {
	return (
		<div className="mx-auto max-w-lg py-12">
			<Card className="space-y-3 text-center">
				<ShieldAlert className="mx-auto h-8 w-8 text-warn" />
				<h1 className="text-xl font-semibold text-ink">需要 Cloudflare Access 身份验证</h1>
				<p className="text-sm text-muted">
					当前请求未携带有效的 Cloudflare Access JWT（请通过已配置 Zero Trust Access 策略的正式域名访问，勿绕过自定义域名直接访问 workers.dev）。
				</p>
			</Card>
		</div>
	);
}

function AdminConsole({ email }: { email: string }) {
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

	const apiFetch = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
		const res = await fetch(path, {
			...init,
			credentials: "same-origin",
			headers: {
				"Content-Type": "application/json",
				...(init?.headers ?? {}),
			},
		});
		const payload = (await res.json().catch(() => ({}))) as { error?: string } & T;
		if (!res.ok) {
			throw new Error(payload.error || `HTTP ${res.status}`);
		}
		return payload;
	}, []);

	const loadAll = useCallback(async () => {
		setBusy("load");
		setError(null);
		try {
			const [st, nw, iss] = await Promise.all([
				apiFetch<AdminStatus>("/api/admin/status"),
				apiFetch<{ items: NewsItem[] }>("/api/admin/news?limit=40"),
				apiFetch<{ issues: IssueReport[] }>("/api/admin/issues?status=open&limit=30"),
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
		void loadAll();
	}, [loadAll]);

	async function runAction(label: string, path: string) {
		setBusy(label);
		setNotice(null);
		setError(null);
		try {
			const res = await apiFetch<Record<string, unknown>>(path, { method: "POST" });
			setNotice(`${label}完成：${JSON.stringify(res).slice(0, 220)}`);
			await loadAll();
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
			const res = await apiFetch<Record<string, unknown>>("/api/ingest/items?enrich=1", {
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
			await loadAll();
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			setBusy(null);
		}
	}

	async function toggleFeatured(item: NewsItem) {
		if (!item.id) return;
		try {
			const res = await apiFetch<{ item: NewsItem }>(`/api/admin/news/${item.id}`, {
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
			const res = await apiFetch<{ item: NewsItem }>(`/api/admin/news/${item.id}`, {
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
			await apiFetch(`/api/admin/issues/${id}`, {
				method: "PATCH",
				body: JSON.stringify({ resolved: true }),
			});
			setIssues((prev) => prev.filter((i) => i.id !== id));
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
				<div>
					<div className="flex flex-wrap items-center gap-2.5">
						<h1 className="text-2xl font-semibold text-ink sm:text-3xl">头号前沿 · 运营后台</h1>
						<span className="inline-flex items-center gap-1 rounded-md bg-good-bg px-2 py-0.5 text-[11px] font-medium text-good">
							<ShieldCheck className="h-3 w-3" />
							<span>Cloudflare Access · {email}</span>
						</span>
					</div>
					<p className="mt-1.5 text-xs text-muted">
						LLM 路由：{status?.llm?.chain.join(" → ") || "读取中…"} · 今日调用{" "}
						<span className="tnum font-semibold text-ink">
							{status?.llm?.dailyCalls ?? 0} / {status?.llm?.dailyLimit ?? 400}
						</span>
					</p>
				</div>
				<div className="flex items-center gap-2">
					<button
						type="button"
						onClick={() => void loadAll()}
						disabled={busy !== null}
						className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-border-strong"
					>
						<RefreshCw className="h-3.5 w-3.5" />
						<span>刷新状态</span>
					</button>
					<a
						href="/cdn-cgi/access/logout"
						className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-strong hover:text-ink"
					>
						<LogOut className="h-3.5 w-3.5" />
						<span>退出登录</span>
					</a>
				</div>
			</div>

			{error ? (
				<div className="rounded-lg border border-warn/40 bg-warn-bg px-4 py-2.5 text-sm text-warn">
					{error}
				</div>
			) : null}
			{notice ? (
				<div className="rounded-lg border border-good/40 bg-good-bg px-4 py-2.5 text-xs text-good">
					{notice}
				</div>
			) : null}

			{/* Quick overview */}
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				<Card className="p-4">
					<div className="text-xs text-faint">资讯总量 / 精选</div>
					<div className="tnum mt-1 text-2xl font-semibold text-ink">
						{status?.newsStats?.total ?? 0} / {status?.newsStats?.featured ?? 0}
					</div>
				</Card>
				<Card className="p-4">
					<div className="text-xs text-faint">待 AI 评分改写</div>
					<div className="tnum mt-1 text-2xl font-semibold text-accent">
						{status?.newsStats?.pendingEnrich ?? 0}
					</div>
				</Card>
				<Card className="p-4">
					<div className="text-xs text-faint">榜单 / 模型 / 数据集</div>
					<div className="tnum mt-1 text-2xl font-semibold text-ink">
						{status?.counts.benchmarks ?? 0} / {status?.counts.models ?? 0} / {status?.counts.datasets ?? 0}
					</div>
				</Card>
				<Card className="p-4">
					<div className="text-xs text-faint">待处理社区纠错</div>
					<div className="tnum mt-1 text-2xl font-semibold text-ink">{status?.openIssues ?? 0}</div>
				</Card>
			</div>

			<Card>
				<h2 className="mb-3 text-base font-semibold text-ink">一键触发流水线</h2>
				<div className="flex flex-wrap gap-2">
					<button
						type="button"
						onClick={() => void runAction("抓取具身资讯源", "/api/ingest/hourly?source=embodied-news")}
						disabled={busy !== null}
						className="rounded-md bg-ink px-3.5 py-2 text-xs font-medium text-canvas transition-colors hover:bg-accent disabled:opacity-50"
					>
						{busy === "抓取具身资讯源" ? "抓取中…" : "1. 抓取具身资讯源"}
					</button>
					<button
						type="button"
						onClick={() => void runAction("AI 中文打分与改写", "/api/news/enrich?limit=10")}
						disabled={busy !== null}
						className="rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-deep disabled:opacity-50"
					>
						{busy === "AI 中文打分与改写" ? "DeepSeek/Gemini 处理中…" : "2. 运行 AI 评分与中文改写（10条）"}
					</button>
					<button
						type="button"
						onClick={() => void runAction("生成今日具身日报", "/api/digest/generate")}
						disabled={busy !== null}
						className="rounded-md border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent disabled:opacity-50"
					>
						{busy === "生成今日具身日报" ? "生成中…" : "3. 重新生成今日日报"}
					</button>
					<button
						type="button"
						onClick={() => void runAction("推送日报到群机器人", "/api/notify/daily")}
						disabled={busy !== null}
						className="rounded-md border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent disabled:opacity-50"
					>
						{busy === "推送日报到群机器人" ? "推送中…" : "4. 推送日报至飞书/钉钉"}
					</button>
				</div>
			</Card>

			{/* Manual external push */}
			<Card>
				<h2 className="mb-1 text-base font-semibold text-ink">手动录入 / 外部信源推送（支持公众号、X 帖子）</h2>
				<p className="mb-4 text-xs text-muted">
					也可由外部脚本携带 <code className="rounded bg-surface-soft px-1">INGEST_TOKEN</code> 调用{" "}
					<code className="rounded bg-surface-soft px-1">POST /api/ingest/items?enrich=1</code> 自动推入。
				</p>
				<form onSubmit={handlePush} className="grid gap-3 sm:grid-cols-2">
					<input
						type="url"
						required
						value={pushUrl}
						onChange={(e) => setPushUrl(e.target.value)}
						placeholder="原文 URL（https://...）"
						className="rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink"
					/>
					<input
						type="text"
						required
						value={pushTitle}
						onChange={(e) => setPushTitle(e.target.value)}
						placeholder="原标题或核心要点"
						className="rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink"
					/>
					<input
						type="text"
						value={pushSource}
						onChange={(e) => setPushSource(e.target.value)}
						placeholder="来源名称（如 宇树科技公众号 / @karpathy）"
						className="rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink"
					/>
					<select
						value={pushTier}
						onChange={(e) => setPushTier(e.target.value as SourceTier)}
						className="rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink"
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
						className="rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink sm:col-span-2"
					/>
					<div className="sm:col-span-2">
						<button
							type="submit"
							disabled={busy !== null}
							className="rounded-md bg-ink px-4 py-2 text-xs font-medium text-canvas transition-colors hover:bg-accent disabled:opacity-50"
						>
							{busy === "push" ? "提交并 AI 处理中…" : "推送并立即 AI 精选改写"}
						</button>
					</div>
				</form>
			</Card>

			{/* News moderation */}
			<Card>
				<h2 className="mb-3 text-base font-semibold text-ink">最新资讯审核与精选管理</h2>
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
									<td className="tnum py-2.5 pr-3 font-semibold text-ink">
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
											className="rounded border border-border bg-canvas px-1.5 py-0.5 text-xs text-ink"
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
											className="font-medium text-ink transition-colors hover:text-accent"
										>
											{item.titleZh ?? item.rawTitle}
										</a>
										<div className="text-[11px] text-faint">
											{item.sourceName} ({item.sourceTier}) · {item.publishedAt.slice(0, 10)}
										</div>
									</td>
									<td className="py-2.5 text-right">
										<button
											type="button"
											onClick={() => void toggleFeatured(item)}
											className="rounded border border-border px-2 py-1 text-xs transition-colors hover:border-accent hover:text-accent"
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
					<h2 className="mb-3 text-base font-semibold text-ink">待处理社区纠错</h2>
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
									type="button"
									onClick={() => void resolveIssue(issue.id)}
									className="shrink-0 rounded border border-border px-2.5 py-1 transition-colors hover:border-good hover:text-good"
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
