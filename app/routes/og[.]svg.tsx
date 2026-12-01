import type { Route } from "./+types/og[.]svg";

const xmlEscape = (value: string) =>
	value.replace(/[&<>"']/g, (ch) =>
		({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch] ?? ch,
	);

/**
 * Dynamic, zero-dependency 1200x630 Open Graph social card for headfirst.tech.
 */
export function loader({ request }: Route.LoaderArgs) {
	const url = new URL(request.url);
	const rawTitle = url.searchParams.get("title")?.trim() || "头号前沿 · 具身智能第一站";
	const rawSubtitle =
		url.searchParams.get("subtitle")?.trim() ||
		"First in Embodied AI · 热点资讯 · 消费级新品 · 跨基准机器人榜单";

	// Wrap headline cleanly across up to 2 lines
	const titleLine1 = rawTitle.slice(0, 26);
	const titleLine2 = rawTitle.length > 26 ? rawTitle.slice(26, 52) + (rawTitle.length > 52 ? "…" : "") : "";

	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#f6f8fb"/>
  <rect x="48" y="48" width="1104" height="534" rx="24" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
  <rect x="48" y="48" width="10" height="534" rx="5" fill="#2563eb"/>
  <g transform="translate(104, 112)">
    <rect width="48" height="48" rx="11" fill="#2563eb"/>
    <path d="M14 13V35M34 13V35M14 24H34" stroke="#ffffff" stroke-width="4.2" stroke-linecap="square"/>
    <circle cx="34" cy="13" r="3" fill="#ffffff"/>
    <text x="68" y="33" fill="#0f172a" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="28" font-weight="700">头号前沿</text>
    <text x="196" y="32" fill="#64748b" font-family="Inter, PingFang SC, sans-serif" font-size="22" font-weight="500">/ headfirst.tech</text>
  </g>
  <text x="104" y="290" fill="#0f172a" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="52" font-weight="700">${xmlEscape(titleLine1)}</text>
  ${titleLine2 ? `<text x="104" y="362" fill="#0f172a" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="52" font-weight="700">${xmlEscape(titleLine2)}</text>` : ""}
  <text x="104" y="${titleLine2 ? 446 : 386}" fill="#475569" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="26" font-weight="500">${xmlEscape(rawSubtitle.slice(0, 68))}</text>
  <text x="104" y="532" fill="#2563eb" font-family="JetBrains Mono, monospace" font-size="20" font-weight="600">FIRST IN EMBODIED AI  ·  REAL-TIME CURATED</text>
</svg>`;

	return new Response(svg, {
		headers: {
			"Content-Type": "image/svg+xml; charset=utf-8",
			"Cache-Control": "public, max-age=86400",
		},
	});
}
