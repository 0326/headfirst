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

export const links: Route.LinksFunction = () => [
	{ rel: "preconnect", href: "https://fonts.googleapis.com" },
	{
		rel: "preconnect",
		href: "https://fonts.gstatic.com",
		crossOrigin: "anonymous",
	},
	{
		rel: "stylesheet",
		href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap",
	},
];

const NAV = [
	{ to: "/", label: "Dashboard", end: true },
	{ to: "/leaderboards", label: "Leaderboards" },
	{ to: "/datasets", label: "Datasets" },
	{ to: "/models", label: "Models" },
	{ to: "/papers", label: "Papers" },
	{ to: "/simulators", label: "Simulators" },
	{ to: "/glossary", label: "Glossary" },
	{ to: "/digest", label: "Digest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en">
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
							name: "headfirst.tech",
							description:
								"A neutral, AI-maintained scoreboard and atlas for embodied intelligence.",
							url: "https://headfirst.tech",
							publisher: { "@type": "Organization", name: "headfirst.tech" },
						}),
					}}
				/>
				<SiteHeader />
				<main className="mx-auto w-full max-w-6xl px-5 py-10">{children}</main>
				<SiteFooter />
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}

function SiteHeader() {
	return (
		<header className="border-b border-border bg-canvas/80 backdrop-blur">
			<div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
				<NavLink to="/" className="flex items-baseline gap-2">
					<span className="font-serif text-xl text-ink">headfirst</span>
					<span className="text-xs text-clay">.tech</span>
				</NavLink>
				<nav className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
					{NAV.map((n) => (
						<NavLink
							key={n.to}
							to={n.to}
							end={n.end}
							className={({ isActive }) =>
								isActive
									? "text-clay"
									: "text-muted transition-colors hover:text-ink"
							}
						>
							{n.label}
						</NavLink>
					))}
				</nav>
			</div>
		</header>
	);
}

function SiteFooter() {
	return (
		<footer className="mt-16 border-t border-border">
			<div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
				<p className="max-w-md">
					A neutral, AI-maintained scoreboard for embodied intelligence. Every
					fact carries a source and a date.
				</p>
				<nav className="flex gap-4">
					<a href="/about" className="hover:text-clay">
						About & Method
					</a>
					<a href="/data/datasets.json" className="hover:text-clay">
						Open Data
					</a>
				</nav>
			</div>
		</footer>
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
