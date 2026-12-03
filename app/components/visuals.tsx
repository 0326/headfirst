import { useState, type ReactNode } from "react";
import {
	Bot,
	Brain,
	Cpu,
	Disc,
	Dog,
	Factory,
	FileText,
	Footprints,
	GitBranch,
	Hand,
	Home,
	Radio,
	Sparkles,
} from "lucide-react";
import type { NewsCategory } from "../../shared/schema";
import type { Lang } from "../lib/i18n";
import { cn } from "../lib/utils";

export type EditorialVisualKey = "humanoid" | "consumer" | "vla";

export interface EditorialVisualMeta {
	key: EditorialVisualKey;
	src: string;
	labelZh: string;
	labelEn: string;
	altZh: string;
	altEn: string;
}

/**
 * Curated static editorial artwork for fixed site categories & topic hubs
 * (and as a graceful fallback if a live news source image fails to load).
 */
export const EDITORIAL_VISUALS: Record<EditorialVisualKey, EditorialVisualMeta> = {
	humanoid: {
		key: "humanoid",
		src: "/images/editorial/humanoid.webp",
		labelZh: "人形与灵巧硬件",
		labelEn: "Humanoid & Hardware",
		altZh: "人形机器人本体与多指灵巧手精密抓取演示",
		altEn: "Humanoid robot upper body and articulated dexterous hand manipulation",
	},
	consumer: {
		key: "consumer",
		src: "/images/editorial/consumer.webp",
		labelZh: "消费与家用具身",
		labelEn: "Consumer Robotics",
		altZh: "现代居家空间中的消费级四足机器狗与家用具身助手",
		altEn: "Consumer quadruped companion and home assistant robot in a modern living room",
	},
	vla: {
		key: "vla",
		src: "/images/editorial/vla-policy.webp",
		labelZh: "VLA 与物理智能",
		labelEn: "VLA & Physical AI",
		altZh: "双臂协作机器人折叠织物与三维 VLA 动作轨迹规划",
		altEn: "Bimanual robot folding cloth with 3D Vision-Language-Action motion trajectories",
	},
};

/**
 * Only the top 3 flagship topic pillars carry full editorial photography on `/topics`
 * so the directory has clear focal hierarchy without repeating images across 12 cards.
 */
export const FLAGSHIP_TOPIC_VISUALS: Partial<Record<string, EditorialVisualKey>> = {
	"humanoid-robots": "humanoid",
	"consumer-robots": "consumer",
	"vla-models": "vla",
};

const CONSUMER_RE =
	/消费|家用|扫地|拖地|清洁|外骨骼|助行|机器狗|陪伴|石头科技|追觅|科沃斯|roborock|dreame|ecovacs|vacuum|exoskeleton|companion|home robot|go2/i;

const HUMANOID_RE =
	/人形|灵巧手|触觉|关节|执行器|丝杠|擎天柱|宇树|智元|优必选|松延|humanoid|optimus|figure|unitree|agibot|digit|atlas|1x|neo|dexterous|tactile|actuator|g1|h1/i;

const VLA_RE =
	/vla|π0|pi0|openpi|openvla|gr00t|cosmos|世界模型|world model|isaac|mujoco|genesis|lerobot|仿真|数据集|benchmark|roboarena|robochallenge|octo|gemini robotics|helix|spirit/i;

/**
 * Deterministically selects the best-fitting static theme visual for fixed topic pages
 * or fallback when a live article has no source image.
 */
export function resolveEditorialVisual(opts: {
	category?: NewsCategory;
	text?: string;
	topicSlug?: string;
}): EditorialVisualMeta {
	if (opts.topicSlug) {
		if (
			opts.topicSlug === "consumer-robots" ||
			opts.topicSlug === "exoskeleton" ||
			opts.topicSlug === "robot-dogs" ||
			opts.topicSlug === "home-arm-vacuums"
		) {
			return EDITORIAL_VISUALS.consumer;
		}
		if (opts.topicSlug === "vla-models" || opts.topicSlug === "physical-intelligence") {
			return EDITORIAL_VISUALS.vla;
		}
		return EDITORIAL_VISUALS.humanoid;
	}

	const hay = opts.text ?? "";
	if (opts.category === "consumer" || CONSUMER_RE.test(hay)) {
		return EDITORIAL_VISUALS.consumer;
	}
	if (VLA_RE.test(hay) && opts.category !== "hardware") {
		return EDITORIAL_VISUALS.vla;
	}
	if (opts.category === "hardware" || opts.category === "industry" || HUMANOID_RE.test(hay)) {
		return EDITORIAL_VISUALS.humanoid;
	}
	if (opts.category === "model" || opts.category === "paper" || opts.category === "opensource") {
		return EDITORIAL_VISUALS.vla;
	}
	return EDITORIAL_VISUALS.humanoid;
}

