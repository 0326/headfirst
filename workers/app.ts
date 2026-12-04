import { createRequestHandler } from "react-router";
import { publicRedirectTarget } from "../app/lib/seo";
import { api } from "./api";
import { handleScheduled } from "./pipeline/scheduled";

// Make the Cloudflare env available to every React Router loader/action via
// `context.cloudflare.env`.
declare module "react-router" {
	interface AppLoadContext {
		cloudflare: { env: Env; ctx: ExecutionContext };
	}
}

const requestHandler = createRequestHandler(
	() => import("virtual:react-router/server-build"),
	import.meta.env.MODE,
);

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		// /api/* and /data/* are served by Hono; everything else is SSR React
		// Router. Match with a trailing slash so /datasets is NOT caught by /data.
		if (
			url.pathname === "/api" ||
			url.pathname.startsWith("/api/") ||
			url.pathname.startsWith("/data/")
		) {
			return api.fetch(request, env, ctx);
		}
		const target = publicRedirectTarget(request.url, request.method);
		if (target) return Response.redirect(target, 308);
		return requestHandler(request, { cloudflare: { env, ctx } });
	},

	// Cron Triggers drive the scraping cadence (hourly + daily batches).
	// Records are enriched + persisted inline (no queue → free-plan deployable).
	async scheduled(event, env, ctx) {
		ctx.waitUntil(handleScheduled(event, env));
	},
} satisfies ExportedHandler<Env>;
