import { describe, expect, it } from "vitest";
import { auditNewsDiscovery } from "./seo-news-audit.mjs";

const origin = "https://headfirst.tech";
const now = Date.parse("2026-12-05T10:00:00Z");
const xml = (...entries) => `<urlset>${entries.join("")}</urlset>`;
const entry = (path, published = "") =>
	`<url><loc>${origin}${path}</loc>${published ? `<news:news><news:publication_date>${published}</news:publication_date></news:news>` : ""}</url>`;
const rss = (...dates) => `<rss>${dates.map((date) => `<item><pubDate>${date}</pubDate></item>`).join("")}</rss>`;
const check = (sitemap, newsSitemap, feed) => auditNewsDiscovery({ sitemap, newsSitemap, feed, origin, now });

describe("news discovery audit", () => {
	it("catches the outage even when the main sitemap contains non-news URLs", () => {
		const result = check(xml(entry("/datasets")), xml(), rss("Fri, 04 Dec 2026 10:00:00 GMT"));
		expect(result.mainNews).toBe(0);
		expect(result.failures).toHaveLength(2);
	});

	it("allows a legitimately empty news sitemap with only older featured stories", () => {
		expect(check(xml(entry("/news/old")), xml(), rss("Wed, 02 Dec 2026 10:00:00 GMT")).failures).toEqual([]);
	});

	it("does not mark missing evidence as healthy", () => {
		expect(check(xml(), xml(), rss()).failures[0]).toContain("indeterminate");
	});

	it("passes healthy populated maps and flags old news metadata", () => {
		const main = xml(entry("/news/current"));
		const feed = rss("Fri, 04 Dec 2026 10:00:00 GMT");
		expect(check(main, xml(entry("/news/current", "2026-12-04T10:00:00Z")), feed)).toEqual({
			mainNews: 1, newsCount: 1, failures: [],
		});
		expect(check(main, xml(entry("/news/old", "2026-12-02T10:00:00Z")), feed).failures[0]).toContain("older than 48 hours");
	});
});