/**
 * Fixed-category editorial cover (used on `/topics` flagship pillars and `/topics/$slug`).
 */
export function EditorialCover({
	visual,
	lang,
	priority = false,
	showBadge = true,
	className,
	aspectClass = "aspect-[16/9]",
}: {
	visual: EditorialVisualMeta;
	lang: Lang;
	priority?: boolean;
	showBadge?: boolean;
	className?: string;
	aspectClass?: string;
}) {
	const label = lang === "zh" ? visual.labelZh : visual.labelEn;
	const alt = lang === "zh" ? visual.altZh : visual.altEn;
	return (
		<div
			className={cn(
				"relative overflow-hidden rounded-lg border border-border/80 bg-surface-soft",
				aspectClass,
				className,
			)}
		>
			<img
				src={visual.src}
				alt={alt}
				width={960}
				height={540}
				loading={priority ? "eager" : "lazy"}
				decoding="async"
				fetchPriority={priority ? "high" : "auto"}
				className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-black/6 dark:ring-white/10"
			/>
			{showBadge ? (
				<span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-slate-950/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
					<span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
					<span>{label}</span>
				</span>
			) : null}
		</div>
	);
}

/**
 * Live news focal cover: prefers the real-time image scraped from the article's
 * RSS/Atom feed or og:image metadata, gracefully falling back to a matching
 * domain visual if the source had no image or blocked hotlinking.
 */
export function NewsFocalCover({
	imageUrl,
	alt,
	sourceName,
	fallbackVisual,
	lang,
	priority = false,
	className,
	aspectClass = "aspect-[16/9]",
}: {
	imageUrl?: string | null;
	alt: string;
	sourceName?: string;
	fallbackVisual: EditorialVisualMeta;
	lang: Lang;
	priority?: boolean;
	className?: string;
	aspectClass?: string;
}) {
	const [sourceFailed, setSourceFailed] = useState(false);
	const useLiveImage = Boolean(imageUrl) && !sourceFailed;
	const src = useLiveImage ? imageUrl! : fallbackVisual.src;
	const badgeLabel = useLiveImage
		? sourceName || (lang === "zh" ? "原报道配图" : "Source image")
		: lang === "zh"
			? fallbackVisual.labelZh
			: fallbackVisual.labelEn;

	return (
		<div
			className={cn(
				"relative overflow-hidden rounded-lg border border-border/80 bg-surface-soft",
				aspectClass,
				className,
			)}
		>
			<img
				src={src}
				alt={useLiveImage ? alt : lang === "zh" ? fallbackVisual.altZh : fallbackVisual.altEn}
				loading={priority ? "eager" : "lazy"}
				decoding="async"
				referrerPolicy="no-referrer"
				onError={() => {
					if (useLiveImage) setSourceFailed(true);
				}}
				className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
			/>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-black/6 dark:ring-white/10"
			/>
			<span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-slate-950/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
				<span
					className={cn(
						"h-1.5 w-1.5 rounded-full",
						useLiveImage ? "bg-emerald-400" : "bg-sky-400",
					)}
				/>
				<span className="max-w-[180px] truncate">{badgeLabel}</span>
			</span>
		</div>
	);
}

/**
 * Official domain registry for well-known robotics labs, sources, models, and simulators
 * so brand favicons resolve accurately even when a record has no direct homepage URL
 * or comes through an aggregator (e.g. Google News RSS).
 */
