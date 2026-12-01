import { z } from "zod";
import {
	NewsAnalysis,
	PaperClassification,
	ResultExtraction,
	type Benchmark,
	type LeaderboardEntry,
	type Model,
	type Paper,
	type SourceTier,
} from "../../shared/schema";
import { resolveCanonicalModel } from "../sources/models";
import { consumeLlmBudget, generateStructured, getProvider, type LlmEnv } from "./index";

export interface KnownBenchmarkSpec {
	benchmark: Benchmark;
	metric: "success_rate" | "avg_len" | "elo";
}

export const KNOWN_BENCHMARKS: Record<string, KnownBenchmarkSpec> = {
	libero: {
		metric: "success_rate",
		benchmark: {
			key: "libero",
			name: "LIBERO",
			kind: "sim",
			comparabilityNotes: "Standard four-suite average (spatial, object, goal, 10).",
		},
	},
	calvin: {
		metric: "avg_len",
		benchmark: {
			key: "calvin",
			name: "CALVIN",
			kind: "sim",
			comparabilityNotes: "ABC→D split. The score is average completed subtasks out of five.",
		},
	},
	maniskill2: {
		metric: "success_rate",
		benchmark: {
			key: "maniskill2",
			name: "ManiSkill2",
			kind: "sim",
			comparabilityNotes: "Success rate for the standard ManiSkill2 aggregate.",
		},
	},
	"simpler-env-google-robot-vm": {
		metric: "success_rate",
		benchmark: {
			key: "simpler-env-google-robot-vm",
			name: "SimplerEnv · Google Robot VM",
			kind: "sim",
			comparabilityNotes: "Success rate for this robot and environment suite.",
		},
	},
	"simpler-env-google-robot-va": {
		metric: "success_rate",
		benchmark: {
			key: "simpler-env-google-robot-va",
			name: "SimplerEnv · Google Robot VA",
			kind: "sim",
			comparabilityNotes: "Success rate for this robot and environment suite.",
		},
	},
	"simpler-env-widowx-vm": {
		metric: "success_rate",
		benchmark: {
			key: "simpler-env-widowx-vm",
			name: "SimplerEnv · WidowX VM",
			kind: "sim",
			comparabilityNotes: "Success rate for this robot and environment suite.",
		},
	},
	robochallenge: {
		metric: "success_rate",
		benchmark: {
			key: "robochallenge",
			name: "RoboChallenge Table30",
			kind: "real",
			comparabilityNotes: "Original Table30 protocol. V2 uses a different set of tasks and scoring.",
		},
	},
	"robochallenge-table30-v2": {
		metric: "success_rate",
		benchmark: {
			key: "robochallenge-table30-v2",
			name: "RoboChallenge Table30 V2",
			kind: "real",
			comparabilityNotes: "Table30 V2 uses an updated set of tasks, robots and scoring protocol.",
		},
	},
	roboarena: {
		metric: "elo",
		benchmark: {
			key: "roboarena",
			name: "RoboArena",
			kind: "real",
			comparabilityNotes: "Pairwise policy ranking on real DROID robots; rating and success percentage measure different things.",
		},
	},
};

const BENCHMARK_ALIASES: Record<string, string> = {
	libero: "libero",
	calvin: "calvin",
	maniskill: "maniskill2",
	maniskill2: "maniskill2",
	"simpler-env-google-robot-vm": "simpler-env-google-robot-vm",
	"simpler-env-google-robot-va": "simpler-env-google-robot-va",
	"simpler-env-widowx-vm": "simpler-env-widowx-vm",
	robochallenge: "robochallenge",
	"robochallenge-table30": "robochallenge",
	"robochallenge-table30-v2": "robochallenge-table30-v2",
	roboarena: "roboarena",
};

function resolveKnownBenchmarkKey(rawKey: string): string | null {
	const normalized = rawKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
	return BENCHMARK_ALIASES[normalized] ?? null;
}

/**
 * Classify a paper: two-sentence summary, embodiment, tasks, benchmarks.
 * Grounded strictly in the title + abstract — the judge later rejects any
 * benchmark/task not supported by the abstract.
 */
