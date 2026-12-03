import {
	Link,
	Links,
	Meta,
	NavLink,
	Outlet,
	Scripts,
	ScrollRestoration,
	isRouteErrorResponse,
	useLocation,
	useNavigation,
	useRouteLoaderData,
	type ShouldRevalidateFunctionArgs,
} from "react-router";
import type { Route } from "./+types/root";
import "./app.css";
import { DEFAULT_LANG, LangProvider, getLang, useT, type I18nKey, type Lang } from "./lib/i18n";
import { LanguageToggle } from "./components/LanguageToggle";
import { ThemeToggle } from "./components/ThemeToggle";
import { TelemetryTracker } from "./components/TelemetryTracker";
import { RouteSkeleton, TopProgressBar } from "./components/Skeletons";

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
		href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap",
	},
	{
		rel: "alternate",
		type: "application/rss+xml",
		title: "头号前沿 · 具身智能精选 RSS",
		href: "/feed.xml",
	},
];

import { resolveCanonicalPath, SITE_ORIGIN } from "./lib/seo";

export function loader({ request }: Route.LoaderArgs) {
	return {
		lang: getLang(request),
		canonicalPath: resolveCanonicalPath(request.url),
	};
}

/**
 * Skip redundant root loader re-fetches on every client navigation — language
 * is managed instantaneously on the client via LangProvider, and canonicalPath
 * is derived from `location.pathname` during client transitions.
 */
