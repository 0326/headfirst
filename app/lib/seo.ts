export const SITE_ORIGIN = "https://headfirst.tech";
export const SITE_NAME_ZH = "头号前沿 · headfirst.tech";
export const SITE_NAME_EN = "headfirst.tech — First in Embodied AI";

export interface SeoMetaInput {
	title: string;
	description: string;
	path: string;
	type?: "website" | "article";
	publishedAt?: string | null;
	ogSubtitle?: string;
}

/**
 * Generates consistent SEO, Open Graph, and Twitter Card meta descriptors
 * across all routes so search engines, social apps, and AI answer engines
 * receive clean, canonical, non-duplicated metadata.
 */
export function buildSeoMeta({
	title,
	description,
	path,
	type = "website",
	publishedAt,
	ogSubtitle,
}: SeoMetaInput) {
	const cleanPath = path.startsWith("/") ? path : `/${path}`;
	const canonicalUrl = publicPageUrls(cleanPath).primary;
	const ogParams = new URLSearchParams({ title: title.replace(/\s*\|\s*头号前沿.*$/, "").slice(0, 64) });
	if (ogSubtitle) ogParams.set("subtitle", ogSubtitle.slice(0, 80));
	const ogImage = `${SITE_ORIGIN}/og.svg?${ogParams.toString()}`;

	const tags: Array<Record<string, string>> = [
		{ title },
		{ name: "description", content: description },
		{ name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1" },
		{ property: "og:site_name", content: SITE_NAME_ZH },
		{ property: "og:type", content: type },
		{ property: "og:title", content: title },
		{ property: "og:description", content: description },
		{ property: "og:url", content: canonicalUrl },
		{ property: "og:image", content: ogImage },
		{ property: "og:locale", content: "zh_CN" },
		{ property: "og:locale:alternate", content: "en_US" },
		{ name: "twitter:card", content: "summary_large_image" },
		{ name: "twitter:title", content: title },
		{ name: "twitter:description", content: description },
		{ name: "twitter:image", content: ogImage },
	];

	if (type === "article" && publishedAt) {
		tags.push({ property: "article:published_time", content: publishedAt });
	}
	return tags;
}

/** Keep only the language of the public document, not its filters or tracking parameters. */
export function publicPageUrls(pathname: string, search = "") {
	const path = pathname.replace(/\/+$/, "") || "/";
	const primary = SITE_ORIGIN + path;
	const english = primary + "?lang=en";
	return {
		primary,
		english,
		canonical: new URLSearchParams(search).get("lang") === "en" ? english : primary,
	};
}

/** Consolidate public URL aliases without redirecting previews or losing query parameters. */
export function publicRedirectTarget(requestUrl: string, method: string): string | null {
	if (method !== "GET" && method !== "HEAD") return null;
	const url = new URL(requestUrl);
	if (url.host !== "headfirst.tech" && url.host !== "www.headfirst.tech") return null;
	const pathname = url.pathname.replace(/\/+$/, "") || "/";
	if (url.origin === SITE_ORIGIN && url.pathname === pathname) return null;
	return SITE_ORIGIN + pathname + url.search;
}