export async function classifyPaper(
	env: LlmEnv,
	paper: Pick<Paper, "title" | "abstract">,
): Promise<PaperClassification | null> {
	return generateStructured(env, {
		schema: PaperClassification,
		system:
			"You classify robot-learning / embodied-AI papers. Use ONLY the provided title and abstract — never invent benchmarks or tasks not mentioned. Known benchmarks include: LIBERO, SimplerEnv, CALVIN, ManiSkill, RoboArena, RoboChallenge. Embodiment is the robot body (e.g. franka, aloha, humanoid, so100, multi).",
		user: `Title: ${paper.title}\n\nAbstract: ${paper.abstract}\n\nReturn JSON: {"summaryTwoSentence": string (exactly two sentences), "embodiment": string|null, "tasks": string[], "benchmarks": string[] (only ones explicitly named)}`,
	});
}

export interface ExtractedPaperResult {
	benchmark: Benchmark;
	model: Model;
	entry: LeaderboardEntry;
}

/**
 * Extract quantitative benchmark results reported in a paper's title/abstract.
 * Enforces strict grounding: exact known benchmark key, numeric range check,
 * verbatim excerpt substring check, and numeric presence check. All rows are
 * marked `verified: false` until confirmed by an official leaderboard source.
 */
export async function extractPaperResults(
	env: LlmEnv,
	paper: Pick<Paper, "arxivId" | "title" | "abstract" | "publishedAt">,
): Promise<ExtractedPaperResult[]> {
	const extracted = await generateStructured(env, {
		schema: ResultExtraction,
		system:
			"You extract quantitative robot-policy benchmark results ONLY when explicitly stated in the title or abstract. Allowed benchmarkKey values: libero, calvin, maniskill2, simpler-env-google-robot-vm, simpler-env-google-robot-va, simpler-env-widowx-vm, robochallenge, robochallenge-table30-v2, roboarena. verbatimExcerpt MUST be an exact verbatim substring from the input text containing the reported number. If no explicit numeric benchmark result is stated, return {\"rows\":[]}.",
		user: `Title: ${paper.title}\n\nAbstract: ${paper.abstract}\n\nReturn JSON: {"rows":[{"modelSlug":string,"benchmarkKey":string,"metric":string,"score":number|null,"successRate":number|null,"verbatimExcerpt":string,"confidence":number}]}`,
	});
	if (!extracted) return [];

	const sourceText = `${paper.title} ${paper.abstract}`;
	const fetchedAt = new Date().toISOString();
	const evaluatedAt = paper.publishedAt.slice(0, 10);
	const url = `https://arxiv.org/abs/${paper.arxivId}`;
	const seen = new Set<string>();
	const results: ExtractedPaperResult[] = [];

	for (const row of extracted.rows) {
		const benchKey = resolveKnownBenchmarkKey(row.benchmarkKey);
		if (!benchKey) continue;
		const spec = KNOWN_BENCHMARKS[benchKey];
		if (!spec) continue;

		let score: number | null = null;
		let successRate: number | null = null;
		if (spec.metric === "success_rate") {
			const candidate = row.successRate ?? (row.metric === "success_rate" ? row.score : null);
			if (candidate == null || !Number.isFinite(candidate) || candidate < 0 || candidate > 100) {
				continue;
			}
			successRate = candidate;
		} else if (spec.metric === "avg_len") {
			const candidate = row.score;
			if (candidate == null || !Number.isFinite(candidate) || candidate < 0 || candidate > 5) {
				continue;
			}
			score = candidate;
		} else {
			const candidate = row.score;
			if (candidate == null || !Number.isFinite(candidate)) {
				continue;
			}
			score = candidate;
		}

		if (!excerptAppearsInSource(row.verbatimExcerpt, sourceText)) {
			continue;
		}

		const resolved = resolveCanonicalModel({
			source: "arxiv",
			rawId: row.modelSlug,
			displayName: row.modelSlug,
			paperArxivId: paper.arxivId,
		});
		if (!resolved.slug) continue;

		const dedupeKey = `${spec.benchmark.key}:${resolved.slug}:${spec.metric}`;
		if (seen.has(dedupeKey)) continue;

		const entry: LeaderboardEntry = {
			benchmarkKey: spec.benchmark.key,
			modelSlug: resolved.slug,
			metric: spec.metric,
			score,
			successRate,
			rank: null,
			evaluatedAt,
			comparabilityFlag: "Extracted from arXiv abstract — unverified pending official benchmark confirmation.",
			provenance: {
				sourceKey: "arxiv-vla",
				url,
				fetchedAt,
				verbatimExcerpt: row.verbatimExcerpt.trim(),
				confidence: Math.min(row.confidence, 0.7),
				verified: false,
			},
		};
		if (!numberAppearsInExcerpt(entry)) {
			continue;
		}

		seen.add(dedupeKey);
		results.push({
			benchmark: spec.benchmark,
			model: {
				slug: resolved.slug,
				name: resolved.name,
				family: resolved.family,
				org: resolved.org,
				paperArxivId: resolved.paperArxivId,
				specs: { source: url },
				updatedAt: evaluatedAt,
			},
			entry,
		});
	}

	return results;
}

