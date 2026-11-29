import { sourceSlug } from "./scores";

export interface CanonicalModelSpec {
	slug: string;
	name: string;
	org: string | null;
	family: string | null;
	paperArxivId: string | null;
	aliases?: readonly string[];
}

export const CANONICAL_MODELS: readonly CanonicalModelSpec[] = [
	{ slug: "pi0", name: "π0", org: "Physical Intelligence", family: "pi", paperArxivId: "2410.24164", aliases: ["pi-0", "pi_0", "pi-zero", "pi0_droid", "pi0_generalist"] },
	{ slug: "pi05", name: "π0.5", org: "Physical Intelligence", family: "pi", paperArxivId: "2504.16054", aliases: ["pi-05", "pi0.5", "pi0_5", "pi0-5", "pi05_droid", "pi05_TTA", "pi05_generalist", "DOS_W1_PI05", "ALOHA_PI05"] },
	{ slug: "pi0-fast", name: "π0-FAST", org: "Physical Intelligence", family: "pi", paperArxivId: "2501.09747", aliases: ["pi0_fast", "pi-0-fast", "pi0_fast_droid"] },
	{ slug: "openvla", name: "OpenVLA", org: "Stanford", family: "OpenVLA", paperArxivId: "2406.09246" },
	{ slug: "openvla-oft", name: "OpenVLA-OFT", org: "Stanford", family: "OpenVLA", paperArxivId: "2502.19645", aliases: ["openvla_oft"] },
	{ slug: "octo", name: "Octo", org: "UC Berkeley", family: "Octo", paperArxivId: "2405.12213" },
	{ slug: "spirit-v15", name: "Spirit v1.5", org: "Spirit AI", family: "Spirit", paperArxivId: null, aliases: ["spirit-1.5", "spirit-15"] },
	{ slug: "spirit-v16", name: "Spirit v1.6", org: "Spirit AI", family: "Spirit", paperArxivId: null, aliases: ["spirit-1.6", "spirit-16"] },
	{ slug: "gr00t-n1", name: "GR00T N1", org: "NVIDIA", family: "GR00T", paperArxivId: "2503.14734", aliases: ["groot-n1"] },
	{ slug: "gr00t-n15", name: "GR00T N1.5", org: "NVIDIA", family: "GR00T", paperArxivId: null, aliases: ["groot-n15", "groot-n1.5"] },
	{ slug: "gr00t-n16", name: "GR00T N1.6", org: "NVIDIA", family: "GR00T", paperArxivId: null, aliases: ["groot-n16", "groot-n1.6"] },
	{ slug: "rdt-1b", name: "RDT-1B", org: "Tsinghua", family: "RDT", paperArxivId: "2410.07864" },
	{ slug: "cogact", name: "CogACT", org: "Microsoft Research", family: "CogACT", paperArxivId: "2411.19650" },
	{ slug: "spatialvla", name: "SpatialVLA", org: null, family: "SpatialVLA", paperArxivId: "2501.15830" },
	{ slug: "dexvla", name: "DexVLA", org: null, family: "DexVLA", paperArxivId: "2502.05855" },
	{ slug: "wall-oss", name: "Wall-OSS", org: null, family: null, paperArxivId: null },
	{ slug: "dreamzero", name: "DreamZero", org: null, family: null, paperArxivId: null },
	{ slug: "cosmos3-nano-policy", name: "Cosmos3-Nano-Policy", org: "NVIDIA", family: "Cosmos", paperArxivId: null },
	{ slug: "molmoact", name: "MolmoAct", org: "AllenAI", family: "MolmoAct", paperArxivId: null },
	{ slug: "univla", name: "UniVLA", org: null, family: "UniVLA", paperArxivId: null },
	{ slug: "smolvla", name: "SmolVLA", org: "Hugging Face", family: "SmolVLA", paperArxivId: "2506.01844" },
];

export function normalizeAlias(raw: string): string {
	return raw
		.trim()
		.toLowerCase()
		.replace(/π/g, "pi")
		.replace(/^(?:rc_baseline|baseline)\//i, "")
		.replace(/^(?:robochallenge|roboarena|allenai)[-_]/i, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.replace(/(?<=\d)-(?=\d)/g, "");
}

const ALIAS_MAP = new Map<string, CanonicalModelSpec>();
for (const spec of CANONICAL_MODELS) {
	ALIAS_MAP.set(normalizeAlias(spec.slug), spec);
	ALIAS_MAP.set(normalizeAlias(spec.name), spec);
	for (const alias of spec.aliases ?? []) {
		ALIAS_MAP.set(normalizeAlias(alias), spec);
	}
}

export interface ResolveModelInput {
	source: "allenai" | "robochallenge" | "roboarena" | "arxiv";
	rawId: string;
	displayName: string;
	org?: string | null;
	family?: string | null;
	paperArxivId?: string | null;
}

export interface ResolvedModel {
	slug: string;
	name: string;
	org: string | null;
	family: string | null;
	paperArxivId: string | null;
	canonical: boolean;
}

/**
 * Resolve source-specific model identifiers into canonical cross-benchmark
 * slugs when known, preserving source-prefixed fallback slugs otherwise.
 */
export function resolveCanonicalModel(input: ResolveModelInput): ResolvedModel {
	const candidates = [input.displayName, input.rawId];
	if (input.rawId.includes("/")) {
		candidates.push(input.rawId.split("/").slice(1).join("/"));
	}
	for (const candidate of candidates) {
		const match = ALIAS_MAP.get(normalizeAlias(candidate));
		if (match) {
			return {
				slug: match.slug,
				name: match.name,
				org: match.org ?? input.org ?? null,
				family: match.family ?? input.family ?? null,
				paperArxivId: match.paperArxivId ?? input.paperArxivId ?? null,
				canonical: true,
			};
		}
	}

	let fallbackSlug: string;
	switch (input.source) {
		case "allenai":
			fallbackSlug = `allenai-${input.rawId.toLowerCase()}`;
			break;
		case "robochallenge":
			fallbackSlug = `robochallenge-${sourceSlug(input.org || "unknown")}-${sourceSlug(input.displayName)}`;
			break;
		case "roboarena":
			fallbackSlug = `roboarena-${sourceSlug(input.rawId)}`;
			break;
		case "arxiv":
			fallbackSlug = sourceSlug(input.rawId || input.displayName);
			break;
	}

	return {
		slug: fallbackSlug,
		name: input.displayName,
		org: input.org ?? null,
		family: input.family ?? null,
		paperArxivId: input.paperArxivId ?? null,
		canonical: false,
	};
}
