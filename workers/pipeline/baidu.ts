export interface BaiduPushEnv {
	/**
	 * Full Baidu Search Resource Platform push endpoint configured as a secret, e.g.:
	 * `http://data.zz.baidu.com/urls?site=https://headfirst.tech&token=YOUR_TOKEN`
	 */
	BAIDU_PUSH_URL?: string;
}

export interface BaiduPushResult {
	ok: boolean;
	submitted: number;
	skipped?: boolean;
	status?: number;
	success?: number;
	remain?: number;
	message?: string;
}

/**
 * Push freshly published/updated URLs to Baidu Search Resource Platform API.
 * Automatically aligns relative paths to the `site` origin declared in `BAIDU_PUSH_URL`
 * so Baidu never rejects URLs with `not_same_site`.
 * Silently skips if `BAIDU_PUSH_URL` secret is not configured.
 */
export async function submitBaiduPush(
	env: BaiduPushEnv,
	paths: string[],
	maxUrls = 10,
): Promise<BaiduPushResult> {
	const pushUrl = env.BAIDU_PUSH_URL?.trim();
	if (!pushUrl || paths.length === 0) {
		return { ok: true, submitted: 0, skipped: true };
	}

	let siteOrigin = "https://headfirst.tech";
	try {
		const parsedEndpoint = new URL(pushUrl);
		const rawSite = parsedEndpoint.searchParams.get("site")?.trim();
		if (rawSite) {
			siteOrigin = rawSite.startsWith("http://") || rawSite.startsWith("https://")
				? rawSite.replace(/\/+$/, "")
				: `https://${rawSite.replace(/\/+$/, "")}`;
		}
	} catch {
		return { ok: false, submitted: 0, message: "Invalid BAIDU_PUSH_URL" };
	}

	const uniqueUrls = [
		...new Set(
			paths.map((p) => {
				if (p.startsWith("http://") || p.startsWith("https://")) {
					try {
						const u = new URL(p);
						return `${siteOrigin}${u.pathname}${u.search}`;
					} catch {
						return p;
					}
				}
				return `${siteOrigin}${p.startsWith("/") ? p : `/${p}`}`;
			}),
		),
	].slice(0, Math.max(1, maxUrls));

	try {
		const res = await fetch(pushUrl, {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: uniqueUrls.join("\n"),
			signal: AbortSignal.timeout(8_000),
		});
		let payload: Record<string, unknown> = {};
		try {
			payload = (await res.json()) as Record<string, unknown>;
		} catch {
			// Ignore non-JSON body on network/proxy errors
		}
		return {
			ok: res.ok,
			submitted: uniqueUrls.length,
			status: res.status,
			success: typeof payload.success === "number" ? payload.success : undefined,
			remain: typeof payload.remain === "number" ? payload.remain : undefined,
			message: typeof payload.message === "string" ? payload.message : undefined,
		};
	} catch (err) {
		console.warn("Baidu push failed", err);
		return {
			ok: false,
			submitted: 0,
			message: err instanceof Error ? err.message : String(err),
		};
	}
}
