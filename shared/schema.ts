import { z } from "zod";

/**
 * Single source of truth for every data contract in headfirst.tech.
 * Imported by BOTH the worker (ingestion / LLM extraction guardrails) and the
 * React Router app (loader return types). Keep this file free of runtime deps
 * other than zod so it stays isomorphic.
 */

export const SourceKind = z.enum([
	"hf",
	"arxiv",
	"github",
	"leaderboard",
	"rss",
]);
export type SourceKind = z.infer<typeof SourceKind>;

export const BenchmarkKind = z.enum(["real", "sim"]);
export type BenchmarkKind = z.infer<typeof BenchmarkKind>;

/**
 * Provenance is the anti-slop guardrail: every LLM-extracted fact must carry a
 * source URL and a verbatim excerpt, or it is dropped. Low-confidence rows are
 * flagged `verified: false` and rendered as "unverified" rather than as fact.
 */
export const Provenance = z.object({
	sourceKey: z.string(),
	url: z.string().url(),
	snapshotKey: z.string().optional(), // R2 key of the raw fetched document
	fetchedAt: z.string(), // ISO 8601
	verbatimExcerpt: z.string().min(1),
	confidence: z.number().min(0).max(1),
	verified: z.boolean(),
});
export type Provenance = z.infer<typeof Provenance>;

export const Dataset = z.object({
	hubId: z.string(),
	name: z.string(),
	robotType: z.string().nullable(),
	fps: z.number().nullable(),
	cameras: z.number().nullable(),
	episodes: z.number().nullable(),
	downloads: z.number().nullable(),
	license: z.string().nullable(),
	sourceKey: z.string(),
	updatedAt: z.string(),
	previewKey: z.string().nullable(),
	metadata: z.object({
		url: z.string().url(),
		totalFrames: z.number().int().nonnegative().nullable(),
		codebaseVersion: z.string().nullable(),
		actionDim: z.number().int().positive().nullable(),
		cameraResolutions: z.array(z.object({
			key: z.string(),
			width: z.number().int().positive(),
			height: z.number().int().positive(),
		})),
	}).optional(),
});
export type Dataset = z.infer<typeof Dataset>;

export const Model = z.object({
	slug: z.string(),
	name: z.string(),
	family: z.string().nullable(),
	org: z.string().nullable(),
	paperArxivId: z.string().nullable(),
	specs: z.record(z.string(), z.unknown()).default({}),
	updatedAt: z.string(),
});
export type Model = z.infer<typeof Model>;

export const Paper = z.object({
	arxivId: z.string(),
	title: z.string(),
	abstract: z.string(),
	summaryTwoSentence: z.string().nullable(),
	embodiment: z.string().nullable(),
	tasks: z.array(z.string()).default([]),
	benchmarks: z.array(z.string()).default([]),
	publishedAt: z.string(),
	classifiedAt: z.string().nullable(),
});
export type Paper = z.infer<typeof Paper>;

export const Benchmark = z.object({
	key: z.string(),
	name: z.string(),
	kind: BenchmarkKind,
	comparabilityNotes: z.string().nullable(),
});
export type Benchmark = z.infer<typeof Benchmark>;

