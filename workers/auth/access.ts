/**
 * Cloudflare Access (Zero Trust) RS256 JWT verification for Workers.
 *
 * Defense-in-depth: never trust `Cf-Access-Authenticated-User-Email` alone.
 * Always cryptographically verify the signed JWT from `Cf-Access-Jwt-Assertion`
 * (or the HttpOnly `CF_Authorization` cookie) against the team's JWKS certs at
 * `https://<CF_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs`.
 */

export interface AccessEnv {
	CF_ACCESS_TEAM_DOMAIN?: string;
	CF_ACCESS_AUD?: string;
	CF_ACCESS_ALLOWED_EMAILS?: string;
	ADMIN_DISABLE_BEARER?: string;
}

export interface AccessIdentity {
	email: string;
	sub: string;
}

interface JwkWithKid extends JsonWebKey {
	kid?: string;
	kty?: string;
	alg?: string;
	use?: string;
}

interface JwksCacheEntry {
	keys: JwkWithKid[];
	fetchedAt: number;
}

const JWKS_TTL_MS = 10 * 60 * 1000; // 10 minutes
const jwksCache = new Map<string, JwksCacheEntry>();

export function clearJwksCache(): void {
	jwksCache.clear();
}

export function normalizeTeamDomain(raw: string): string {
	const trimmed = raw.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
	return trimmed.toLowerCase();
}

export function parseAllowedEmails(raw: string | undefined): string[] {
	if (!raw) return [];
	return raw
		.split(",")
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
}

/**
 * Fail-closed: Cloudflare Access admin auth requires team domain, AUD tag,
 * AND an explicit finite admin email allowlist (`CF_ACCESS_ALLOWED_EMAILS`).
 */
export function isCloudflareAccessConfigured(env: AccessEnv): boolean {
	return Boolean(
		env.CF_ACCESS_TEAM_DOMAIN?.trim() &&
			env.CF_ACCESS_AUD?.trim() &&
			parseAllowedEmails(env.CF_ACCESS_ALLOWED_EMAILS).length > 0,
	);
}

