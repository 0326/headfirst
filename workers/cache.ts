/**
 * Lightweight KV read-through cache for public SSR loaders.
 * Turns 100–300ms cross-region D1 queries into ~10ms edge KV hits while keeping
 * data fresh within `ttlSeconds`. Safe no-op if KV is unavailable in unit tests.
 */
export async function kvCached<T>(
	env: { CACHE?: KVNamespace },
	key: string,
	ttlSeconds: number,
	compute: () => Promise<T>,
): Promise<T> {
	if (env.CACHE) {
		try {
			const hit = await env.CACHE.get(key, "json");
			if (hit !== null) return hit as T;
		} catch {
			// Fall through to live D1 query
		}
	}

	const value = await compute();

	if (env.CACHE) {
		env.CACHE.put(key, JSON.stringify(value), {
			expirationTtl: Math.max(60, ttlSeconds),
		}).catch(() => {});
	}
	return value;
}
