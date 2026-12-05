// Crawler audit for the XML formats emitted by the site's own routes.
const NEWS_WINDOW_MS = 48 * 60 * 60 * 1000;
const CACHE_TOLERANCE_MS = 5 * 60 * 1000;

export function sitemapLocations(xml) {
	return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
}

export function countNewsUrls(locations, origin) {
	const canonical = new URL(origin).origin;
	return new Set(locations.filter((location) => {
		try {
			const url = new URL(location);
			return url.origin === canonical && /^\/news\/[^/]+$/.test(url.pathname) && !url.search && !url.hash;
		} catch {
			return false;
		}
	})).size;
}

export function auditNewsDiscovery({ sitemap, newsSitemap, feed, origin, now = Date.now() }) {
	const mainNews = countNewsUrls(sitemapLocations(sitemap), origin);
	const newsCount = countNewsUrls(sitemapLocations(newsSitemap), origin);
	const olderNews = [...newsSitemap.matchAll(/<news:publication_date>([^<]+)<\/news:publication_date>/g)]
		.filter((match) => Date.parse(match[1]) < now - NEWS_WINDOW_MS - CACHE_TOLERANCE_MS).length;
	const items = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)];
	const recent = items.some((match) => {
		const published = Date.parse(match[1].match(/<pubDate>([^<]+)<\/pubDate>/)?.[1] ?? "");
		// The RSS and both sitemaps are fetched separately and briefly cached.
		return published <= now && published >= now - NEWS_WINDOW_MS + CACHE_TOLERANCE_MS;
	});
	const failures = [];
	if (mainNews === 0 && (items.length > 0 || newsCount > 0)) {
		failures.push("Main sitemap is missing canonical /news/ URLs despite published articles");
	}
	if (newsCount === 0 && recent) {
		failures.push("News sitemap is empty despite featured articles published within 48 hours");
	}
	if (items.length === 0 && mainNews === 0 && newsCount === 0) {
		failures.push("News sitemap health indeterminate: RSS and both sitemaps contain no news");
	}
	if (olderNews > 0) {
		failures.push(`News sitemap contains ${olderNews} stories older than 48 hours (after cache tolerance)`);
	}
	return { mainNews, newsCount, failures };
}
