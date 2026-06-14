import { createRequestHandler } from "react-router";
import { api } from "./api";
import { handleScheduled } from "./pipeline/scheduled";
import { handleQueueBatch } from "./pipeline/queue";
import type { IngestRecord } from "../shared/schema";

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
		return requestHandler(request, { cloudflare: { env, ctx } });
	},

	// Cron Triggers drive the scraping cadence (hourly + daily batches).
	async scheduled(event, env, ctx) {
		ctx.waitUntil(handleScheduled(event, env));
	},

	// Queue consumer decouples scrape -> LLM enrich -> D1 write.
	async queue(batch, env) {
		await handleQueueBatch(batch as MessageBatch<IngestRecord>, env);
	},
} satisfies ExportedHandler<Env>;
