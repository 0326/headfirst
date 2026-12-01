import type { ReactNode } from "react";
import type { EventItem } from "../../shared/schema";
import { cn, eventBadgeTone, relTime } from "../lib/utils";
import { useT } from "../lib/i18n";

/** Precision stat card used across overview & analytics views. */
export function Stat({ label, value }: { label: string; value: ReactNode }) {
	return (
		<div className="rounded-lg border border-border bg-surface px-4 py-3.5">
			<div className="tnum text-2xl font-semibold tracking-tight text-ink">{value}</div>
			<div className="mt-1 text-[11px] font-medium uppercase tracking-wider text-faint">
				{label}
			</div>
		</div>
	);
}

export function Badge({
	children,
	tone = "neutral",
}: {
	children: ReactNode;
	tone?: "neutral" | "sim" | "real" | "warn" | "good" | "accent";
}) {
	const tones: Record<string, string> = {
		neutral: "bg-surface-soft text-muted border-transparent",
		accent: "bg-accent-bg text-accent-deep border-transparent",
		sim: "bg-sim-bg text-sim border-transparent",
		real: "bg-real-bg text-real border-transparent",
		warn: "bg-warn-bg text-warn border-transparent",
		good: "bg-good-bg text-good border-transparent",
	};
	return (
		<span
			className={cn(
				"inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-tight",
				tones[tone],
			)}
		>
			{children}
		</span>
	);
}

/** Provenance footer chip — source + date as a first-class citizen. */
export function SourceTag({
	source,
	url,
	at,
	verified = true,
}: {
	source: string;
	url?: string | null;
	at?: string | null;
	verified?: boolean;
}) {
	const { t } = useT();
	const inner = (
		<span className="inline-flex items-center gap-1.5 text-xs text-faint">
			<span
				className="h-1.5 w-1.5 rounded-full"
				style={{ background: verified ? "var(--color-good)" : "var(--color-warn)" }}
			/>
			<span className="font-medium text-muted">{source}</span>
			{at ? <span className="tnum text-faint">· {relTime(at)}</span> : null}
			{!verified ? <span className="text-warn">· {t("common.unverified")}</span> : null}
		</span>
	);
	return url ? (
		<a href={url} target="_blank" rel="noreferrer" className="transition-colors hover:text-accent">
			{inner}
		</a>
	) : (
		inner
	);
}

export function PageHeader({
	title,
	lede,
	flag,
}: {
	title: string;
	lede?: string;
	flag?: ReactNode;
}) {
	return (
		<header className="mb-7 border-b border-border pb-5">
			<div className="flex flex-wrap items-center gap-2.5">
				<h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
					{title}
				</h1>
				{flag}
			</div>
			{lede ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{lede}</p> : null}
		</header>
	);
}

export function Card({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div className={cn("rounded-lg border border-border bg-surface p-5", className)}>
			{children}
		</div>
	);
}

export function EmptyState({ children }: { children: ReactNode }) {
	return (
		<div className="rounded-lg border border-dashed border-border-strong bg-surface-soft/60 px-6 py-10 text-center text-sm text-muted">
			{children}
		</div>
	);
}

export function EventTitle({
	event,
}: {
	event: Pick<EventItem, "kind" | "title" | "url">;
}) {
	return (
		<span className="flex min-w-0 items-baseline gap-2 text-sm text-ink">
			<Badge tone={eventBadgeTone(event.kind)}>{event.kind}</Badge>
			{event.url ? (
				<a
					href={event.url}
					target="_blank"
					rel="noreferrer"
					className="transition-colors hover:text-accent"
				>
					{event.title}
				</a>
			) : (
				<span>{event.title}</span>
			)}
		</span>
	);
}
