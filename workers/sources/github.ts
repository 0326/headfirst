import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord } from "../../shared/schema";

/**
 * GitHub adapter — tracks star/release momentum for key embodied-AI repos.
 * Emits milestone `star` events that feed the live dashboard. Cheap → hourly cadence.
 */
const REPOS = [
	"huggingface/lerobot",
	"NVIDIA/Isaac-GR00T",
	"Genesis-Embodied-AI/Genesis",
	"openvla/openvla",
	"allenai/vla-evaluation-harness",
];

export const githubAdapter: SourceAdapter = {
	key: "github-repos",
	cadence: "hourly",

	async fetchRaw(env): Promise<RawDoc[]> {
		const docs: RawDoc[] = [];
		const failed: string[] = [];
		const token = (env as Env & { GITHUB_TOKEN?: string }).GITHUB_TOKEN?.trim();
		const headers: Record<string, string> = {
			"User-Agent": "headfirst.tech/1.0",
			Accept: "application/vnd.github+json",
		};
		if (token) {
			headers.Authorization = `Bearer ${token}`;
		}
		for (const repo of REPOS) {
			const url = `https://api.github.com/repos/${repo}`;
			const res = await fetch(url, {
				headers,
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) {
				failed.push(`${repo}: HTTP ${res.status}`);
				continue;
			}
			docs.push({ url, body: await res.text(), fetchedAt: new Date().toISOString() });
		}
		if (!docs.length && failed.length) throw new Error(`GitHub repos: ${failed.join(", ")}`);
		if (failed.length) console.warn("Partial GitHub repository fetch", failed);
		return docs;
	},

	normalize(raw: RawDoc): IngestRecord[] {
		const r = JSON.parse(raw.body) as {
			full_name: string;
			stargazers_count: number;
			pushed_at: string;
			html_url: string;
		};
		if (r.stargazers_count < 1_000) return [];
		const tier = Math.floor(r.stargazers_count / 1_000) * 1_000;
		return [
			{
				type: "event" as const,
				data: {
					kind: "star" as const,
					title: `${r.full_name} — ${tier.toLocaleString()}+ stars milestone`,
					body: null,
					sourceKey: "github-repos",
					url: r.html_url,
					occurredAt: r.pushed_at ?? raw.fetchedAt,
				},
			},
		];
	},
};