export interface StoryCandidate {
	storyKey: string;
	title: string;
	entities: string[];
}

/**
 * AIHOT-inspired editorial analysis for Embodied AI news:
 * scores signal vs PR noise (0-100), writes an answer-first Chinese headline,
 * concise 2-3 sentence summary, 1-sentence recommendation reason, extracts
 * entities/tags, and matches against recent story candidates for clustering.
 */
export async function analyzeNewsItem(
	env: LlmEnv,
	item: {
		sourceName: string;
		sourceTier: SourceTier;
		rawTitle: string;
		rawBody: string | null;
		url: string;
	},
	candidates: StoryCandidate[] = [],
): Promise<NewsAnalysis | null> {
	const candidateBlock = candidates.length
		? `\nRecent active stories (if this article reports the EXACT same event/announcement, set matchedStoryKey to that storyKey; otherwise null):\n${candidates
				.slice(0, 12)
				.map((c) => `- ${c.storyKey}: ${c.title}${c.entities.length ? ` [${c.entities.join(", ")}]` : ""}`)
				.join("\n")}`
		: "";

	return generateStructured(env, {
		schema: NewsAnalysis,
		maxTokens: 1100,
		system: [
			"你是「头号前沿（headfirst.tech）」具身智能资讯站主编，同时服务两类读者：普通科技消费者/硬件爱好者，以及具身智能研究者、机器人工程师与行业从业者。",
			"请严格基于原文内容评估并改写一条资讯，严禁编造原文未出现的公司、价格、数字、指标或结论。",
			"评分标准（0-100）：",
			"- 85-100：重磅一手或破圈发布（头部 VLA/世界模型发布、重磅消费级机器人/家用人形/机械臂扫地机/外骨骼新品开售与定价、重大真机量产/评测突破、核心开源大版本）",
			"- 74-84：高价值精选内容（可买可用消费级机器人深度实测与上手体验、重要硬件/灵巧手/机器狗更新、头部公司商业落地与大额融资、重要具身论文）",
			"- 55-73：常规有信息量的行业动态、中小型开源工具、展会快讯或一般性观点分析",
			"- 0-54：低价值噪声（与机器人/具身智能无关的泛 AI 或数码新闻、纯营销软文、无实质内容的转述、老旧新闻重复）",
			"分类（category 必须为以下之一）：",
			"- firsthand（官方一手重磅发布）| consumer（消费级机器人新品、价格/开售、家用/陪伴/扫地机械臂/外骨骼/机器狗上手评测与真实生活落地）| hardware（人形机器人本体、灵巧手、传感器、芯片硬件）| model（VLA、世界模型、机器人策略）| industry（融资、商业落地、政策、行业动态）| opensource（开源框架、数据集、仿真器与工具）| paper（前沿论文与基准）",
			"写作要求：",
			"- titleZh：16-36字中文新闻标题，答案先行，必须自带主体与核心事实（消费新品尽量带上关键形态或价格），不写标题党。",
			"- summaryZh：2句精炼中文摘要，清晰好读，普通人也能看懂核心亮点、实测表现或技术突破，中性客观。",
			"- reasonZh：1句「AI 点评」，说明这条消息对消费者或从业者的实际参考价值。",
			"- tags：2-4个简短中文标签（如 消费级机器人、人形机器人、家用机械臂、外骨骼、VLA、开源、实测）。",
			"- entities：1-4个原文明确提及的核心品牌/机构/产品/模型名（如 宇树、智元、石头科技、1X、Figure、NVIDIA、LeRobot）。",
		].join("\n"),
		user: [
			`Source: ${item.sourceName} (${item.sourceTier})`,
			`URL: ${item.url}`,
			`Title: ${item.rawTitle}`,
			`Content: ${(item.rawBody ?? "").slice(0, 2200) || "(no excerpt)"}`,
			candidateBlock,
			"",
			'Return JSON: {"relevant":boolean,"score":0-100 integer,"category":"firsthand|consumer|model|hardware|industry|paper|opensource","titleZh":string,"summaryZh":string,"reasonZh":string,"titleEn":string|null,"summaryEn":string|null,"tags":string[],"entities":string[],"matchedStoryKey":string|null}',
		].join("\n"),
	});
}

