import type { SourceAdapter, RawDoc } from "./index";
import type { IngestRecord } from "../../shared/schema";

/**
 * Hugging Face Hub adapter — lists robotics (LeRobot) datasets via the public
 * REST API and normalizes metadata (robot_type, fps, downloads, license).
 * https://huggingface.co/api/datasets?filter=robotics
 */
const HF_API =
	"https://huggingface.co/api/datasets?filter=robotics&sort=downloads&direction=-1&limit=100&full=true";

export const hfDatasetsAdapter: SourceAdapter = {
	key: "hf-datasets",
	cadence: "daily",

	async fetchRaw(): Promise<RawDoc[]> {
		const res = await fetch(HF_API, {
			headers: { "User-Agent": "headfirst.tech/1.0 (+https://headfirst.tech)" },
		});
		if (!res.ok) throw new Error(`HF API ${res.status}`);
		const body = await res.text();
		return [{ url: HF_API, body, fetchedAt: new Date().toISOString() }];
	},

	normalize(raw: RawDoc): IngestRecord[] {
		const items = JSON.parse(raw.body) as HfDataset[];
		return items.map((it) => {
			const card = it.cardData ?? {};
			return {
				type: "dataset" as const,
				data: {
					hubId: it.id,
					name: it.id.split("/").pop() ?? it.id,
					robotType: pickRobotType(it, card),
					fps: numberOrNull(card.fps),
					cameras: countCameras(card),
					episodes: numberOrNull(card.total_episodes ?? card.episodes),
					downloads: it.downloads ?? null,
					license: typeof card.license === "string" ? card.license : null,
					sourceKey: "hf-datasets",
					updatedAt: it.lastModified ?? raw.fetchedAt,
					previewKey: null,
				},
			};
		});
	},
};

interface HfDataset {
	id: string;
	downloads?: number;
	lastModified?: string;
	tags?: string[];
	cardData?: Record<string, unknown> & {
		robot_type?: string;
		fps?: unknown;
		license?: unknown;
		total_episodes?: unknown;
		episodes?: unknown;
	};
}

function pickRobotType(it: HfDataset, card: Record<string, unknown>): string | null {
	if (typeof card.robot_type === "string") return card.robot_type;
	const tag = it.tags?.find((t) => t.startsWith("robot:") || t.startsWith("robot_type:"));
	return tag ? tag.split(":")[1] : null;
}

function countCameras(card: Record<string, unknown>): number | null {
	const cams = card.cameras ?? card.camera_keys;
	if (Array.isArray(cams)) return cams.length;
	return numberOrNull(cams);
}

function numberOrNull(v: unknown): number | null {
	const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
	return Number.isFinite(n) ? n : null;
}
