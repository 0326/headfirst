import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord } from "../../shared/schema";

const QUERIES = ["embodied AI", "vision language action", "robot learning", "humanoid robot"];
const SIGNAL = /robot|robotics|embodied|vla|vision.language.action|lerobot|gr00t|manipulation|humanoid/i;

/** Best-effort high-signal community pulse. Each upstream failure is isolated. */
export const communityHotAdapter: SourceAdapter = {
	key: "community-hot",
	cadence: "hourly",
	async fetchRaw(): Promise<RawDoc[]> {
		const docs: RawDoc[] = [];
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
		const payload = JSON.parse(raw.body) as { hits?: Array<{ title?: string; url?: string; story_url?: string; created_at?: string; points?: number }> };
		return (payload.hits ?? []).filter((hit) => hit.title && SIGNAL.test(hit.title)).map((hit) => ({
			type: "event" as const,
			data: { kind: "news" as const, title: hit.title!, body: hit.points ? `${hit.points} points on Hacker News` : null,
				sourceKey: "community-hot", url: hit.url ?? hit.story_url ?? null,
				occurredAt: hit.created_at && !Number.isNaN(Date.parse(hit.created_at)) ? new Date(hit.created_at).toISOString() : raw.fetchedAt },
		}));
	},
};
