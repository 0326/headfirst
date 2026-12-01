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
	const canonicalUrl = `${SITE_ORIGIN}${cleanPath === "/" ? "" : cleanPath}`;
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

/** Build a clean canonical URL from a request URL (stripping noisy filter/search query params). */
export function resolveCanonicalPath(requestUrl: string): string {
	try {
		const u = new URL(requestUrl);
		const p = u.pathname.length > 1 && u.pathname.endsWith("/") ? u.pathname.slice(0, -1) : u.pathname;
		return p || "/";
	} catch {
		return "/";
	}
}
