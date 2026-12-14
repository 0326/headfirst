import { afterEach, expect, it, vi } from "vitest";
import { listModels, listNewsItems } from "../../workers/db";
import { TOPIC_HUBS } from "../lib/topics";
import { loader } from "./sitemap[.]xml";

vi.mock("../../workers/db", () => ({
	listModels: vi.fn(),
	listNewsItems: vi.fn(),
}));

afterEach(() => vi.useRealTimers());

it("keeps every sitemap URL and emits lastmod only for known content dates", async () => {
	vi.mocked(listModels).mockResolvedValue([
		{ slug: "dated-model", updatedAt: "2026-11-30T09:00:00Z" },
		{ slug: "undated-model", updatedAt: null },
	] as Awaited<ReturnType<typeof listModels>>);
	vi.mocked(listNewsItems).mockResolvedValue([
		{ urlHash: "dated-news", publishedAt: "2026-12-01T00:00:00Z" },
		{ urlHash: "invalid-news", publishedAt: "2026-11-31T00:00:00Z" },
	] as Awaited<ReturnType<typeof listNewsItems>>);
	const args = { context: { cloudflare: { env: { DB: {} } } } } as Parameters<typeof loader>[0];
	vi.useFakeTimers();
	vi.setSystemTime(new Date("2026-12-14T00:00:00Z"));
	const xml = await (await loader(args)).text();
	vi.setSystemTime(new Date("2026-12-15T00:00:00Z"));
	expect(await (await loader(args)).text()).toBe(xml);

	const paths = [...xml.matchAll(/<loc>https:\/\/headfirst\.tech([^<]+)<\/loc>/g)].map((match) => match[1]);
	expect(paths).toEqual([
		"/", "/hot", "/digest", "/topics", "/leaderboards", "/datasets", "/models",
		"/papers", "/simulators", "/glossary", "/about",
		...TOPIC_HUBS.map((topic) => `/topics/${encodeURIComponent(topic.slug)}`),
		"/models/dated-model", "/models/undated-model", "/news/dated-news", "/news/invalid-news",
	]);
	expect([...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]))
		.toEqual(["2026-11-30", "2026-12-01"]);
	expect(xml).toContain("/models/dated-model</loc><lastmod>2026-11-30</lastmod>");
	expect(xml).toContain("/news/dated-news</loc><lastmod>2026-12-01</lastmod>");
	expect(listNewsItems).toHaveBeenCalledWith(expect.anything(), { mode: "featured", limit: 100 });
});