const BRAND_DOMAINS: Array<[RegExp, string]> = [
	[/physical intelligence|\bpi0|\bπ0|openpi|^π/i, "physicalintelligence.company"],
	[/nvidia|gr00t|isaac|cosmos/i, "nvidia.com"],
	[/deepmind|mujoco|gemini/i, "deepmind.google"],
	[/hugging\s*face|\bhf\b|lerobot/i, "huggingface.co"],
	[/github|^gh-/i, "github.com"],
	[/arxiv/i, "arxiv.org"],
	[/openai/i, "openai.com"],
	[/tesla|optimus|特斯拉|擎天柱/i, "tesla.com"],
	[/unitree|宇树|go2|\bg1\b|\bh1\b/i, "unitree.com"],
	[/agibot|智元|genie/i, "agibot.com"],
	[/figure|helix/i, "figure.ai"],
	[/1x\b|neo\b/i, "1x.tech"],
	[/boston dynamics|atlas|spot/i, "bostondynamics.com"],
	[/robochallenge/i, "robochallenge.ai"],
	[/roboarena/i, "robo-arena.github.io"],
	[/spirit/i, "spirit-ai.com"],
	[/openvla|stanford/i, "stanford.edu"],
	[/octo|berkeley/i, "berkeley.edu"],
	[/sapien|ucsd|maniskill/i, "ucsd.edu"],
	[/genesis/i, "genesis-embodied-ai.github.io"],
	[/the robot report|therobotreport/i, "therobotreport.com"],
	[/ieee spectrum/i, "spectrum.ieee.org"],
	[/techcrunch/i, "techcrunch.com"],
	[/the verge/i, "theverge.com"],
	[/wired/i, "wired.com"],
	[/mit technology review/i, "technologyreview.com"],
	[/36kr|36氪/i, "36kr.com"],
	[/机器之心|jiqizhixin/i, "jiqizhixin.com"],
	[/量子位|qbitai/i, "qbitai.com"],
	[/ithome|it之家/i, "ithome.com"],
	[/ifanr|爱范儿/i, "ifanr.com"],
	[/sspai|少数派/i, "sspai.com"],
	[/石头|roborock/i, "roborock.com"],
	[/追觅|dreame/i, "dreametech.com"],
	[/科沃斯|ecovacs/i, "ecovacs.com"],
];

const AGGREGATOR_HOSTS = new Set(["news.google.com", "rsshub.app", "feedburner.com"]);

function resolveBrandDomain(name: string, sourceKey?: string, url?: string | null): string | null {
	// 1. Prefer real hostname from direct article / project URL (skipping news aggregators)
	if (url) {
		try {
			const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
			if (host && !AGGREGATOR_HOSTS.has(host)) {
				return host;
			}
		} catch {
			// ignore malformed URL
		}
	}

	// 2. Fall back to curated official domain mapping for labs, media & vendors
	const hay = `${name} ${sourceKey ?? ""}`;
	for (const [pattern, domain] of BRAND_DOMAINS) {
		if (pattern.test(hay)) return domain;
	}
	return null;
}

function makeMonogram(name: string): string {
	const trimmed = name.replace(/^(GitHub\s*·\s*|The\s+)/i, "").trim();
	const cjk = trimmed.match(/[\u4e00-\u9fff]/);
	if (cjk) return cjk[0];
	const words = trimmed.split(/[\s/·._-]+/).filter(Boolean);
	if (words.length >= 2) {
		return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
	}
	return trimmed.slice(0, 2).toUpperCase() || "•";
}

/**
 * Brand / Publisher / Lab icon: loads the official brand favicon for the resolved
 * domain (with graceful monogram fallback on error — never broken images, never emoji).
 */
export function EntityMark({
	name,
	sourceKey,
	url,
	size = "xs",
	className,
}: {
	name: string;
	sourceKey?: string;
	url?: string | null;
	size?: "xs" | "sm" | "md";
	className?: string;
}) {
	const [faviconFailed, setFaviconFailed] = useState(false);
	const domain = resolveBrandDomain(name, sourceKey, url);
	const faviconUrl =
		domain && !faviconFailed
			? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
			: null;

	const boxClass =
		size === "md"
			? "h-8 w-8 rounded-lg text-xs font-bold"
			: size === "sm"
				? "h-5 w-5 rounded-[5px] text-[10px] font-bold"
				: "h-4 w-4 rounded-[4px] text-[9px] font-semibold";

	const imgClass =
		size === "md" ? "h-5 w-5" : size === "sm" ? "h-3.5 w-3.5" : "h-3 w-3";

	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex shrink-0 select-none items-center justify-center overflow-hidden border border-border/80 bg-surface font-display tracking-tight text-muted",
				boxClass,
				className,
			)}
		>
			{faviconUrl ? (
				<img
					src={faviconUrl}
					alt=""
					width={size === "md" ? 20 : size === "sm" ? 14 : 12}
					height={size === "md" ? 20 : size === "sm" ? 14 : 12}
					loading="lazy"
					decoding="async"
					referrerPolicy="no-referrer"
					onError={() => setFaviconFailed(true)}
					className={cn("rounded-[2px] object-contain", imgClass)}
				/>
			) : (
				<span>{makeMonogram(name)}</span>
			)}
		</span>
	);
}

