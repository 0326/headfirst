import { z } from "zod";
import type { SourceAdapter, RawDoc } from "./index";
import type { Dataset, IngestRecord } from "../../shared/schema";

const HF_API =
	"https://huggingface.co/api/datasets?filter=robotics&sort=downloads&direction=-1&limit=100&full=true";
const headers = { "User-Agent": "headfirst.tech/1.0 (+https://headfirst.tech)" };
const hubDataset = z.object({
	id: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
	downloads: z.number().nullish(),
	lastModified: z.string().nullish(),
	tags: z.array(z.string()).optional(),
	cardData: z.record(z.unknown()).nullish(),
});
const hubList = z.array(hubDataset);
const infoSchema = z.object({
	robot_type: z.string().nullish(),
	fps: z.number().positive().optional(),
	total_episodes: z.number().int().nonnegative().optional(),
	total_frames: z.number().int().nonnegative().optional(),
	codebase_version: z.string().nullish(),
	features: z.record(z.object({
		dtype: z.string().optional(),
		shape: z.array(z.number().int().positive()).optional(),
		names: z.unknown().optional(),
	})).optional(),
});

export const hfDatasetsAdapter: SourceAdapter = {
	key: "hf-datasets",
	cadence: "daily",

	async fetchRaw(): Promise<RawDoc[]> {
		const res = await fetch(HF_API, { headers, signal: AbortSignal.timeout(12_000) });
		if (!res.ok) throw new Error(`HF API ${res.status}`);
		const body = await res.text();
		const fetchedAt = new Date().toISOString();
		const docs: RawDoc[] = [{ url: HF_API, body, fetchedAt }];
		const candidates = hubList.parse(JSON.parse(body))
			.filter((dataset) => dataset.tags?.includes("lerobot") || dataset.id.startsWith("lerobot/"))
			.slice(0, 16);
		for (let offset = 0; offset < candidates.length; offset += 4) {
			const batch = candidates.slice(offset, offset + 4);
			const results = await Promise.allSettled(batch.map(async (dataset) => {
				const id = dataset.id.split("/").map(encodeURIComponent).join("/");
				const url = `https://huggingface.co/datasets/${id}/resolve/main/meta/info.json`;
				const response = await fetch(url, { headers, signal: AbortSignal.timeout(6_000) });
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const metadata = await response.text();
				infoSchema.parse(JSON.parse(metadata));
				return { url, body: metadata, fetchedAt: new Date().toISOString(), context: dataset };
			}));
			for (const [index, result] of results.entries()) {
				if (result.status === "fulfilled") docs.push(result.value);
				else console.warn("LeRobot metadata unavailable", batch[index].id, result.reason);
			}
		}
		return docs;
	},

	normalize(raw): IngestRecord[] {
		if (raw.context === undefined) {
			return hubList.parse(JSON.parse(raw.body)).map((item) => ({
				type: "dataset", data: datasetFromHub(item, raw.fetchedAt),
			}));
		}
		const item = hubDataset.parse(raw.context);
		const data = datasetFromHub(item, raw.fetchedAt);
		const info = infoSchema.parse(JSON.parse(raw.body));
		const features = Object.entries(info.features ?? {});
		const cameras = features.filter(([key, feature]) =>
			key.startsWith("observation.images.") || feature.dtype === "video" || feature.dtype === "image",
		);
		const cameraResolutions = cameras.flatMap(([key, feature]) => {
			const names = Array.isArray(feature.names) ? feature.names : [];
			const width = feature.shape?.[names.indexOf("width")];
			const height = feature.shape?.[names.indexOf("height")];
			return width && height ? [{ key, width, height }] : [];
		});
		const action = info.features?.action?.shape;
		return [{ type: "dataset", data: {
			...data,
			robotType: knownRobot(info.robot_type) ?? data.robotType,
			fps: info.fps ?? data.fps,
			cameras: info.features ? cameras.length : data.cameras,
			episodes: info.total_episodes ?? data.episodes,
			metadata: {
				url: raw.url, totalFrames: info.total_frames ?? null,
				codebaseVersion: info.codebase_version ?? null,
				actionDim: action?.length === 1 ? action[0] : null,
				cameraResolutions,
			},
		} }];
	},
};

function datasetFromHub(item: z.infer<typeof hubDataset>, fetchedAt: string): Dataset {
	const card = item.cardData ?? {};
	const typeTag = item.tags?.find((tag) => tag.startsWith("robot:") || tag.startsWith("robot_type:"));
	const cameras = card.cameras ?? card.camera_keys;
	const licenseTag = item.tags?.find((tag) => tag.startsWith("license:"));
	return {
		hubId: item.id,
		name: item.id.split("/")[1],
		robotType: knownRobot(card.robot_type) ?? knownRobot(typeTag?.split(":")[1]),
		fps: numberOrNull(card.fps),
		cameras: Array.isArray(cameras) ? cameras.length : numberOrNull(cameras),
		episodes: numberOrNull(card.total_episodes ?? card.episodes),
		downloads: item.downloads ?? null,
		license: typeof card.license === "string" ? card.license : licenseTag?.slice(8) ?? null,
		sourceKey: "hf-datasets",
		updatedAt: item.lastModified ?? fetchedAt,
		previewKey: null,
	};
}

function knownRobot(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const robot = value.trim();
	return !robot || ["unknown", "none", "null"].includes(robot.toLowerCase()) ? null : robot;
}

function numberOrNull(value: unknown): number | null {
	const number = typeof value === "string" && value.trim() ? Number(value) : value;
	return typeof number === "number" && Number.isFinite(number) && number >= 0 ? number : null;
}
