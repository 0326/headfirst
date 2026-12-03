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
	icon,
}: {
	title: string;
	lede?: string;
	flag?: ReactNode;
	icon?: ReactNode;
}) {
	return (
		<header className="mb-6 border-b border-border pb-4">
			<div className="flex items-start gap-3.5">
				{icon ? (
					<span
						aria-hidden="true"
						className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-accent shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
					>
						{icon}
					</span>
				) : null}
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2.5">
						<h1 className="text-2xl font-semibold tracking-tight text-ink">
							{title}
						</h1>
						{flag}
					</div>
					{lede ? (
						<p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{lede}</p>
					) : null}
				</div>
			</div>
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
		<div className={cn("rounded-xl border border-border bg-surface p-5", className)}>
			{children}
		</div>
	);
}

export function EmptyState({
	children,
	icon,
}: {
	children: ReactNode;
	icon?: ReactNode;
}) {
	return (
		<div className="rounded-xl border border-dashed border-border-strong bg-surface-soft/60 px-6 py-10 text-center text-sm text-muted">
			{icon ? (
				<div
					aria-hidden="true"
					className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-faint"
				>
					{icon}
				</div>
			) : null}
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
