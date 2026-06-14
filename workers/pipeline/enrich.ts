import type { IngestRecord } from "../../shared/schema";
import { classifyPaper, numberAppearsInExcerpt } from "../llm/prompts";

/**
 * LLM enrichment + provenance guardrails, applied per record before it is
 * persisted.
 *
 * - paper: classify (two-sentence summary, embodiment, tasks, benchmarks) via
 *   the LLM. On failure the paper is stored unclassified and retried next run —
 *   we never fabricate fields.
 * - leaderboard: deterministic guardrail — if the reported number does not
 *   appear in the verbatim excerpt, flag the row `verified: false` (rendered as
 *   "unverified") rather than dropping or trusting it.
 */
export async function enrichRecord(
	record: IngestRecord,
	env: Env,
): Promise<IngestRecord> {
	if (record.type === "paper" && !record.data.classifiedAt) {
		try {
			const cls = await classifyPaper(env, {
				title: record.data.title,
				abstract: record.data.abstract,
			});
			if (cls) {
				return {
					type: "paper",
					data: {
						...record.data,
						summaryTwoSentence: cls.summaryTwoSentence,
						embodiment: cls.embodiment,
						tasks: cls.tasks,
						benchmarks: cls.benchmarks,
						classifiedAt: new Date().toISOString(),
					},
				};
			}
		} catch (err) {
			console.warn("paper classification failed; storing unclassified", err);
		}
		return record;
	}

	if (record.type === "leaderboard") {
		const grounded = numberAppearsInExcerpt(record.data);
		if (!grounded) {
			return {
				type: "leaderboard",
				data: {
					...record.data,
					provenance: {
						...record.data.provenance,
						verified: false,
						confidence: Math.min(record.data.provenance.confidence, 0.3),
					},
					comparabilityFlag:
						record.data.comparabilityFlag ??
						"Reported number not found in source excerpt — unverified.",
				},
			};
		}
	}

	return record;
}
