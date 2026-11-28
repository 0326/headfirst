import { describe, expect, it, vi } from "vitest";
import { extractJson, getProvider } from "./index";
import { numberAppearsInExcerpt } from "./prompts";
import type { LeaderboardEntry } from "../../shared/schema";

it("reads an OpenAI-compatible Workers AI response", async () => {
	const run = vi.fn(async () => ({ choices: [{ message: { content: "Actual assistant text" } }] }));
	const provider = getProvider({ AI: { run }, LLM_PROVIDER: "workers-ai" } as unknown as Env);
	await expect(provider.complete({ system: "test", user: "test" })).resolves.toBe("Actual assistant text");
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
