import type { z } from "zod";

/**
 * LLM provider abstraction.
 *
 * Supported providers:
 * - `deepseek`: OpenAI-compatible DeepSeek API (`DEEPSEEK_API_KEY`, default `deepseek-chat`)
 * - `gemini`: Google Gemini GenerateContent API (`GEMINI_API_KEY`, default `gemini-3.5-flash-lite`)
 * - `anthropic`: Anthropic Claude Messages API (`ANTHROPIC_API_KEY`)
 * - `workers-ai`: Cloudflare Workers AI binding (`AI`)
 * - `auto` (default): prioritizes DeepSeek → Gemini → Anthropic → Workers AI with automatic failover.
 */
export interface LLMCompletionOptions {
	system: string;
	user: string;
	maxTokens?: number;
	temperature?: number;
	jsonMode?: boolean;
}

export interface LLMProvider {
	readonly name?: string;
	complete(opts: LLMCompletionOptions): Promise<string>;
}

export type LlmEnv = Omit<Env, "LLM_PROVIDER" | "WORKERS_AI_MODEL" | "DEEPSEEK_MODEL" | "GEMINI_MODEL" | "LLM_DAILY_LIMIT"> & {
	LLM_PROVIDER?: string;
	DEEPSEEK_API_KEY?: string;
	DEEPSEEK_MODEL?: string;
	DEEPSEEK_BASE_URL?: string;
	GEMINI_API_KEY?: string;
	GEMINI_MODEL?: string;
	ANTHROPIC_API_KEY?: string;
	ANTHROPIC_MODEL?: string;
	WORKERS_AI_MODEL?: string;
	LLM_DAILY_LIMIT?: string;
};

class DeepSeekProvider implements LLMProvider {
	readonly name = "deepseek";
	constructor(
		private apiKey: string,
		private model: string,
		private baseUrl: string,
	) {}

