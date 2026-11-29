import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord } from "../../shared/schema";

const QUERIES = ["embodied AI", "vision language action", "robot learning", "humanoid robot"];
const SIGNAL = /robot|robotics|embodied|vla|vision.language.action|lerobot|gr00t|manipulation|humanoid/i;
const HF_PAPERS = "https://huggingface.co/api/daily_papers?limit=12";
const HF_MODELS = "https://huggingface.co/api/models?search=robotics&sort=downloads&direction=-1&limit=12";

/** Best-effort high-signal community pulse. Each upstream failure is isolated. */
export const communityHotAdapter: SourceAdapter = {
	key: "community-hot",
	cadence: "hourly",
	async fetchRaw(): Promise<RawDoc[]> {
		const docs: RawDoc[] = [];
		for (const url of [HF_PAPERS, HF_MODELS]) {
			try {
				const res = await fetch(url, { headers: { "User-Agent": "headfirst.tech/1.0" }, signal: AbortSignal.timeout(7_000) });
				if (res.ok) docs.push({ url, body: await res.text(), fetchedAt: new Date().toISOString() });
			} catch (error) { console.warn("Hugging Face hot source unavailable", url, error); }
		}
		for (const query of QUERIES) {
			try {
				const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=5`;
				const res = await fetch(url, { headers: { "User-Agent": "headfirst.tech/1.0" }, signal: AbortSignal.timeout(5_000) });
				if (res.ok) docs.push({ url, body: await res.text(), fetchedAt: new Date().toISOString() });
			} catch (error) { console.warn("community source unavailable", query, error); }
		}
		return docs;
	},
	normalize(raw): IngestRecord[] {
		if (raw.url === HF_PAPERS) {
			const papers = JSON.parse(raw.body) as Array<{ paper?: { title?: string; id?: string }; title?: string; id?: string }>;
			return papers.flatMap((item) => { const title = item.paper?.title ?? item.title; const id = item.paper?.id ?? item.id; return title && id ? [{ type: "event" as const, data: { kind: "news" as const, title: `HF Daily Paper — ${title}`, body: null, sourceKey: "community-hot", url: `https://huggingface.co/papers/${id}`, occurredAt: raw.fetchedAt } }] : []; });
		}
		if (raw.url === HF_MODELS) {
			const models = JSON.parse(raw.body) as Array<{ id?: string; downloads?: number }>;
			return models.flatMap((model) => model.id ? [{ type: "event" as const, data: { kind: "release" as const, title: `Hugging Face robotics model — ${model.id}`, body: model.downloads ? `${model.downloads.toLocaleString()} downloads` : null, sourceKey: "community-hot", url: `https://huggingface.co/${model.id}`, occurredAt: raw.fetchedAt } }] : []);
		}
		const payload = JSON.parse(raw.body) as { hits?: Array<{ title?: string; url?: string; story_url?: string; created_at?: string; points?: number }> };
		return (payload.hits ?? []).filter((hit) => hit.title && SIGNAL.test(hit.title)).map((hit) => ({
			type: "event" as const,
			data: { kind: "news" as const, title: hit.title!, body: hit.points ? `${hit.points} points on Hacker News` : null,
				sourceKey: "community-hot", url: hit.url ?? hit.story_url ?? null,
				occurredAt: hit.created_at && !Number.isNaN(Date.parse(hit.created_at)) ? new Date(hit.created_at).toISOString() : raw.fetchedAt },
		}));
	},
};