export const LeaderboardEntry = z.object({
	benchmarkKey: z.string(),
	modelSlug: z.string(),
	metric: z.string(),
	score: z.number().nullable(),
	successRate: z.number().nullable(),
	rank: z.number().nullable(),
	evaluatedAt: z.string(),
	provenance: Provenance,
	comparabilityFlag: z.string().nullable(), // honesty layer: "not directly comparable"
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntry>;

export const EventItem = z.object({
	kind: z.enum(["funding", "release", "star", "news"]),
	title: z.string(),
	body: z.string().nullable(),
	sourceKey: z.string(),
	occurredAt: z.string(),
	url: z.string().url().nullable(),
});
export type EventItem = z.infer<typeof EventItem>;

export const IssueReport = z.object({
	id: z.number().int(),
	entityType: z.string(),
	entityRef: z.string(),
	message: z.string(),
	reporter: z.string().nullable(),
	createdAt: z.string(),
	resolved: z.boolean(),
});
export type IssueReport = z.infer<typeof IssueReport>;

export const SourceTier = z.enum(["T1", "T1_5", "T2"]);
export type SourceTier = z.infer<typeof SourceTier>;

export const NewsCategory = z.enum([
	"firsthand",
	"consumer",
	"model",
	"hardware",
	"industry",
	"paper",
	"opensource",
]);
export type NewsCategory = z.infer<typeof NewsCategory>;

export const TIER_THRESHOLDS: Record<SourceTier, number> = {
	T1: 60,
	T1_5: 65,
	T2: 74,
};

export function computeFeatured(
	tier: SourceTier,
	score: number | null,
	thresholdDelta = 0,
): boolean {
	if (score == null) return false;
	const clampedDelta =
		tier === "T1"
			? Math.min(0, Math.max(-4, Math.trunc(thresholdDelta)))
			: Math.min(8, Math.max(-4, Math.trunc(thresholdDelta)));
	return score >= TIER_THRESHOLDS[tier] + clampedDelta;
}

export function computeStoryHeat(opts: {
	distinctSources: number;
	t1Count: number;
	maxScore: number;
	latestPublishedAt: string;
	uniqueClicks48h?: number;
	nowMs?: number;
}): number {
	const publishedMs = Date.parse(opts.latestPublishedAt);
	const nowMs = opts.nowMs ?? Date.now();
	const hoursAgo = Number.isFinite(publishedMs)
		? Math.max(0, (nowMs - publishedMs) / 3_600_000)
		: 48;
	const clickBoost = Math.min(
		260,
		Math.round(55 * Math.log1p(Math.max(0, opts.uniqueClicks48h ?? 0))),
	);
	const raw =
		Math.max(1, opts.distinctSources) * 240 +
		opts.t1Count * 280 +
		Math.max(0, opts.maxScore) * 12 +
		clickBoost;
	const decay = Math.exp(-hoursAgo / 36);
	return Math.round(raw * decay);
}

export const NewsItem = z.object({
	id: z.number().int().optional(),
	urlHash: z.string().min(1),
	url: z.string().url(),
	sourceKey: z.string().min(1),
	sourceName: z.string().min(1),
	sourceTier: SourceTier.default("T2"),
	category: NewsCategory.default("industry"),
	rawTitle: z.string().min(1),
	rawBody: z.string().nullable().default(null),
	imageUrl: z.string().url().nullable().default(null),
	titleZh: z.string().nullable().default(null),
	summaryZh: z.string().nullable().default(null),
	reasonZh: z.string().nullable().default(null),
	titleEn: z.string().nullable().default(null),
	summaryEn: z.string().nullable().default(null),
	tags: z.array(z.string()).default([]),
	entities: z.array(z.string()).default([]),
	aiScore: z.number().int().min(0).max(100).nullable().default(null),
	isFeatured: z.boolean().default(false),
	storyKey: z.string().nullable().default(null),
	heatScore: z.number().default(0),
	publishedAt: z.string(),
	fetchedAt: z.string(),
	enrichedAt: z.string().nullable().default(null),
	manualOverride: z.boolean().default(false),
});
export type NewsItem = z.infer<typeof NewsItem>;

export interface NewsItemWithRelated extends NewsItem {
	relatedCount: number;
	relatedItems: Array<{
		id?: number;
		url: string;
		sourceName: string;
		sourceTier: SourceTier;
		titleZh: string | null;
		rawTitle: string;
		publishedAt: string;
	}>;
}

export interface HotStory {
	storyKey: string;
	heatScore: number;
	sourceCount: number;
	t1Count: number;
	maxScore: number;
	latestPublishedAt: string;
	lead: NewsItem;
	coverage: Array<{
		id?: number;
		url: string;
		sourceName: string;
		sourceTier: SourceTier;
		titleZh: string | null;
		rawTitle: string;
		aiScore: number | null;
		publishedAt: string;
	}>;
}

/** Structured output contract for AI scoring, Chinese rewrite & clustering of a news item. */
export const NewsAnalysis = z.object({
	relevant: z.boolean(),
	score: z.number().int().min(0).max(100),
	category: NewsCategory,
	titleZh: z.string().min(1),
	summaryZh: z.string().min(1),
	reasonZh: z.string().min(1),
	titleEn: z.string().nullable().optional(),
	summaryEn: z.string().nullable().optional(),
	tags: z.array(z.string()).max(6).default([]),
	entities: z.array(z.string()).max(6).default([]),
	matchedStoryKey: z.string().nullable().optional(),
});
export type NewsAnalysis = z.infer<typeof NewsAnalysis>;

export const ExternalNewsPushItem = z.object({
	url: z.string().url(),
	title: z.string().trim().min(1).max(400),
	body: z.string().trim().max(8000).nullish(),
	imageUrl: z.string().url().nullish(),
	sourceKey: z.string().trim().min(1).max(80).default("external-push"),
	sourceName: z.string().trim().min(1).max(120),
	sourceTier: SourceTier.default("T2"),
	category: NewsCategory.optional(),
	publishedAt: z.string().optional(),
	titleZh: z.string().trim().max(300).optional(),
	summaryZh: z.string().trim().max(1200).optional(),
	reasonZh: z.string().trim().max(400).optional(),
	tags: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
	entities: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
	aiScore: z.number().int().min(0).max(100).optional(),
	isFeatured: z.boolean().optional(),
});
export type ExternalNewsPushItem = z.infer<typeof ExternalNewsPushItem>;

/** A normalized record emitted by a source adapter, enqueued for enrichment. */
export const IngestRecord = z.discriminatedUnion("type", [
	z.object({ type: z.literal("dataset"), data: Dataset }),
	z.object({ type: z.literal("paper"), data: Paper }),
	z.object({ type: z.literal("model"), data: Model }),
	z.object({ type: z.literal("leaderboard"), data: LeaderboardEntry }),
	z.object({ type: z.literal("event"), data: EventItem }),
	z.object({ type: z.literal("news"), data: NewsItem }),
]);
export type IngestRecord = z.infer<typeof IngestRecord>;

/** Structured output contract the LLM must satisfy when classifying a paper. */
export const PaperClassification = z.object({
	summaryTwoSentence: z.string(),
	embodiment: z.string().nullable(),
	tasks: z.array(z.string()),
	benchmarks: z.array(z.string()),
});
export type PaperClassification = z.infer<typeof PaperClassification>;

/** Structured output contract for extracting a result tuple from a paper/table. */
export const ResultExtraction = z.object({
	rows: z.array(
		z.object({
			modelSlug: z.string(),
			benchmarkKey: z.string(),
			metric: z.string(),
			score: z.number().nullable(),
			successRate: z.number().nullable(),
			verbatimExcerpt: z.string(),
			confidence: z.number().min(0).max(1),
		}),
	),
});
export type ResultExtraction = z.infer<typeof ResultExtraction>;
