import { ServerRouter } from "react-router";
import type { EntryContext } from "react-router";
import { renderToReadableStream } from "react-dom/server";
import { isbot } from "isbot";

export default async function handleRequest(
	request: Request,
	responseStatusCode: number,
	responseHeaders: Headers,
	routerContext: EntryContext,
) {
	let status = responseStatusCode;
	const body = await renderToReadableStream(
		<ServerRouter context={routerContext} url={request.url} />,
		{
			signal: request.signal,
			onError(error: unknown) {
				status = 500;
				console.error(error);
			},
		},
	);

	// Crawlers & AI assistants get the fully-rendered HTML (GEO).
	const userAgent = request.headers.get("user-agent");
	if (userAgent && isbot(userAgent)) {
		await body.allReady;
	}

	responseHeaders.set("Content-Type", "text/html");
	if (status === 404 || status === 410) responseHeaders.set("X-Robots-Tag", "noindex");
	return new Response(body, { headers: responseHeaders, status });
}
