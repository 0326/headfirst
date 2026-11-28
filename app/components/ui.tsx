import type { ReactNode } from "react";
import type { EventItem } from "../../shared/schema";
import { cn, eventBadgeTone, relTime } from "../lib/utils";
import { useT } from "../lib/i18n";

/** Hero stat used on the dashboard. */
export function Stat({ label, value }: { label: string; value: ReactNode }) {
	return (
		<div className="rounded-lg border border-border bg-surface px-5 py-4">
			<div className="tnum text-3xl text-ink">{value}</div>
			<div className="mt-1 text-xs uppercase tracking-wide text-faint">{label}</div>
		</div>
	);
}

export function Badge({
	children,
	tone = "neutral",
}: {
	children: ReactNode;
	tone?: "neutral" | "sim" | "real" | "warn" | "good";
}) {
	const tones: Record<string, string> = {
		neutral: "bg-surface-soft text-muted border-border",
		sim: "bg-[color:var(--color-surface-soft)] text-sim border-border",
		real: "bg-clay-bg text-real border-border",
		warn: "bg-[#f7efda] text-warn border-border",
		good: "bg-[#eaf0e8] text-good border-border",
	};
	return (
		<span
			className={cn(
				"inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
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
			<span className="h-1.5 w-1.5 rounded-full" style={{ background: verified ? "var(--color-good)" : "var(--color-warn)" }} />
			{source}
			{at ? <span className="text-faint">· {relTime(at)}</span> : null}
			{!verified ? <span className="text-warn">· {t("common.unverified")}</span> : null}
		</span>
	);
	return url ? (
		<a href={url} target="_blank" rel="noreferrer" className="hover:text-clay">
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
		<header className="mb-8 border-b border-border pb-6">
			<div className="flex items-center gap-3">
				<h1 className="text-3xl text-ink">{title}</h1>
				{flag}
			</div>
			{lede ? <p className="mt-2 max-w-2xl text-muted">{lede}</p> : null}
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
		<div className="rounded-lg border border-dashed border-border-strong bg-surface-soft px-6 py-10 text-center text-muted">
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
					className="hover:text-clay"
				>
					{event.title}
				</a>
			) : (
				<span>{event.title}</span>
			)}
		</span>
	);
}