export function shouldRevalidate({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
	return currentUrl.searchParams.get("lang") !== nextUrl.searchParams.get("lang");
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

const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem('hf_theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`;

export function Layout({ children }: { children: React.ReactNode }) {
	const rootData = useRouteLoaderData<{ lang?: Lang; canonicalPath?: string }>("root");
	return (
		<LangProvider initialLang={rootData?.lang ?? DEFAULT_LANG}>
			<DocumentShell canonicalPathFallback={rootData?.canonicalPath ?? "/"}>
				{children}
			</DocumentShell>
		</LangProvider>
	);
}

function DocumentShell({
	children,
	canonicalPathFallback,
}: {
	children: React.ReactNode;
	canonicalPathFallback: string;
}) {
	const { lang } = useT();
	const location = useLocation();
	const navigation = useNavigation();
	const canonicalPath = location.pathname || canonicalPathFallback;
	const canonicalUrl = `${SITE_ORIGIN}${canonicalPath === "/" ? "" : canonicalPath}`;

	const isNavigating = navigation.state !== "idle";
	const nextPathname = navigation.location?.pathname;
	const isRouteChanging =
		navigation.state === "loading" &&
		Boolean(nextPathname) &&
		nextPathname !== location.pathname;

	return (
		<html lang={lang === "zh" ? "zh-CN" : "en"} suppressHydrationWarning>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta name="baidu-site-verification" content="codeva-vk5UaeKZko" />
				<link rel="canonical" href={canonicalUrl} />
				<link rel="alternate" hrefLang="zh-CN" href={canonicalUrl} />
				<link rel="alternate" hrefLang="en" href={`${canonicalUrl}?lang=en`} />
				<link rel="alternate" hrefLang="x-default" href={canonicalUrl} />
				<script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
				<Meta />
				<Links />
			</head>
			<body className="min-h-screen bg-canvas text-ink">
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{
						__html: JSON.stringify({
							"@context": "https://schema.org",
							"@type": "WebSite",
							name: lang === "zh" ? "头号前沿" : "headfirst.tech",
							alternateName: ["头号前沿", "headfirst.tech", "具身智能第一站", "First in Embodied AI"],
							description:
								lang === "zh"
									? "头号前沿（headfirst.tech）— 具身智能第一站。每日 AI 追踪的具身智能热点资讯、消费级机器人新品评测、每日精选与跨基准机器人榜单。"
									: "headfirst.tech — First in Embodied AI. AI-curated embodied AI & consumer robotics news, hot stories, daily briefings, cross-benchmark leaderboards and open datasets.",
							url: SITE_ORIGIN,
							potentialAction: {
								"@type": "SearchAction",
								target: `${SITE_ORIGIN}/?q={search_term_string}`,
								"query-input": "required name=search_term_string",
							},
							publisher: {
								"@type": "Organization",
								name: "头号前沿 (headfirst.tech)",
								url: SITE_ORIGIN,
								logo: `${SITE_ORIGIN}/og.svg`,
							},
						}),
					}}
				/>
				<TopProgressBar active={isNavigating} />
				<SiteHeader pendingPathname={isRouteChanging ? nextPathname : undefined} />
				<main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6">
					{isRouteChanging && nextPathname ? (
						<RouteSkeleton pathname={nextPathname} />
					) : (
						children
					)}
				</main>
				<SiteFooter />
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}

function SiteHeader({ pendingPathname }: { pendingPathname?: string }) {
	const { t } = useT();
	return (
		<header className="sticky top-0 z-30 border-b border-border bg-surface/85 backdrop-blur-md">
			<div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 sm:px-6">
				<NavLink to="/" prefetch="intent" className="group flex items-center gap-2.5">
					<BrandMark />
					<span className="flex items-baseline gap-2">
						<span className="font-display text-base font-bold tracking-tight text-ink">
							{t("logo.name")}
						</span>
						<span className="hidden text-xs font-medium text-faint sm:inline">
							/ {t("logo.slogan")}
						</span>
					</span>
				</NavLink>

				<nav className="flex flex-wrap items-center gap-0.5 text-[13px]">
					{NAV.map((n) => (
						<NavLink
							key={n.to}
							to={n.to}
							end={n.to === "/"}
							prefetch="intent"
							className={({ isActive, isPending }) => {
								const visuallyActive = pendingPathname
									? isPending ||
										(n.to === "/"
											? pendingPathname === "/"
											: pendingPathname.startsWith(n.to))
									: isActive;
								return [
									"rounded-md px-2.5 py-1.5 transition-colors",
									visuallyActive
										? "bg-accent-bg font-semibold text-accent-deep"
										: "font-medium text-muted hover:bg-surface-soft hover:text-ink",
								].join(" ");
							}}
						>
							{t(n.key)}
						</NavLink>
					))}
				</nav>

				<div className="ml-auto flex items-center gap-2">
					<ThemeToggle />
					<LanguageToggle />
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						aria-label="GitHub repository"
						className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-surface text-muted transition-colors hover:border-border-strong hover:text-ink"
					>
						<GitHubMark />
					</a>
				</div>
			</div>
		</header>
	);
}

function BrandMark() {
	return (
		<svg
			width="24"
			height="24"
			viewBox="0 0 24 24"
			fill="none"
			aria-hidden="true"
			className="shrink-0"
		>
			<rect
				x="1"
				y="1"
				width="22"
				height="22"
				rx="5.5"
				fill="var(--hf-accent)"
			/>
			<path
				d="M7 6.5V17.5M17 6.5V17.5M7 12H17"
				stroke="white"
				strokeWidth="2.1"
				strokeLinecap="square"
			/>
			<circle cx="17" cy="6.5" r="1.5" fill="white" />
		</svg>
	);
}

function SiteFooter() {
	const { t, lang } = useT();
	return (
		<footer className="mt-16 border-t border-border bg-surface/50">
			<div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-7 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
				<p className="max-w-lg leading-relaxed">{t("footer.tagline")}</p>
				<nav className="flex flex-wrap items-center gap-4 font-medium">
					<Link to="/topics" prefetch="intent" className="transition-colors hover:text-accent">
						{lang === "zh" ? "专题" : "Topics"}
					</Link>
					<Link to="/glossary" prefetch="intent" className="transition-colors hover:text-accent">
						{t("nav.glossary")}
					</Link>
					<Link to="/about" prefetch="intent" className="transition-colors hover:text-accent">
						{t("footer.about")}
					</Link>
					<a href="/feed.xml" className="transition-colors hover:text-accent">
						{t("footer.rss")}
					</a>
					<a href="/llms.txt" className="transition-colors hover:text-accent">
						{t("footer.agent")}
					</a>
					<a href="/data/index.json" className="transition-colors hover:text-accent">
						{t("footer.openData")}
					</a>
					<a href="/admin" className="text-faint transition-colors hover:text-accent">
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
			width="15"
			height="15"
			viewBox="0 0 16 16"
			fill="currentColor"
			aria-hidden="true"
		>
			<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
		</svg>
	);
}

export default function App() {
	return (
		<>
			<TelemetryTracker />
			<Outlet />
		</>
	);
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