/** Site-owned category icons from lucide-react (zero emoji). */
export function CategoryIcon({
	category,
	className = "h-3.5 w-3.5",
}: {
	category: "all" | NewsCategory;
	className?: string;
}) {
	switch (category) {
		case "all":
			return <Sparkles className={className} aria-hidden="true" />;
		case "consumer":
			return <Home className={className} aria-hidden="true" />;
		case "firsthand":
			return <Radio className={className} aria-hidden="true" />;
		case "hardware":
			return <Cpu className={className} aria-hidden="true" />;
		case "model":
			return <Brain className={className} aria-hidden="true" />;
		case "industry":
			return <Factory className={className} aria-hidden="true" />;
		case "opensource":
			return <GitBranch className={className} aria-hidden="true" />;
		case "paper":
			return <FileText className={className} aria-hidden="true" />;
	}
}

type TopicTone = "accent" | "real" | "sim" | "good";

const TOPIC_TONE_CLASSES: Record<TopicTone, string> = {
	accent: "bg-accent-bg text-accent-deep border-accent/20",
	real: "bg-real-bg text-real border-real/20",
	sim: "bg-sim-bg text-sim border-sim/20",
	good: "bg-good-bg text-good border-good/20",
};

/**
 * Topic hub icon: vendor hubs use official brand favicons (`EntityMark`);
 * category hubs use crisp lucide-react vector icons.
 */
export function TopicHubMark({
	slug,
	name,
	size = "md",
}: {
	slug: string;
	name: string;
	size?: "xs" | "sm" | "md";
}) {
	if (
		slug === "unitree" ||
		slug === "agibot" ||
		slug === "tesla-optimus" ||
		slug === "figure-ai" ||
		slug === "physical-intelligence"
	) {
		return <EntityMark name={name} sourceKey={slug} size={size} />;
	}

	const boxClass =
		size === "md"
			? "h-8 w-8 rounded-lg"
			: size === "sm"
				? "h-5 w-5 rounded-[5px]"
				: "h-4 w-4 rounded-[4px]";
	const iconClass =
		size === "md" ? "h-4 w-4" : size === "sm" ? "h-3 w-3" : "h-2.5 w-2.5";

	let icon: ReactNode;
	let tone: TopicTone = "accent";
	switch (slug) {
		case "humanoid-robots":
			icon = <Bot className={iconClass} />;
			tone = "accent";
			break;
		case "consumer-robots":
			icon = <Home className={iconClass} />;
			tone = "good";
			break;
		case "vla-models":
			icon = <Brain className={iconClass} />;
			tone = "sim";
			break;
		case "dexterous-hands":
			icon = <Hand className={iconClass} />;
			tone = "real";
			break;
		case "exoskeleton":
			icon = <Footprints className={iconClass} />;
			tone = "good";
			break;
		case "robot-dogs":
			icon = <Dog className={iconClass} />;
			tone = "real";
			break;
		case "home-arm-vacuums":
			icon = <Disc className={iconClass} />;
			tone = "good";
			break;
		default:
			icon = <Bot className={iconClass} />;
	}

	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex shrink-0 items-center justify-center border",
				boxClass,
				TOPIC_TONE_CLASSES[tone],
			)}
		>
			{icon}
		</span>
	);
}

/** Precision horizontal micro-bar for benchmark success rates (0-100%). */
export function ScoreBar({
	value,
	tone = "accent",
	className,
}: {
	value: number | null | undefined;
	tone?: "accent" | "real" | "sim";
	className?: string;
}) {
	if (value == null || !Number.isFinite(value)) return null;
	const pct = Math.max(2, Math.min(100, value));
	const fillClass =
		tone === "real" ? "bg-real" : tone === "sim" ? "bg-sim" : "bg-accent";
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-block h-1.5 w-12 overflow-hidden rounded-full bg-surface-soft align-middle",
				className,
			)}
		>
			<span
				className={cn("block h-full rounded-full", fillClass)}
				style={{ width: `${pct}%` }}
			/>
		</span>
	);
}
