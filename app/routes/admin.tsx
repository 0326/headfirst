import { useCallback, useEffect, useState } from "react";
import { data } from "react-router";
import { LogOut, RefreshCw, ShieldCheck, ShieldAlert, Sparkles, Lock, Unlock } from "lucide-react";
import type { Route } from "./+types/admin";
import type { IssueReport, NewsCategory, NewsItem, SourceTier } from "../../shared/schema";
import type { IntelligenceSnapshot } from "../../workers/pipeline/intelligence";
import type { SourceRegistryRow } from "../../workers/pipeline/tuner";
import type { SourceCandidateRow } from "../../workers/pipeline/radar";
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
						只需添加 <strong>2 条路径</strong>：
						<code className="mx-1 rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/admin*</code>
						与
						<code className="mx-1 rounded bg-surface-soft px-1.5 py-0.5 text-xs text-ink">headfirst.tech/api/admin*</code>
						（前台公开页面与 API 完全不受影响）。
					</li>
					<li>
						配置 <strong>Policy（白名单策略）</strong>：Action 选 <strong>Allow</strong>，Include 选 <strong>Emails</strong>，
						<strong>只填允许登录的有限管理员邮箱</strong>（Cloudflare Access 默认拒绝其他所有账号）。
					</li>
					<li>
						保存应用后复制 <strong>Application Audience (AUD) Tag</strong>，到{" "}
						<strong>Workers &amp; Pages → headfirst → Settings → Variables and Secrets</strong> 添加以下 3 个 Secret（缺一不可）：
						<ul className="mt-2 space-y-1 pl-4 text-xs">
							<li>
								<code className="rounded bg-surface-soft px-1.5 py-0.5 text-ink">CF_ACCESS_TEAM_DOMAIN</code>
								（如 <code className="text-ink">your-team.cloudflareaccess.com</code>）
							</li>
							<li>
								<code className="rounded bg-surface-soft px-1.5 py-0.5 text-ink">CF_ACCESS_AUD</code>
								（上面复制的 AUD Tag）
							</li>
							<li>
								<code className="rounded bg-surface-soft px-1.5 py-0.5 text-ink">CF_ACCESS_ALLOWED_EMAILS</code>
								（必填，逗号分隔的有限管理员邮箱白名单，Worker 二次强校验）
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
	const [intel, setIntel] = useState<IntelligenceSnapshot | null>(null);
	const [news, setNews] = useState<NewsItem[]>([]);
	const [issues, setIssues] = useState<IssueReport[]>([]);
	const [customFeedInputs, setCustomFeedInputs] = useState<Record<string, string>>({});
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
			const [st, nw, iss, itl] = await Promise.all([
				apiFetch<AdminStatus>("/api/admin/status"),
				apiFetch<{ items: NewsItem[] }>("/api/admin/news?limit=40"),
				apiFetch<{ issues: IssueReport[] }>("/api/admin/issues?status=open&limit=30"),
				apiFetch<IntelligenceSnapshot>("/api/admin/intelligence").catch(() => null),
			]);
			setStatus(st);
			setNews(nw.items);
			setIssues(iss.issues);
			setIntel(itl);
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

	async function handlePromoteCandidate(cand: SourceCandidateRow) {
		const feedUrl = (customFeedInputs[cand.candidateKey] ?? cand.detectedFeedUrl ?? "").trim();
		if (!feedUrl) {
			setError(`请先填写 ${cand.displayName} 的有效 HTTPS RSS/Atom 地址再转正`);
			return;
		}
		setBusy(`promote:${cand.candidateKey}`);
		setNotice(null);
		setError(null);
		try {
			const res = await apiFetch<{ sourceKey: string }>("/api/admin/radar/promote", {
				method: "POST",
				body: JSON.stringify({
					candidateKey: cand.candidateKey,
					feedUrl,
				}),
			});
			setNotice(`已将「${cand.displayName}」纳入正式动态信源池（${res.sourceKey}），下一轮抓取自动生效！`);
			await loadAll();
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			setBusy(null);
		}
	}

	async function handleDismissCandidate(candidateKey: string) {
		try {
			await apiFetch("/api/admin/radar/dismiss", {
				method: "POST",
				body: JSON.stringify({ candidateKey }),
			});
			setIntel((prev) =>
				prev
					? {
							...prev,
							radar: {
								...prev.radar,
								candidates: prev.radar.candidates.filter((c) => c.candidateKey !== candidateKey),
							},
						}
					: prev,
			);
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
	}

	async function handleSourcePatch(
		src: SourceRegistryRow,
		patch: { status?: SourceRegistryRow["status"]; thresholdDelta?: number; lockedByAdmin?: boolean },
	) {
		try {
			const res = await apiFetch<{ source: SourceRegistryRow }>(`/api/admin/sources/${encodeURIComponent(src.sourceKey)}`, {
				method: "PATCH",
				body: JSON.stringify(patch),
			});
			setIntel((prev) =>
				prev
					? {
							...prev,
							sources: {
								...prev.sources,
								all: prev.sources.all.map((s) => (s.sourceKey === src.sourceKey ? res.source : s)),
							},
						}
					: prev,
			);
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
	}

	async function handlePush(e: React.FormEvent) {
		e.preventDefault();
		if (!pushUrl.trim() || !pushTitle.trim()) return;
		setBusy("push");
		setNotice(null);
		setError(null);
		try {
			const res = await apiFetch<Record<string, unknown>>("/api/admin/items?enrich=1", {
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
						onClick={() => void runAction("抓取具身资讯源", "/api/admin/ingest/hourly?source=embodied-news")}
						disabled={busy !== null}
						className="rounded-md bg-ink px-3.5 py-2 text-xs font-medium text-canvas transition-colors hover:bg-accent disabled:opacity-50"
					>
						{busy === "抓取具身资讯源" ? "抓取中…" : "1. 抓取具身资讯源"}
					</button>
					<button
						type="button"
						onClick={() => void runAction("AI 中文打分与改写", "/api/admin/news/enrich?limit=10")}
						disabled={busy !== null}
						className="rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-deep disabled:opacity-50"
					>
						{busy === "AI 中文打分与改写" ? "DeepSeek/Gemini 处理中…" : "2. 运行 AI 评分与中文改写（10条）"}
					</button>
					<button
						type="button"
						onClick={() => void runAction("生成今日具身日报", "/api/admin/digest/generate")}
						disabled={busy !== null}
						className="rounded-md border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent disabled:opacity-50"
					>
						{busy === "生成今日具身日报" ? "生成中…" : "3. 重新生成今日日报"}
					</button>
					<button
						type="button"
						onClick={() => void runAction("推送日报到群机器人", "/api/admin/notify/daily")}
						disabled={busy !== null}
						className="rounded-md border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent disabled:opacity-50"
					>
						{busy === "推送日报到群机器人" ? "推送中…" : "4. 推送日报至飞书/钉钉"}
					</button>
					<button
						type="button"
						onClick={() => void runAction("贝叶斯调权与新源雷达", "/api/admin/intelligence/run")}
						disabled={busy !== null}
						className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-bg px-3.5 py-2 text-xs font-semibold text-accent-deep transition-colors hover:border-accent disabled:opacity-50"
					>
						<Sparkles className="h-3.5 w-3.5" />
						<span>{busy === "贝叶斯调权与新源雷达" ? "自调优计算中…" : "5. 立即运行贝叶斯调权 & 新源雷达"}</span>
					</button>
				</div>
			</Card>

			{/* Self-Evolving Intelligence Loop Console */}
			{intel ? (
				<div className="space-y-4">
					<Card className="space-y-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div>
								<h2 className="text-base font-semibold text-ink">
									智能闭环诊断（近 7 天真实流量 · 模块 CTR · 自进化建议）
								</h2>
								<p className="mt-0.5 text-xs text-muted">
									已剔除爬虫与预加载请求，采用无 Cookie 日盐 Hash 去重统计 UV 与有效互动
								</p>
							</div>
							<div className="flex items-center gap-3 text-xs">
								<span className="tnum rounded-md bg-surface-soft px-2.5 py-1 font-medium text-ink">
									近 7 个完整 UTC 日 · 日去重 UV 累计 <strong>{intel.traffic.uv7d}</strong> / PV <strong>{intel.traffic.pv7d}</strong>
									{intel.traffic.uvDeltaPct != null ? (
										<span className={intel.traffic.uvDeltaPct >= 0 ? "ml-1.5 text-good" : "ml-1.5 text-warn"}>
											({intel.traffic.uvDeltaPct >= 0 ? "+" : ""}
											{intel.traffic.uvDeltaPct}%)
										</span>
									) : null}
								</span>
								<span className="tnum rounded-md bg-surface-soft px-2.5 py-1 font-medium text-ink">
									活跃源 <strong>{intel.sources.active}</strong> · 探针降频{" "}
									<strong>{intel.sources.throttled}</strong> · 动态转正{" "}
									<strong>{intel.sources.dynamicCount}</strong>
								</span>
							</div>
						</div>

						{/* Actionable recommendations */}
						<div className="space-y-2">
							{intel.recommendations.map((rec, i) => (
								<div
									key={i}
									className={
										rec.severity === "action"
											? "rounded-lg border border-accent/40 bg-accent-bg/60 px-3.5 py-2.5 text-xs"
											: rec.severity === "opportunity"
												? "rounded-lg border border-good/40 bg-good-bg/60 px-3.5 py-2.5 text-xs"
												: "rounded-lg border border-border bg-surface-soft/50 px-3.5 py-2.5 text-xs"
									}
								>
									<div className="font-semibold text-ink">{rec.title}</div>
									<div className="mt-0.5 text-muted">{rec.detail}</div>
								</div>
							))}
						</div>

						{/* Referrer attribution & Module CTR side-by-side */}
						<div className="grid gap-4 lg:grid-cols-2">
							<div className="rounded-lg border border-border p-3.5">
								<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">
									首次落地来源归因（新口径）
								</h3>
								<p className="mb-2 text-xs text-faint">近 7 个完整 UTC 日内显式标记的落地；未知表示无可用来源。新口径不混入旧数据，初期可能不足 7 日。UV 按渠道每日去重后累加，占比按渠道 UV 合计计算。</p>
								{intel.traffic.referrers.length > 0 ? (
									<table className="w-full text-xs">
										<thead>
											<tr className="border-b border-border text-left text-faint">
												<th className="pb-1.5">渠道</th>
												<th className="pb-1.5 text-right">渠道UV</th>
												<th className="pb-1.5 text-right">落地次数</th>
												<th className="pb-1.5 text-right">占比</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-border/60">
											{intel.traffic.referrers.map((r) => (
												<tr key={r.channel}>
													<td className="py-1.5 font-medium text-ink">{r.channel === "unknown" ? "未知" : r.channel}</td>
													<td className="tnum py-1.5 text-right text-ink">{r.uv}</td>
													<td className="tnum py-1.5 text-right text-muted">{r.pv}</td>
													<td className="tnum py-1.5 text-right text-accent">{r.sharePct}%</td>
												</tr>
											))}
										</tbody>
									</table>
								) : (
									<p className="text-xs text-faint">等待真实访客流量进入后自动汇总渠道归因。</p>
								)}
							</div>

							<div className="rounded-lg border border-border p-3.5">
								<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">
									UI 模块曝光与去重点击率（CTR）
								</h3>
								{intel.modules.length > 0 ? (
									<table className="w-full text-xs">
										<thead>
											<tr className="border-b border-border text-left text-faint">
												<th className="pb-1.5">模块 / 交互</th>
												<th className="pb-1.5 text-right">曝光 UV</th>
												<th className="pb-1.5 text-right">点击 UV</th>
												<th className="pb-1.5 text-right">CTR</th>
											</tr>
										</thead>
										<tbody className="divide-y divide-border/60">
											{intel.modules.slice(0, 10).map((m) => (
												<tr key={m.module}>
													<td className="py-1.5 font-mono text-[11px] text-ink">{m.module}</td>
													<td className="tnum py-1.5 text-right text-muted">{m.impressions || "—"}</td>
													<td className="tnum py-1.5 text-right text-ink">{m.clicks}</td>
													<td className="tnum py-1.5 text-right font-medium text-accent">
														{m.impressions > 0 ? `${m.ctrPct}%` : "—"}
													</td>
												</tr>
											))}
										</tbody>
									</table>
								) : (
									<p className="text-xs text-faint">等待首页模块入屏曝光与点击事件上报。</p>
								)}
							</div>
						</div>
					</Card>

					{/* Option A: Source Discovery Radar Candidate Pool */}
					<Card>
						<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
							<div>
								<h2 className="text-base font-semibold text-ink">
									新信源自动发现雷达（Option A：人工确认一键转正）
								</h2>
								<p className="mt-0.5 text-xs text-muted">
									每日自动从高分聚合报道与 GitHub 具身高星新项目中挖掘外部高频来源并探测 RSS/Atom，点「一键转正」即刻加入每小时抓取池（免发版）。
								</p>
							</div>
							<Badge tone={intel.radar.readyCount > 0 ? "good" : "neutral"}>
								可立即转正 {intel.radar.readyCount} / 候选 {intel.radar.pendingCount}
							</Badge>
						</div>

						{intel.radar.candidates.length > 0 ? (
							<div className="overflow-x-auto">
								<table className="w-full text-left text-xs">
									<thead>
										<tr className="border-b border-border text-faint">
											<th className="py-2 pr-3">候选来源</th>
											<th className="py-2 pr-3">高分命中 / 均分</th>
											<th className="py-2 pr-3">探测到的 HTTPS RSS / Atom 地址</th>
											<th className="py-2 text-right">操作</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-border">
										{intel.radar.candidates.slice(0, 15).map((cand) => (
											<tr key={cand.candidateKey}>
												<td className="py-2.5 pr-3">
													<a
														href={cand.sampleUrl || cand.homepageUrl}
														target="_blank"
														rel="noreferrer"
														className="font-semibold text-ink hover:text-accent"
													>
														{cand.displayName}
													</a>
													<div className="mt-0.5 line-clamp-1 max-w-xs text-[11px] text-faint">
														{cand.sampleTitle || cand.homepageUrl}
													</div>
												</td>
												<td className="tnum py-2.5 pr-3 text-muted">
													{cand.hitCount} 次 · 均分 {cand.avgAiScore}
													<div>
														<Badge
															tone={
																cand.probeStatus === "ready_to_promote"
																	? "good"
																	: cand.probeStatus === "pending"
																		? "accent"
																		: "neutral"
															}
														>
															{cand.probeStatus === "ready_to_promote"
																? `XML 就绪 (${Math.round(cand.probeEmbodiedRate * 100)}%)`
																: cand.probeStatus}
														</Badge>
													</div>
												</td>
												<td className="py-2.5 pr-3">
													<input
														type="url"
														value={customFeedInputs[cand.candidateKey] ?? cand.detectedFeedUrl ?? ""}
														onChange={(e) =>
															setCustomFeedInputs((prev) => ({
																...prev,
																[cand.candidateKey]: e.target.value,
															}))
														}
														placeholder="粘贴或核对 https://.../feed"
														className="w-64 rounded border border-border bg-canvas px-2 py-1 font-mono text-[11px] text-ink"
													/>
												</td>
												<td className="space-x-1.5 whitespace-nowrap py-2.5 text-right">
													<button
														type="button"
														disabled={busy !== null}
														onClick={() => void handlePromoteCandidate(cand)}
														className="rounded bg-ink px-2.5 py-1 text-xs font-medium text-canvas transition-colors hover:bg-accent disabled:opacity-50"
													>
														一键转正
													</button>
													<button
														type="button"
														onClick={() => void handleDismissCandidate(cand.candidateKey)}
														className="rounded border border-border px-2 py-1 text-xs text-muted transition-colors hover:text-ink"
													>
														忽略
													</button>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						) : (
							<p className="text-xs text-faint">
								暂无待审新候选源（可点击上方「5. 立即运行贝叶斯调权 & 新源雷达」主动扫描）。
							</p>
						)}
					</Card>

					{/* Bayesian Source Health & Threshold Registry */}
					<Card>
						<details>
							<summary className="cursor-pointer select-none text-base font-semibold text-ink">
								信源贝叶斯质量分与动态精选门槛表（共 {intel.sources.total} 个信源，点击展开）
							</summary>
							<p className="mt-1 mb-3 text-xs text-muted">
								贝叶斯收缩（m=12，14d 半衰期）保护低频高质源；单日门槛最大变动 ±1 分；T1 官方一手源受底线保护永不加罚。点击锁图标可冻结某信源权重。
							</p>
							<div className="overflow-x-auto">
								<table className="w-full text-left text-xs">
									<thead>
										<tr className="border-b border-border text-faint">
											<th className="py-2 pr-3">信源</th>
											<th className="py-2 pr-3">等级</th>
											<th className="py-2 pr-3 text-right">贝叶斯质量 Q_s</th>
											<th className="py-2 pr-3 text-right">精选门槛 (偏移)</th>
											<th className="py-2 pr-3 text-right">30d 样本 / 精选率</th>
											<th className="py-2 pr-3">状态</th>
											<th className="py-2 text-right">人工锁定</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-border">
										{intel.sources.all.map((src) => (
											<tr key={src.sourceKey}>
												<td className="py-2 pr-3">
													<span className="font-medium text-ink">{src.sourceName}</span>
													{src.isDynamic ? (
														<span className="ml-1.5 rounded bg-accent-bg px-1.5 py-0.5 text-[10px] text-accent-deep">
															动态转正
														</span>
													) : null}
												</td>
												<td className="py-2 pr-3 text-muted">{src.sourceTier}</td>
												<td className="tnum py-2 pr-3 text-right font-semibold text-ink">
													{src.qualityScore.toFixed(1)}
												</td>
												<td className="tnum py-2 pr-3 text-right">
													<span className="font-semibold text-ink">{src.effectiveThreshold}</span>
													<span
														className={
															src.thresholdDelta < 0
																? "ml-1 text-good"
																: src.thresholdDelta > 0
																	? "ml-1 text-warn"
																	: "ml-1 text-faint"
														}
													>
														({src.thresholdDelta > 0 ? `+${src.thresholdDelta}` : src.thresholdDelta})
													</span>
												</td>
												<td className="tnum py-2 pr-3 text-right text-muted">
													{src.sampleCount30d} 篇 · {Math.round(src.featuredRate30d * 100)}%
												</td>
												<td className="py-2 pr-3">
													<select
														value={src.status}
														onChange={(e) =>
															void handleSourcePatch(src, {
																status: e.target.value as SourceRegistryRow["status"],
															})
														}
														className="rounded border border-border bg-canvas px-1.5 py-0.5 text-xs text-ink"
													>
														<option value="active">active（正常）</option>
														<option value="throttled">throttled（探针 1条/轮）</option>
														<option value="paused">paused（暂停）</option>
													</select>
												</td>
												<td className="py-2 text-right">
													<button
														type="button"
														onClick={() =>
															void handleSourcePatch(src, { lockedByAdmin: !src.lockedByAdmin })
														}
														className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] text-muted hover:text-ink"
													>
														{src.lockedByAdmin ? (
															<>
																<Lock className="h-3 w-3 text-warn" />
																<span>已锁定</span>
															</>
														) : (
															<>
																<Unlock className="h-3 w-3" />
																<span>自动</span>
															</>
														)}
													</button>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</details>
					</Card>
				</div>
			) : null}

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
											<option value="consumer">消费/评测</option>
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
