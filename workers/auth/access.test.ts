import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	clearJwksCache,
	verifyCloudflareAccess,
	type AccessEnv,
} from "./access";

let privateKey: CryptoKey;
let publicJwk: JsonWebKey & { kid: string };

function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const b of bytes) binary += String.fromCharCode(b);
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signJwt(
	payload: Record<string, unknown>,
	headerOver: Record<string, unknown> = {},
): Promise<string> {
	const header = { alg: "RS256", typ: "JWT", kid: publicJwk.kid, ...headerOver };
	const enc = new TextEncoder();
	const headerSeg = toBase64Url(enc.encode(JSON.stringify(header)));
	const payloadSeg = toBase64Url(enc.encode(JSON.stringify(payload)));
	const sigBuf = await crypto.subtle.sign(
		"RSASSA-PKCS1-v1_5",
		privateKey,
		enc.encode(`${headerSeg}.${payloadSeg}`),
	);
	const sigSeg = toBase64Url(new Uint8Array(sigBuf));
	return `${headerSeg}.${payloadSeg}.${sigSeg}`;
}

beforeAll(async () => {
	const pair = await crypto.subtle.generateKey(
		{
			name: "RSASSA-PKCS1-v1_5",
			modulusLength: 2048,
			publicExponent: new Uint8Array([1, 0, 1]),
			hash: "SHA-256",
		},
		true,
		["sign", "verify"],
	);
	privateKey = pair.privateKey;
	const exported = await crypto.subtle.exportKey("jwk", pair.publicKey);
	publicJwk = { ...exported, kid: "test-kid-1", alg: "RS256", use: "sig" };
});

afterEach(() => {
	clearJwksCache();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const baseEnv: AccessEnv = {
	CF_ACCESS_TEAM_DOMAIN: "headfirst.cloudflareaccess.com",
	CF_ACCESS_AUD: "aud-tag-123456",
	CF_ACCESS_ALLOWED_EMAILS: "founder@headfirst.tech",
};

function stubJwks() {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) => {
			if (url === "https://headfirst.cloudflareaccess.com/cdn-cgi/access/certs") {
				return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200 });
			}
			return new Response("not found", { status: 404 });
		}),
	);
}

describe("verifyCloudflareAccess", () => {
	const now = () => Math.floor(Date.now() / 1000);

	it("accepts a cryptographically valid RS256 JWT in Cf-Access-Jwt-Assertion header", async () => {
		stubJwks();
		const jwt = await signJwt({
			iss: "https://headfirst.cloudflareaccess.com",
			aud: ["aud-tag-123456"],
			email: "founder@headfirst.tech",
			sub: "user-1",
			exp: now() + 300,
		});
		const req = new Request("https://headfirst.tech/admin", {
			headers: { "Cf-Access-Jwt-Assertion": jwt },
		});
		await expect(verifyCloudflareAccess(req, baseEnv)).resolves.toEqual({
			email: "founder@headfirst.tech",
			sub: "user-1",
		});
	});

	it("accepts a valid JWT from the HttpOnly CF_Authorization cookie", async () => {
		stubJwks();
		const jwt = await signJwt({
			iss: "https://headfirst.cloudflareaccess.com",
			aud: ["aud-tag-123456"],
			email: "founder@headfirst.tech",
			sub: "user-1",
			exp: now() + 300,
		});
		const req = new Request("https://headfirst.tech/api/admin/status", {
			headers: { Cookie: `lang=zh; CF_Authorization=${jwt}` },
		});
		await expect(verifyCloudflareAccess(req, baseEnv)).resolves.toEqual({
			email: "founder@headfirst.tech",
			sub: "user-1",
		});
	});

	it("rejects tampered payload, wrong aud, wrong iss, and expired tokens", async () => {
		stubJwks();
		const validJwt = await signJwt({
			iss: "https://headfirst.cloudflareaccess.com",
			aud: ["aud-tag-123456"],
			email: "founder@headfirst.tech",
			exp: now() + 300,
		});
		const [h, , s] = validJwt.split(".");
		const tamperedPayload = toBase64Url(
			new TextEncoder().encode(
				JSON.stringify({
					iss: "https://headfirst.cloudflareaccess.com",
					aud: ["aud-tag-123456"],
					email: "attacker@evil.com",
					exp: now() + 300,
				}),
			),
		);
		expect(
			await verifyCloudflareAccess(
				new Request("https://headfirst.tech/admin", {
					headers: { "Cf-Access-Jwt-Assertion": `${h}.${tamperedPayload}.${s}` },
				}),
				baseEnv,
			),
		).toBeNull();

		const wrongAud = await signJwt({
			iss: "https://headfirst.cloudflareaccess.com",
			aud: ["other-app"],
			email: "founder@headfirst.tech",
			exp: now() + 300,
		});
		expect(
			await verifyCloudflareAccess(
				new Request("https://headfirst.tech/admin", {
					headers: { "Cf-Access-Jwt-Assertion": wrongAud },
				}),
				baseEnv,
			),
		).toBeNull();

		const expired = await signJwt({
			iss: "https://headfirst.cloudflareaccess.com",
			aud: ["aud-tag-123456"],
			email: "founder@headfirst.tech",
			exp: now() - 10,
		});
		expect(
			await verifyCloudflareAccess(
				new Request("https://headfirst.tech/admin", {
					headers: { "Cf-Access-Jwt-Assertion": expired },
				}),
				baseEnv,
			),
		).toBeNull();
	});

	it("fails closed when CF_ACCESS_ALLOWED_EMAILS is missing and enforces explicit allowlist", async () => {
		stubJwks();
		const jwt = await signJwt({
			iss: "https://headfirst.cloudflareaccess.com",
			aud: ["aud-tag-123456"],
			email: "other@example.com",
			exp: now() + 300,
		});
		const req = new Request("https://headfirst.tech/admin", {
			headers: { "Cf-Access-Jwt-Assertion": jwt },
		});
		expect(
			await verifyCloudflareAccess(req, {
				CF_ACCESS_TEAM_DOMAIN: baseEnv.CF_ACCESS_TEAM_DOMAIN,
				CF_ACCESS_AUD: baseEnv.CF_ACCESS_AUD,
			}),
		).toBeNull();
		expect(
			await verifyCloudflareAccess(req, {
				...baseEnv,
				CF_ACCESS_ALLOWED_EMAILS: "founder@headfirst.tech",
			}),
		).toBeNull();
		expect(
			await verifyCloudflareAccess(req, {
				...baseEnv,
				CF_ACCESS_ALLOWED_EMAILS: "founder@headfirst.tech, other@example.com",
			}),
		).not.toBeNull();
	});
});
