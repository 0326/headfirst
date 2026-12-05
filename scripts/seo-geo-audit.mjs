#!/usr/bin/env node
/**
 * Daily automated SEO & GEO live health audit for headfirst.tech.
 * Runs in GitHub Actions cron (`.github/workflows/seo-geo-monitor.yml`)
 * to verify crawlability, structured data, sitemap freshness, GEO snapshots,
 * and optionally push fresh URLs to IndexNow.
 */

import { auditNewsDiscovery, sitemapLocations } from "./seo-news-audit.mjs";

const ORIGIN = process.env.SITE_ORIGIN || "https://headfirst.tech";
const INDEXNOW_KEY = (process.env.INDEXNOW_KEY || "").trim();
const BAIDU_PUSH_URL = (process.env.BAIDU_PUSH_URL || "").trim();

const HTML_PAGES = [
	"/",
	"/hot",
	"/digest",
	"/topics",
	"/topics/humanoid-robots",
	"/topics/consumer-robots",
	"/leaderboards",
];

const MACHINE_ENDPOINTS = [
	"/robots.txt",
	"/sitemap.xml",
	"/news-sitemap.xml",
	"/llms.txt",
	"/llms-full.txt",
	"/feed.xml",
	"/og.svg",
];

async function probe(path) {
	const url = `${ORIGIN}${path}`;
	const start = Date.now();
	const res = await fetch(url, {
		headers: { "User-Agent": "headfirst-seo-monitor/1.0 (+https://headfirst.tech)" },
		signal: AbortSignal.timeout(15_000),
	});
	const body = await res.text();
	return { path, url, status: res.status, ms: Date.now() - start, bytes: body.length, body };
}

