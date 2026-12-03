import { afterEach, describe, expect, it, vi } from "vitest";
import { extractJson, getProvider, type LlmEnv } from "./index";
import { extractPaperResults, numberAppearsInExcerpt } from "./prompts";
import type { LeaderboardEntry } from "../../shared/schema";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it("reads an OpenAI-compatible Workers AI response", async () => {
	const run = vi.fn(async () => ({ choices: [{ message: { content: "Actual assistant text" } }] }));
	const provider = getProvider({ AI: { run }, LLM_PROVIDER: "workers-ai" } as unknown as Env);
	await expect(provider.complete({ system: "test", user: "test" })).resolves.toBe("Actual assistant text");
});

describe("AnthropicProvider", () => {
	it("calls the Anthropic Messages API when configured", async () => {
		const fetchMock = vi.fn(async () => new Response(JSON.stringify({
			content: [{ type: "text", text: '{"ok":true}' }],
		}), { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);
		const provider = getProvider({
			LLM_PROVIDER: "anthropic",
			ANTHROPIC_API_KEY: "sk-ant-test",
			ANTHROPIC_MODEL: "claude-sonnet-4-20250514",
		} as unknown as LlmEnv);
		await expect(provider.complete({ system: "sys", user: "usr" })).resolves.toBe('{"ok":true}');
		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.anthropic.com/v1/messages",
			expect.objectContaining({
				method: "POST",
				headers: expect.objectContaining({
					"x-api-key": "sk-ant-test",
					"anthropic-version": "2023-06-01",
				}),
			}),
		);
	});

	it("throws when ANTHROPIC_API_KEY is missing", () => {
		expect(() => getProvider({ LLM_PROVIDER: "anthropic" } as unknown as LlmEnv)).toThrow("ANTHROPIC_API_KEY");
	});

	it("throws on non-OK Anthropic HTTP responses", async () => {
		vi.stubGlobal("fetch", vi.fn(async () => new Response("error", { status: 502 })));
		const provider = getProvider({
			LLM_PROVIDER: "anthropic",
			ANTHROPIC_API_KEY: "sk-ant-test",
		} as unknown as LlmEnv);
		await expect(provider.complete({ system: "sys", user: "usr" })).rejects.toThrow("Anthropic API HTTP 502");
	});
});

describe("DeepSeek & Gemini providers with priority failover", () => {
	it("prioritizes DeepSeek in auto mode when both DeepSeek and Gemini keys exist", async () => {
		const fetchMock = vi.fn(async () => new Response(JSON.stringify({
			choices: [{ message: { content: "DeepSeek 中文输出" } }],
		}), { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const provider = getProvider({
			LLM_PROVIDER: "auto",
			DEEPSEEK_API_KEY: "sk-ds-test",
			DEEPSEEK_MODEL: "deepseek-chat",
			GEMINI_API_KEY: "gem-test",
			GEMINI_MODEL: "gemini-3.5-flash-lite",
		} as unknown as LlmEnv);

		await expect(provider.complete({ system: "sys", user: "usr" })).resolves.toBe("DeepSeek 中文输出");
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.deepseek.com/chat/completions",
			expect.objectContaining({
				method: "POST",
				headers: expect.objectContaining({ Authorization: "Bearer sk-ds-test" }),
			}),
		);
	});

	it("automatically falls back from DeepSeek to Gemini when DeepSeek returns 503", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		const fetchMock = vi.fn(async (url: string) => {
			if (url.includes("deepseek.com")) {
				return new Response("upstream busy", { status: 503 });
			}
			return new Response(JSON.stringify({
				candidates: [{ content: { parts: [{ text: "Gemini fallback output" }] } }],
			}), { status: 200 });
		});
		vi.stubGlobal("fetch", fetchMock);

		const provider = getProvider({
			LLM_PROVIDER: "auto",
			DEEPSEEK_API_KEY: "sk-ds-test",
			GEMINI_API_KEY: "gem-test",
			GEMINI_MODEL: "gemini-3.5-flash-lite",
		} as unknown as LlmEnv);

		await expect(provider.complete({ system: "sys", user: "usr" })).resolves.toBe("Gemini fallback output");
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls[1][0]).toContain("generativelanguage.googleapis.com");
	});

	it("calls Gemini directly when LLM_PROVIDER=gemini", async () => {
		const fetchMock = vi.fn(async () => new Response(JSON.stringify({
			candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
		}), { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const provider = getProvider({
			LLM_PROVIDER: "gemini",
			GEMINI_API_KEY: "gem-direct",
			GEMINI_MODEL: "gemini-3.5-flash-lite",
		} as unknown as LlmEnv);

		await expect(provider.complete({ system: "sys", user: "usr", jsonMode: true })).resolves.toBe('{"ok":true}');
		expect(fetchMock).toHaveBeenCalledWith(
			"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
			expect.objectContaining({
				headers: expect.objectContaining({ "x-goog-api-key": "gem-direct" }),
			}),
		);
	});
});

describe("extractJson", () => {
	it("extracts a bare JSON object", () => {
		expect(extractJson('{"a":1}')).toBe('{"a":1}');
	});
	it("extracts from a markdown fence", () => {
		expect(extractJson('```json\n{"a":1}\n```')).toBe('{"a":1}');
	});
	it("ignores leading prose", () => {
		expect(extractJson('Sure! Here: {"a":[1,2]} done')).toBe('{"a":[1,2]}');
	});
	it("handles braces inside strings", () => {
		expect(extractJson('{"a":"}{"}')).toBe('{"a":"}{"}');
	});
	it("returns null when there is no JSON", () => {
		expect(extractJson("no json here")).toBeNull();
	});
});

function entry(over: Partial<LeaderboardEntry>): LeaderboardEntry {
	return {
		benchmarkKey: "robochallenge",
		modelSlug: "spirit-v15",
		metric: "success_rate",
		score: null,
		successRate: 50.33,
		rank: 1,
		evaluatedAt: "2026-05-20",
		comparabilityFlag: null,
		provenance: {
			sourceKey: "robochallenge",
			url: "https://robochallenge.ai",
			fetchedAt: "2026-05-20T00:00:00Z",
			verbatimExcerpt: "Spirit v1.5 success 50.33%",
			confidence: 1,
			verified: true,
		},
		...over,
	};
}

describe("numberAppearsInExcerpt guardrail", () => {
	it("accepts a row whose number is in the excerpt", () => {
		expect(numberAppearsInExcerpt(entry({}))).toBe(true);
	});
	it("rejects a fabricated number not in the excerpt", () => {
		expect(
			numberAppearsInExcerpt(
				entry({
					successRate: 99.9,
					provenance: { ...entry({}).provenance, verbatimExcerpt: "success 50.33%" },
				}),
			),
		).toBe(false);
	});
	it("passes rank-only rows that carry no number", () => {
		expect(numberAppearsInExcerpt(entry({ successRate: null, score: null }))).toBe(
			true,
		);
	});
});

describe("extractPaperResults", () => {
	const paper = {
		arxivId: "2504.16054",
		title: "π0.5: a Vision-Language-Action Model",
		abstract: "Evaluated on LIBERO, π0.5 achieves 88.4% success rate across all four suites.",
		publishedAt: "2026-11-20T00:00:00Z",
	};

	it("accepts grounded results as unverified canonical entries and drops ungrounded rows", async () => {
		const run = vi.fn(async () => ({
			response: JSON.stringify({
				rows: [
					{
						modelSlug: "pi0.5",
						benchmarkKey: "libero",
						metric: "success_rate",
						score: null,
						successRate: 88.4,
						verbatimExcerpt: "π0.5 achieves 88.4% success rate",
						confidence: 0.95,
					},
					{
						modelSlug: "pi0.5",
						benchmarkKey: "libero",
						metric: "success_rate",
						score: null,
						successRate: 99.1,
						verbatimExcerpt: "not actually in the abstract 99.1%",
						confidence: 0.9,
					},
					{
						modelSlug: "pi0.5",
						benchmarkKey: "libero",
						metric: "success_rate",
						score: null,
						successRate: 77.7,
						verbatimExcerpt: "Evaluated on LIBERO",
						confidence: 0.9,
					},
					{
						modelSlug: "pi0.5",
						benchmarkKey: "invented-bench",
						metric: "success_rate",
						score: null,
						successRate: 88.4,
						verbatimExcerpt: "π0.5 achieves 88.4% success rate",
						confidence: 0.9,
					},
				],
			}),
		}));
		const results = await extractPaperResults(
			{ AI: { run }, LLM_PROVIDER: "workers-ai" } as unknown as LlmEnv,
			paper,
		);
		expect(results).toHaveLength(1);
		expect(results[0].benchmark.key).toBe("libero");
		expect(results[0].model.slug).toBe("pi05");
		expect(results[0].entry).toMatchObject({
			benchmarkKey: "libero",
			modelSlug: "pi05",
			successRate: 88.4,
			provenance: {
				sourceKey: "arxiv-vla",
				verified: false,
				confidence: 0.7,
			},
		});
	});
});
