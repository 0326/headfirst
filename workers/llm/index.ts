import type { z } from "zod";

/**
 * LLM provider abstraction. Supports Workers AI (binding `AI`) and Anthropic
 * Claude Messages API (`LLM_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`).
 * Callers never depend on a concrete provider.
 */
export interface LLMProvider {
	complete(opts: { system: string; user: string }): Promise<string>;
}

export type LlmEnv = Omit<Env, "LLM_PROVIDER" | "WORKERS_AI_MODEL"> & {
	LLM_PROVIDER?: string;
	WORKERS_AI_MODEL?: string;
	ANTHROPIC_API_KEY?: string;
	ANTHROPIC_MODEL?: string;
};

class WorkersAiProvider implements LLMProvider {
	constructor(
		private ai: Ai,
		private model: string,
	) {}

	async complete({ system, user }: { system: string; user: string }) {
		const res = (await this.ai.run(this.model as keyof AiModels, {
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: user },
			],
			max_tokens: 420,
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
	constructor(
		private apiKey: string,
		private model: string,
	) {}

	async complete({ system, user }: { system: string; user: string }) {
		const res = await fetch("https://api.anthropic.com/v1/messages", {
			method: "POST",
			headers: {
				"x-api-key": this.apiKey,
				"anthropic-version": "2023-06-01",
				"content-type": "application/json",
			},
			body: JSON.stringify({
				model: this.model,
				max_tokens: 512,
				system,
				messages: [{ role: "user", content: user }],
			}),
			signal: AbortSignal.timeout(20_000),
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

export function getProvider(env: LlmEnv): LLMProvider {
	switch (env.LLM_PROVIDER) {
		case "anthropic": {
			const apiKey = env.ANTHROPIC_API_KEY?.trim();
			if (!apiKey) {
				throw new Error("ANTHROPIC_API_KEY is required when LLM_PROVIDER=anthropic");
			}
			return new AnthropicProvider(
				apiKey,
				env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
			);
		}
		case "workers-ai":
		default:
			return new WorkersAiProvider(
				env.AI,
				env.WORKERS_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
			);
	}
}

/**
 * Generate a structured object from the LLM and validate it against a Zod
 * schema. Extracts the first JSON object/array from the response and retries
 * once on parse/validation failure. Returns null if it still fails — callers
 * MUST treat null as "could not enrich" and keep the record unenriched rather
 * than fabricating data (guardrail).
 */
export async function generateStructured<T>(
	env: LlmEnv,
	opts: { system: string; user: string; schema: z.ZodType<T> },
): Promise<T | null> {
	const provider = getProvider(env);
	const sys = `${opts.system}\n\nRespond with ONLY valid minified JSON. No prose, no markdown fences.`;
	for (let attempt = 0; attempt < 2; attempt++) {
		let raw = "";
		try {
			raw = await provider.complete({ system: sys, user: opts.user });
			const json = extractJson(raw);
			if (!json) continue;
			const parsed = opts.schema.safeParse(JSON.parse(json));
			if (parsed.success) return parsed.data;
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
