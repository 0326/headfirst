import type { Route } from "./+types/indexnow[.]txt";
import type { IndexNowEnv } from "../../workers/pipeline/indexnow";

/**
 * IndexNow domain ownership verification file (`/indexnow.txt`).
 * Returns the configured `INDEXNOW_KEY` when set in Worker secrets.
 */
export function loader({ context }: Route.LoaderArgs) {
	const key = (context.cloudflare.env as unknown as IndexNowEnv).INDEXNOW_KEY?.trim();
	if (!key) {
		return new Response("IndexNow key not configured", { status: 404 });
	}
	return new Response(key, {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "public, max-age=86400",
		},
	});
}