async function main() {
	const failures = [];
	const rows = [];

	for (const path of HTML_PAGES) {
		try {
			const r = await probe(path);
			const hasCanonical = /<link[^>]+rel="canonical"/i.test(r.body);
			const hasOg = /property="og:title"/i.test(r.body);
			const hasLd = /type="application\/ld\+json"/i.test(r.body);
			const ok = r.status === 200 && hasCanonical && hasOg && hasLd;
			if (!ok) {
				failures.push(`${path}: status=${r.status} canonical=${hasCanonical} og=${hasOg} jsonLd=${hasLd}`);
			}
			rows.push(
				`| \`${path}\` | ${r.status} | ${r.ms}ms | ${hasCanonical ? "OK" : "MISS"} | ${hasOg ? "OK" : "MISS"} | ${hasLd ? "OK" : "MISS"} |`,
			);
		} catch (err) {
			failures.push(`${path}: ${err.message}`);
			rows.push(`| \`${path}\` | ERR | — | — | — | — |`);
		}
	}

	let sitemapUrls = [];
	let newsSitemapCount = 0;
	let llmsFullBytes = 0;
	const machineRows = [];
	const machineBodies = new Map();

	for (const path of MACHINE_ENDPOINTS) {
		try {
			const r = await probe(path);
			let detail = `${r.bytes} B`;
			if (r.status === 200) machineBodies.set(path, r.body);
			if (path === "/sitemap.xml") {
				sitemapUrls = sitemapLocations(r.body);
				detail = `${sitemapUrls.length} URLs`;
				if (sitemapUrls.length < 20) failures.push(`/sitemap.xml only has ${sitemapUrls.length} URLs`);
			} else if (path === "/news-sitemap.xml") {
				newsSitemapCount = (r.body.match(/<news:news>/g) || []).length;
				detail = `${newsSitemapCount} recent stories`;
			} else if (path === "/llms-full.txt") {
				llmsFullBytes = r.bytes;
				detail = `${r.bytes} B markdown`;
				if (r.bytes < 400) failures.push(`/llms-full.txt too short (${r.bytes} B)`);
			} else if (path === "/robots.txt") {
				const hasNewsMap = r.body.includes("news-sitemap.xml");
				const disallowsAdmin = r.body.includes("Disallow: /admin");
				if (!hasNewsMap || !disallowsAdmin) failures.push("/robots.txt missing sitemap or admin disallow");
				detail = hasNewsMap && disallowsAdmin ? "AI bots allowed, /admin blocked" : "incomplete";
			}
			if (r.status !== 200) failures.push(`${path}: HTTP ${r.status}`);
			machineRows.push(`| \`${path}\` | ${r.status} | ${r.ms}ms | ${detail} |`);
		} catch (err) {
			failures.push(`${path}: ${err.message}`);
			machineRows.push(`| \`${path}\` | ERR | — | ${err.message} |`);
		}
	}

	let mainNewsCount = null;
	const discoveryPaths = ["/sitemap.xml", "/news-sitemap.xml", "/feed.xml"];
	if (discoveryPaths.every((path) => machineBodies.has(path))) {
		const check = auditNewsDiscovery({
			sitemap: machineBodies.get("/sitemap.xml"),
			newsSitemap: machineBodies.get("/news-sitemap.xml"),
			feed: machineBodies.get("/feed.xml"),
			origin: ORIGIN,
		});
		mainNewsCount = check.mainNews;
		failures.push(...check.failures);
	}

	let indexNowStatus = "skipped (INDEXNOW_KEY not set)";
	if (INDEXNOW_KEY && sitemapUrls.length > 0) {
		const res = await fetch("https://api.indexnow.org/indexnow", {
			method: "POST",
			headers: { "Content-Type": "application/json; charset=utf-8" },
			body: JSON.stringify({
				host: new URL(ORIGIN).hostname,
				key: INDEXNOW_KEY,
				keyLocation: `${ORIGIN}/indexnow.txt`,
				urlList: sitemapUrls.slice(0, 50),
			}),
		});
		indexNowStatus = `HTTP ${res.status} (${Math.min(sitemapUrls.length, 50)} URLs)`;
	}

	let baiduStatus = "skipped (BAIDU_PUSH_URL not set)";
	if (BAIDU_PUSH_URL && sitemapUrls.length > 0) {
		try {
			const rawSite = new URL(BAIDU_PUSH_URL).searchParams.get("site")?.trim();
			const siteOrigin = rawSite
				? (rawSite.startsWith("http://") || rawSite.startsWith("https://")
						? rawSite
						: `https://${rawSite}`
					).replace(/\/+$/, "")
				: ORIGIN;
			// Prioritize fresh /news/* briefings + core hubs within Baidu's daily quota
			const newsUrls = sitemapUrls.filter((u) => u.includes("/news/")).slice(0, 6);
			const coreUrls = sitemapUrls.filter((u) => !u.includes("/news/")).slice(0, 4);
			const targets = [...new Set([...coreUrls, ...newsUrls])]
				.slice(0, 10)
				.map((u) => {
					const parsed = new URL(u);
					return `${siteOrigin}${parsed.pathname}${parsed.search}`;
				});
			const res = await fetch(BAIDU_PUSH_URL, {
				method: "POST",
				headers: { "Content-Type": "text/plain" },
				body: targets.join("\n"),
			});
			const data = await res.json().catch(() => ({}));
			baiduStatus = res.ok
				? `HTTP ${res.status} (success=${data.success ?? "?"}, remain=${data.remain ?? "?"})`
				: `HTTP ${res.status} (${data.message ?? "error"})`;
		} catch (err) {
			baiduStatus = `ERR (${err.message})`;
		}
	}

	const day = new Date().toISOString().slice(0, 10);
	const report = [
		`### SEO & GEO Daily Telemetry — ${day}`,
		"",
		`- **Status**: ${failures.length === 0 ? "PASS (all checks healthy)" : `ALERT (${failures.length} issues)`}`,
		`- **Sitemap Coverage**: ${sitemapUrls.length} indexable URLs (${mainNewsCount ?? "unknown"} news in main sitemap; \`news-sitemap.xml\`: ${newsSitemapCount} recent briefings)`,
		`- **GEO Live Snapshot (\`/llms-full.txt\`)**: ${llmsFullBytes} bytes`,
		`- **IndexNow Push**: ${indexNowStatus}`,
		`- **Baidu API Push**: ${baiduStatus}`,
		"",
		"#### HTML SEO & Structured Data",
		"| Route | Status | TTFB | Canonical | OG | JSON-LD |",
		"| :--- | :---: | :---: | :---: | :---: | :---: |",
		...rows,
		"",
		"#### Discovery & GEO Endpoints",
		"| Endpoint | Status | TTFB | Signal |",
		"| :--- | :---: | :---: | :--- |",
		...machineRows,
		...(failures.length ? ["", "#### Alerts", ...failures.map((f) => `- ${f}`)] : []),
	].join("\n");

	console.log(report);
	if (process.env.GITHUB_OUTPUT) {
		const fs = await import("node:fs");
		fs.writeFileSync("seo-geo-report.md", report, "utf8");
	}
	if (failures.length > 0) {
		process.exitCode = 1;
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
