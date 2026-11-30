import {
	Links,
	Meta,
	NavLink,
	Outlet,
	Scripts,
	ScrollRestoration,
	isRouteErrorResponse,
} from "react-router";
import type { Route } from "./+types/root";
import "./app.css";
import { getLang, useT, type I18nKey } from "./lib/i18n";
import { LanguageToggle } from "./components/LanguageToggle";

const GITHUB_URL = "https://github.com/0326/headfirst";

export const links: Route.LinksFunction = () => [
	{ rel: "preconnect", href: "https://fonts.googleapis.com" },
	{
		rel: "preconnect",
		href: "https://fonts.gstatic.com",
		crossOrigin: "anonymous",
	},
	{
		rel: "stylesheet",
		href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Serif+SC:wght@500;600&display=swap",
	},
	{
		rel: "alternate",
		type: "application/rss+xml",
		title: "头号前沿 · 具身智能精选 RSS",
		href: "/feed.xml",
	},
];

export function loader({ request }: Route.LoaderArgs) {
	return { lang: getLang(request) };
}

const NAV: { to: string; key: I18nKey }[] = [
	{ to: "/", key: "nav.feed" },
	{ to: "/hot", key: "nav.hot" },
	{ to: "/digest", key: "nav.digest" },
	{ to: "/leaderboards", key: "nav.leaderboards" },
	{ to: "/datasets", key: "nav.datasets" },
	{ to: "/models", key: "nav.models" },
	{ to: "/papers", key: "nav.papers" },
	{ to: "/simulators", key: "nav.simulators" },
];

export function Layout({ children }: { children: React.ReactNode }) {
	const { lang } = useT();
	return (
		<html lang={lang === "zh" ? "zh-CN" : "en"}>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<Meta />
				<Links />
			</head>
			<body className="min-h-screen">
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{
						__html: JSON.stringify({
							"@context": "https://schema.org",
							"@type": "WebSite",
							name: lang === "zh" ? "头号前沿" : "headfirst.tech",
							alternateName: lang === "zh" ? "headfirst.tech" : "头号前沿",
							description:
								lang === "zh"
									? "头号前沿 — 具身智能第一站。AI 自动追踪的具身智能热点资讯、每日精选、跨基准机器人榜单与开放数据图谱。"
									: "headfirst.tech — First in Embodied AI. AI-curated robotics news, hot stories, daily briefings, cross-benchmark leaderboards and open datasets.",
							url: "https://headfirst.tech",
							publisher: {
								"@type": "Organization",
								name: lang === "zh" ? "头号前沿 (headfirst.tech)" : "headfirst.tech",
							},
						}),
					}}
				/>
				<SiteHeader />
				<main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-5">{children}</main>
				<SiteFooter />
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}

function SiteHeader() {
	const { t } = useT();
	return (
		<header className="sticky top-0 z-20 border-b border-border bg-canvas/90 backdrop-blur">
			<div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
				<NavLink to="/" prefetch="intent" className="flex items-baseline gap-2">
					<span className="font-serif text-xl font-semibold tracking-tight text-ink">
						{t("logo.name")}
					</span>
					<span className="hidden text-xs font-medium text-clay sm:inline">
						{t("logo.slogan")}
					</span>
				</NavLink>

				<nav className="flex flex-wrap items-center gap-0.5 text-sm">
					{NAV.map((n) => (
						<NavLink
							key={n.to}
							to={n.to}
							end={n.to === "/"}
							prefetch="intent"
							className={({ isActive, isPending }) =>
								[
									"rounded-md px-2.5 py-1 transition-colors",
									isActive
										? "bg-clay-bg font-medium text-clay-deep"
										: "text-muted hover:bg-surface-soft hover:text-ink",
									isPending ? "opacity-60" : "",
								].join(" ")
							}
						>
							{t(n.key)}
						</NavLink>
					))}
				</nav>

				<div className="ml-auto flex items-center gap-3">
					<LanguageToggle />
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						aria-label="GitHub repository"
						className="text-muted transition-colors hover:text-ink"
					>
						<GitHubMark />
					</a>
				</div>
			</div>
		</header>
	);
}

function SiteFooter() {
	const { t } = useT();
	return (
		<footer className="mt-16 border-t border-border">
			<div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-5">
				<p className="max-w-lg">{t("footer.tagline")}</p>
				<nav className="flex flex-wrap items-center gap-4">
					<a href="/glossary" className="hover:text-clay">
						{t("nav.glossary")}
					</a>
					<a href="/about" className="hover:text-clay">
						{t("footer.about")}
					</a>
					<a href="/feed.xml" className="hover:text-clay">
						{t("footer.rss")}
					</a>
					<a href="/llms.txt" className="hover:text-clay">
						{t("footer.agent")}
					</a>
					<a href="/data/index.json" className="hover:text-clay">
						{t("footer.openData")}
					</a>
					<a href="/admin" className="text-faint hover:text-clay">
						{t("footer.admin")}
					</a>
				</nav>
			</div>
		</footer>
	);
}

function GitHubMark() {
	return (
		<svg
			width="18"
			height="18"
			viewBox="0 0 16 16"
			fill="currentColor"
			aria-hidden="true"
		>
			<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
		</svg>
	);
}

export default function App() {
	return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
	const message = isRouteErrorResponse(error)
		? `${error.status} ${error.statusText}`
		: error instanceof Error
			? error.message
			: "Unknown error";
	return (
		<div className="mx-auto max-w-2xl px-5 py-20 text-center">
			<h1 className="text-3xl">Something went wrong</h1>
			<p className="mt-3 text-muted">{message}</p>
		</div>
	);
}
