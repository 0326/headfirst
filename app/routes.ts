import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
	index("routes/home.tsx"),
	route("leaderboards", "routes/leaderboards.tsx"),
	route("datasets", "routes/datasets.tsx"),
	route("models", "routes/models.tsx"),
	route("models/:slug", "routes/models.$slug.tsx"),
	route("papers", "routes/papers.tsx"),
	route("simulators", "routes/simulators.tsx"),
	route("glossary", "routes/glossary.tsx"),
	route("digest", "routes/digest.tsx"),
	route("digest.rss", "routes/digest[.]rss.tsx"),
	route("about", "routes/about.tsx"),
	route("sitemap.xml", "routes/sitemap[.]xml.tsx"),
	route("robots.txt", "routes/robots[.]txt.tsx"),
] satisfies RouteConfig;
