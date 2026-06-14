import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord } from "../../shared/schema";

/**
 * GitHub adapter — tracks star/release momentum for key embodied-AI repos.
 * Emits `star` events that feed the live dashboard. Cheap → hourly cadence.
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

	async fetchRaw(): Promise<RawDoc[]> {
		const docs: RawDoc[] = [];
		for (const repo of REPOS) {
			const url = `https://api.github.com/repos/${repo}`;
			const res = await fetch(url, {
				headers: {
					"User-Agent": "headfirst.tech/1.0",
					Accept: "application/vnd.github+json",
				},
			});
			if (!res.ok) continue; // degrade gracefully per repo
			docs.push({ url, body: await res.text(), fetchedAt: new Date().toISOString() });
		}
		return docs;
	},

	normalize(raw: RawDoc): IngestRecord[] {
		const r = JSON.parse(raw.body) as {
			full_name: string;
			stargazers_count: number;
			pushed_at: string;
			html_url: string;
		};
		return [
			{
				type: "event" as const,
				data: {
					kind: "star" as const,
					title: `${r.full_name} — ${r.stargazers_count.toLocaleString()} stars`,
					body: null,
					sourceKey: "github-repos",
					url: r.html_url,
					occurredAt: r.pushed_at ?? raw.fetchedAt,
				},
			},
		];
	},
};