/** Extract JWT from Cloudflare Access header or HttpOnly `CF_Authorization` cookie. */
export function extractAccessJwt(request: Request): string | null {
	const headerJwt = request.headers.get("Cf-Access-Jwt-Assertion")?.trim();
	if (headerJwt) return headerJwt;

	const cookieHeader = request.headers.get("Cookie");
	if (!cookieHeader) return null;
	for (const part of cookieHeader.split(";")) {
		const idx = part.indexOf("=");
		if (idx === -1) continue;
		const name = part.slice(0, idx).trim();
		if (name === "CF_Authorization") {
			const val = part.slice(idx + 1).trim();
			if (val) return decodeURIComponent(val);
		}
	}
	return null;
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
	const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
	const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
	const binary = atob(padded);
	const bytes = new Uint8Array(new ArrayBuffer(binary.length));
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

function decodeJwtJson<T>(segment: string): T | null {
	try {
		const text = new TextDecoder().decode(base64UrlToBytes(segment));
		return JSON.parse(text) as T;
	} catch {
		return null;
	}
}

async function fetchJwks(teamDomain: string, forceRefresh = false): Promise<JwkWithKid[]> {
	const now = Date.now();
	const cached = jwksCache.get(teamDomain);
	if (!forceRefresh && cached && now - cached.fetchedAt < JWKS_TTL_MS) {
		return cached.keys;
	}

	const url = `https://${teamDomain}/cdn-cgi/access/certs`;
	const res = await fetch(url, {
		headers: { Accept: "application/json" },
		signal: AbortSignal.timeout(8_000),
	});
	if (!res.ok) {
		throw new Error(`Failed to fetch Cloudflare Access JWKS (HTTP ${res.status})`);
	}
	const data = (await res.json()) as { keys?: JwkWithKid[] };
	const keys = Array.isArray(data.keys) ? data.keys : [];
	jwksCache.set(teamDomain, { keys, fetchedAt: now });
	return keys;
}

async function verifyRs256Signature(
	jwk: JwkWithKid,
	signingInput: string,
	signatureSegment: string,
): Promise<boolean> {
	try {
		const cryptoKey = await crypto.subtle.importKey(
			"jwk",
			jwk,
			{ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
			false,
			["verify"],
		);
		const signatureBytes = base64UrlToBytes(signatureSegment);
		const dataBytes = new TextEncoder().encode(signingInput);
		return await crypto.subtle.verify(
			"RSASSA-PKCS1-v1_5",
			cryptoKey,
			signatureBytes,
			dataBytes,
		);
	} catch {
		return false;
	}
}

/**
 * Cryptographically verify a Cloudflare Access JWT on the incoming request.
 * Returns the authenticated `{ email, sub }` identity or `null` if invalid/absent.
 */
export async function verifyCloudflareAccess(
	request: Request,
	env: AccessEnv,
): Promise<AccessIdentity | null> {
	if (!isCloudflareAccessConfigured(env)) return null;

	const jwt = extractAccessJwt(request);
	if (!jwt) return null;

	const parts = jwt.split(".");
	if (parts.length !== 3) return null;
	const [headerSeg, payloadSeg, sigSeg] = parts;

	const header = decodeJwtJson<{ alg?: string; kid?: string }>(headerSeg);
	const payload = decodeJwtJson<{
		aud?: string | string[];
		iss?: string;
		exp?: number;
		nbf?: number;
		email?: string;
		sub?: string;
	}>(payloadSeg);
	if (!header || !payload) return null;
	if (header.alg !== "RS256" || !header.kid) return null;

	const teamDomain = normalizeTeamDomain(env.CF_ACCESS_TEAM_DOMAIN!);
	const expectedIssuer = `https://${teamDomain}`;
	const expectedAud = env.CF_ACCESS_AUD!.trim();

	// 1. Validate issuer
	const actualIssuer = payload.iss?.trim().replace(/\/+$/, "").toLowerCase();
	if (actualIssuer !== expectedIssuer) return null;

	// 2. Validate audience
	const audList = Array.isArray(payload.aud)
		? payload.aud
		: typeof payload.aud === "string"
			? [payload.aud]
			: [];
	if (!audList.includes(expectedAud)) return null;

	// 3. Validate expiry & not-before (60s clock-skew tolerance)
	const nowSec = Math.floor(Date.now() / 1000);
	if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
	if (typeof payload.nbf === "number" && payload.nbf > nowSec + 60) return null;

	// 4. Mandatory finite admin email allowlist (defense in depth alongside Zero Trust policy)
	const email = (payload.email ?? "").trim().toLowerCase();
	const allowed = parseAllowedEmails(env.CF_ACCESS_ALLOWED_EMAILS);
	if (!email || allowed.length === 0 || !allowed.includes(email)) return null;

	// 5. Verify RS256 cryptographic signature against Cloudflare Access JWKS
	let keys: JwkWithKid[];
	try {
		keys = await fetchJwks(teamDomain, false);
	} catch (err) {
		console.error("Cloudflare Access JWKS fetch failed", err);
		return null;
	}

	let matchingKey = keys.find((k) => k.kid === header.kid);
	if (!matchingKey) {
		// Handle key rotation by forcing one refresh
		try {
			keys = await fetchJwks(teamDomain, true);
			matchingKey = keys.find((k) => k.kid === header.kid);
		} catch {
			return null;
		}
	}
	if (!matchingKey) return null;

	const validSig = await verifyRs256Signature(matchingKey, `${headerSeg}.${payloadSeg}`, sigSeg);
	if (!validSig) return null;

	return {
		email: email || payload.sub || "admin",
		sub: payload.sub || email || "admin",
	};
}
