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

/** A normalized record emitted by a source adapter, enqueued for enrichment. */
export const IngestRecord = z.discriminatedUnion("type", [
	z.object({ type: z.literal("dataset"), data: Dataset }),
	z.object({ type: z.literal("paper"), data: Paper }),
	z.object({ type: z.literal("model"), data: Model }),
	z.object({ type: z.literal("leaderboard"), data: LeaderboardEntry }),
	z.object({ type: z.literal("event"), data: EventItem }),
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
