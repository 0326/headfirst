/**
 * Lightweight in-memory TTL cache for React Router v7 clientLoaders.
 * Makes repeated menu switches and homepage category tab clicks instantaneous (0 ms),
 * while keeping SSR untouched (clientLoader.hydrate is never set).
 */
interface CacheEntry<T> {
	data: T;
	expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const MAX_ENTRIES = 64;

export async function cachedClientLoad<T>(
	key: string,
	fetcher: () => Promise<T>,
	ttlMs = 60_000,
): Promise<T> {
	const now = Date.now();
	const hit = store.get(key) as CacheEntry<T> | undefined;
	if (hit && hit.expiresAt > now) {
		return hit.data;
	}

	const data = await fetcher();
	if (store.size >= MAX_ENTRIES) {
		const oldestKey = store.keys().next().value;
		if (oldestKey !== undefined) store.delete(oldestKey);
	}
	store.set(key, { data, expiresAt: now + ttlMs });
	return data;
}

/** Shared HTTP cache header for public read-only routes (browser + CDN SWR). */
export function publicRouteHeaders(): HeadersInit {
	return {
		"Cache-Control": "public, max-age=30, stale-while-revalidate=300",
		Vary: "Cookie",
	};
}