/**
 * Draft a short daily/weekly digest paragraph from highlights. A separate
 * judge pass gates it before publish.
 */
export async function draftDigest(
	env: LlmEnv,
	input: { news?: string[]; papers: string[]; events: string[] },
): Promise<string | null> {
	if (!(await consumeLlmBudget(env))) return null;
	const provider = getProvider(env);
	try {
		const sections = [
			input.news?.length ? `Top News:\n${input.news.join("\n")}` : "",
			input.papers.length ? `Papers:\n${input.papers.join("\n")}` : "",
			input.events.length ? `Events:\n${input.events.join("\n")}` : "",
		].filter(Boolean);
		const text = await provider.complete({
			system:
				"You write a concise, neutral embodied-AI daily briefing for headfirst.tech (First in Embodied AI). 3-5 sentences. Factual, no hype. Only reference the provided items.",
			user: `${sections.join("\n\n")}\n\nWrite the briefing paragraph.`,
			maxTokens: 500,
		});
		return text.trim() || null;
	} catch (err) {
		console.warn("draftDigest failed", err);
		return null;
	}
}

export async function draftDigestZh(
	env: LlmEnv,
	input: { news?: string[]; papers: string[]; events: string[] },
): Promise<string | null> {
	if (!(await consumeLlmBudget(env))) return null;
	const provider = getProvider(env);
	try {
		const sections = [
			input.news?.length ? `今日精选资讯:\n${input.news.join("\n")}` : "",
			input.papers.length ? `前沿论文:\n${input.papers.join("\n")}` : "",
			input.events.length ? `社区与生态动态:\n${input.events.join("\n")}` : "",
		].filter(Boolean);
		const text = await provider.complete({
			system:
				"你是「头号前沿 · 具身智能第一站」主编。只根据给定来源写简洁、中性、事实准确的中文具身智能日报总述（3-5句），先给核心主线再点关键进展，严禁添加来源中没有的数字或判断。",
			user: `${sections.join("\n\n")}\n\n请撰写中文具身日报总述。`,
			maxTokens: 600,
		});
		return text.trim() || null;
	} catch (err) {
		console.warn("draftDigestZh failed", err);
		return null;
	}
}

/**
 * Judge an LLM-drafted summary for hallucination against its source text.
 * Returns true only if the LLM judge confirms every claim is supported.
 * Used as the second-pass QC before any summary/digest is published.
 */
export async function judgeGrounding(
	env: LlmEnv,
	claim: string,
	source: string,
): Promise<boolean> {
	const Verdict = z.object({ supported: z.boolean() });
	const verdict = await generateStructured(env, {
		schema: Verdict,
		system:
			"You are a strict fact-checking judge. Decide if EVERY claim in the candidate text is supported by the source. If anything is unsupported or exaggerated, return supported=false. Default to false when unsure.",
		user: `Source:\n${source}\n\nCandidate:\n${claim}\n\nReturn {"supported": boolean}`,
	});
	return verdict?.supported ?? false;
}

/**
 * Verify that an LLM-cited verbatim excerpt actually appears in the source
 * text after collapsing whitespace.
 */
export function excerptAppearsInSource(excerpt: string, source: string): boolean {
	const cleanExcerpt = excerpt.replace(/\s+/g, " ").trim().toLowerCase();
	if (cleanExcerpt.length < 4) return false;
	const cleanSource = source.replace(/\s+/g, " ").trim().toLowerCase();
	return cleanSource.includes(cleanExcerpt);
}

/**
 * Deterministic guardrail for extracted leaderboard rows: the reported number
 * must literally appear in the verbatim excerpt. No LLM needed — this is the
 * cheap, reliable cross-check that keeps fabricated scores out.
 */
export function numberAppearsInExcerpt(entry: LeaderboardEntry): boolean {
	const excerpt = entry.provenance.verbatimExcerpt;
	const candidates = [entry.score, entry.successRate].filter(
		(n): n is number => n != null,
	);
	if (candidates.length === 0) return true; // rank-only rows have no number to check
	return candidates.some((n) => excerptHasNumber(excerpt, n));
}

function excerptHasNumber(excerpt: string, n: number): boolean {
	const nums = excerpt.match(/\d+(?:\.\d+)?/g) ?? [];
	return nums.some((m) => Math.abs(Number(m) - n) < 0.05);
}