	async complete({ system, user, maxTokens = 900, temperature = 0.2, jsonMode = false }: LLMCompletionOptions) {
		const endpoint = `${this.baseUrl.replace(/\/+$/, "")}/chat/completions`;
		const body: Record<string, unknown> = {
			model: this.model,
			max_tokens: maxTokens,
			temperature,
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: user },
			],
		};
		if (jsonMode) {
			body.response_format = { type: "json_object" };
		}
		const res = await fetch(endpoint, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${this.apiKey}`,
				"content-type": "application/json",
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(25_000),
		});
		if (!res.ok) {
			throw new Error(`DeepSeek API HTTP ${res.status}`);
		}
		const data = (await res.json()) as {
			choices?: Array<{ message?: { content?: string | null } }>;
		};
		return data.choices?.[0]?.message?.content ?? "";
	}
}

class GeminiProvider implements LLMProvider {
	readonly name = "gemini";
	constructor(
		private apiKey: string,
		private model: string,
	) {}

	async complete({ system, user, maxTokens = 900, temperature = 0.2, jsonMode = false }: LLMCompletionOptions) {
		const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
		const generationConfig: Record<string, unknown> = {
			maxOutputTokens: maxTokens,
			temperature,
		};
		if (jsonMode) {
			generationConfig.responseMimeType = "application/json";
		}
		const res = await fetch(url, {
			method: "POST",
			headers: {
				"x-goog-api-key": this.apiKey,
				"content-type": "application/json",
			},
			body: JSON.stringify({
				systemInstruction: { parts: [{ text: system }] },
				contents: [{ role: "user", parts: [{ text: user }] }],
				generationConfig,
			}),
			signal: AbortSignal.timeout(25_000),
		});
		if (!res.ok) {
			throw new Error(`Gemini API HTTP ${res.status}`);
		}
		const data = (await res.json()) as {
			candidates?: Array<{
				content?: { parts?: Array<{ text?: string }> };
			}>;
		};
		return (
			data.candidates?.[0]?.content?.parts
				?.map((part) => part.text ?? "")
				.join("") ?? ""
		);
	}
}

class WorkersAiProvider implements LLMProvider {
	readonly name = "workers-ai";
	constructor(
		private ai: Ai,
		private model: string,
	) {}

	async complete({ system, user, maxTokens = 600 }: LLMCompletionOptions) {
		const res = (await this.ai.run(this.model as keyof AiModels, {
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: user },
			],
			max_tokens: maxTokens,
		})) as {
			response?: string | Record<string, unknown>;
			choices?: { message?: { content?: string | null } }[];
		};
		if (typeof res.response === "string") return res.response;
		if (res.response) return JSON.stringify(res.response);
		return res.choices?.[0]?.message?.content ?? "";
	}
}

class AnthropicProvider implements LLMProvider {
	readonly name = "anthropic";
	constructor(
		private apiKey: string,
		private model: string,
	) {}

	async complete({ system, user, maxTokens = 800, temperature = 0.2 }: LLMCompletionOptions) {
		const res = await fetch("https://api.anthropic.com/v1/messages", {
			method: "POST",
			headers: {
				"x-api-key": this.apiKey,
				"anthropic-version": "2023-06-01",
				"content-type": "application/json",
			},
			body: JSON.stringify({
				model: this.model,
				max_tokens: maxTokens,
				temperature,
				system,
				messages: [{ role: "user", content: user }],
			}),
			signal: AbortSignal.timeout(25_000),
		});
		if (!res.ok) {
			throw new Error(`Anthropic API HTTP ${res.status}`);
		}
		const data = (await res.json()) as {
			content?: Array<{ type?: string; text?: string }>;
		};
		return (
			data.content
				?.filter((block) => block.type === "text" && typeof block.text === "string")
				.map((block) => block.text!)
				.join("") ?? ""
		);
	}
}

class FallbackProvider implements LLMProvider {
	readonly name: string;
	constructor(private providers: LLMProvider[]) {
		this.name = providers.map((p) => p.name ?? "custom").join(" -> ");
	}

	async complete(opts: LLMCompletionOptions): Promise<string> {
		let lastError: unknown;
		for (const provider of this.providers) {
			try {
				const out = await provider.complete(opts);
				if (out.trim()) return out;
			} catch (err) {
				lastError = err;
				console.warn(`LLM provider ${provider.name ?? "unknown"} failed; trying fallback`, err);
			}
		}
		throw lastError instanceof Error ? lastError : new Error("All configured LLM providers failed");
	}
}

function buildDeepSeek(env: LlmEnv): DeepSeekProvider | null {
	const apiKey = env.DEEPSEEK_API_KEY?.trim();
	if (!apiKey) return null;
	return new DeepSeekProvider(
		apiKey,
		env.DEEPSEEK_MODEL?.trim() || "deepseek-chat",
		env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com",
	);
}

function buildGemini(env: LlmEnv): GeminiProvider | null {
	const apiKey = env.GEMINI_API_KEY?.trim();
	if (!apiKey) return null;
	return new GeminiProvider(apiKey, env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite");
}

function buildAnthropic(env: LlmEnv): AnthropicProvider | null {
	const apiKey = env.ANTHROPIC_API_KEY?.trim();
	if (!apiKey) return null;
	return new AnthropicProvider(apiKey, env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-20250514");
}

function buildWorkersAi(env: LlmEnv): WorkersAiProvider | null {
	if (!env.AI) return null;
	return new WorkersAiProvider(
		env.AI,
		env.WORKERS_AI_MODEL?.trim() || "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
	);
}

/**
 * Resolve the active LLM provider chain.
 * - Explicit `deepseek` / `gemini` / `anthropic` / `workers-ai` enforces that provider
 *   (with optional Gemini fallback if `LLM_PROVIDER=deepseek` and `GEMINI_API_KEY` is also configured).
 * - `auto` (default) prioritizes DeepSeek → Gemini → Anthropic → Workers AI.
 */
export function getProvider(env: LlmEnv): LLMProvider {
	const mode = env.LLM_PROVIDER?.trim().toLowerCase() || "auto";

	if (mode === "deepseek") {
		const primary = buildDeepSeek(env);
		if (!primary) {
			throw new Error("DEEPSEEK_API_KEY is required when LLM_PROVIDER=deepseek");
		}
		const backup = buildGemini(env);
		return backup ? new FallbackProvider([primary, backup]) : primary;
	}

	if (mode === "gemini") {
		const primary = buildGemini(env);
		if (!primary) {
			throw new Error("GEMINI_API_KEY is required when LLM_PROVIDER=gemini");
		}
		return primary;
	}

	if (mode === "anthropic") {
		const primary = buildAnthropic(env);
		if (!primary) {
			throw new Error("ANTHROPIC_API_KEY is required when LLM_PROVIDER=anthropic");
		}
		return primary;
	}

	if (mode === "workers-ai") {
		return new WorkersAiProvider(
			env.AI,
			env.WORKERS_AI_MODEL?.trim() || "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
		);
	}

	// `auto`: DeepSeek first -> Gemini -> Anthropic -> Workers AI
	const chain = [
		buildDeepSeek(env),
		buildGemini(env),
		buildAnthropic(env),
		buildWorkersAi(env),
	].filter((p): p is NonNullable<typeof p> => p !== null);

	if (chain.length === 0) {
		throw new Error("No LLM provider configured (set DEEPSEEK_API_KEY, GEMINI_API_KEY, or AI binding)");
	}
	return chain.length === 1 ? chain[0] : new FallbackProvider(chain);
}

export async function getLlmStatus(env: LlmEnv): Promise<{
	mode: string;
	chain: string[];
	dailyCalls: number;
	dailyLimit: number;
}> {
	const mode = env.LLM_PROVIDER?.trim().toLowerCase() || "auto";
	const chain: string[] = [];
	if (env.DEEPSEEK_API_KEY?.trim()) chain.push(`deepseek:${env.DEEPSEEK_MODEL || "deepseek-chat"}`);
	if (env.GEMINI_API_KEY?.trim()) chain.push(`gemini:${env.GEMINI_MODEL || "gemini-3.5-flash-lite"}`);
	if (env.ANTHROPIC_API_KEY?.trim()) chain.push(`anthropic:${env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514"}`);
	if (env.AI) chain.push(`workers-ai:${env.WORKERS_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"}`);

	const dailyLimit = Math.max(0, Number(env.LLM_DAILY_LIMIT ?? 400) || 400);
	let dailyCalls = 0;
	if (env.CACHE?.get) {
		const key = `llm:calls:${new Date().toISOString().slice(0, 10)}`;
		const raw = await env.CACHE.get(key).catch(() => null);
		dailyCalls = raw ? Number(raw) || 0 : 0;
	}
	return { mode, chain, dailyCalls, dailyLimit };
}

/**
 * Lightweight daily LLM budget circuit-breaker backed by KV.
 * Returns true if under budget (and increments today's call count), false if tripped.
 */
export async function consumeLlmBudget(env: LlmEnv): Promise<boolean> {
	if (!env.CACHE?.get || !env.CACHE?.put) return true;
	const rawLimit = env.LLM_DAILY_LIMIT;
	if (rawLimit === "0") return false;
	const limit = Math.max(1, Number(rawLimit ?? 400) || 400);
	const key = `llm:calls:${new Date().toISOString().slice(0, 10)}`;
	const current = Number((await env.CACHE.get(key).catch(() => null)) ?? 0) || 0;
	if (current >= limit) {
		console.warn(`LLM daily budget limit reached (${current}/${limit})`);
		return false;
	}
	await env.CACHE.put(key, String(current + 1), { expirationTtl: 172_800 }).catch(() => {});
	return true;
}

/**
 * Generate a structured object from the LLM and validate it against a Zod
 * schema. Extracts the first JSON object/array from the response and retries
 * once on parse/validation failure. Returns null if it still fails — callers
 * MUST treat null as "could not enrich" and keep the record unenriched rather
 * than fabricating data (guardrail).
 */
export async function generateStructured<S extends z.ZodTypeAny>(
	env: LlmEnv,
	opts: { system: string; user: string; schema: S; maxTokens?: number },
): Promise<z.output<S> | null> {
	if (!(await consumeLlmBudget(env))) return null;
	const provider = getProvider(env);
	const sys = `${opts.system}\n\nRespond with ONLY valid minified JSON. No prose, no markdown fences.`;
	for (let attempt = 0; attempt < 2; attempt++) {
		let raw = "";
		try {
			raw = await provider.complete({
				system: sys,
				user: opts.user,
				maxTokens: opts.maxTokens ?? 900,
				jsonMode: true,
			});
			const json = extractJson(raw);
			if (!json) continue;
			const parsed = opts.schema.safeParse(JSON.parse(json));
			if (parsed.success) return parsed.data as z.output<S>;
		} catch (err) {
			console.warn(`generateStructured attempt ${attempt} failed`, err);
		}
	}
	return null;
}

/** Pull the first balanced JSON object or array out of an LLM response. */
export function extractJson(text: string): string | null {
	const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
	const body = fenced ? fenced[1] : text;
	const start = body.search(/[[{]/);
	if (start === -1) return null;
	const open = body[start];
	const close = open === "{" ? "}" : "]";
	let depth = 0;
	let inStr = false;
	let esc = false;
	for (let i = start; i < body.length; i++) {
		const ch = body[i];
		if (inStr) {
			if (esc) esc = false;
			else if (ch === "\\") esc = true;
			else if (ch === '"') inStr = false;
			continue;
		}
		if (ch === '"') inStr = true;
		else if (ch === open) depth++;
		else if (ch === close) {
			depth--;
			if (depth === 0) return body.slice(start, i + 1);
		}
	}
	return null;
}
