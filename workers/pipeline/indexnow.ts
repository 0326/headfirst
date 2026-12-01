export interface IndexNowEnv {
	INDEXNOW_KEY?: string;
}

const SITE_HOST = "headfirst.tech";
const SITE_ORIGIN = `https://${SITE_HOST}`;

/**
 * Push freshly published/updated URLs to IndexNow (Bing, Yandex, Naver, Seznam —
 * and indirectly ChatGPT Search which relies on Bing's index).
 * Silently skips if `INDEXNOW_KEY` secret is not configured.
 */
export async function submitIndexNow(
	env: IndexNowEnv,
	paths: string[],
): Promise<{ ok: boolean; submitted: number; skipped?: boolean; status?: number }> {
	const key = env.INDEXNOW_KEY?.trim();
	if (!key || paths.length === 0) {
		return { ok: true, submitted: 0, skipped: true };
	}

	const uniqueUrls = [
		...new Set(
			paths.map((p) =>
				p.startsWith("http://") || p.startsWith("https://")
					? p
					: `${SITE_ORIGIN}${p.startsWith("/") ? p : `/${p}`}`,
			),
		),
	].slice(0, 100);

	try {
		const res = await fetch("https://api.indexnow.org/indexnow", {
			method: "POST",
			headers: { "Content-Type": "application/json; charset=utf-8" },
			body: JSON.stringify({
				host: SITE_HOST,
				key,
				keyLocation: `${SITE_ORIGIN}/indexnow.txt`,
				urlList: uniqueUrls,
			}),
			signal: AbortSignal.timeout(8_000),
		});
		return { ok: res.ok, submitted: uniqueUrls.length, status: res.status };
	} catch (err) {
		console.warn("IndexNow submission failed", err);
		return { ok: false, submitted: 0 };
	}
}
