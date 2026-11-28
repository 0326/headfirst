import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { EventItem } from "../../shared/schema";

export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}

export function eventBadgeTone(kind: EventItem["kind"]): "good" | "real" | "sim" | "neutral" {
	switch (kind) {
		case "release":
			return "good";
		case "funding":
			return "real";
		case "news":
			return "sim";
		case "star":
		default:
			return "neutral";
	}
}

export function fmtNum(n: number | null | undefined): string {
	if (n == null) return "—";
	return n.toLocaleString("en-US");
}

export function fmtPct(n: number | null | undefined): string {
	if (n == null) return "—";
	return `${n.toFixed(1)}%`;
}

export function fmtDate(iso: string | null | undefined): string {
	if (!iso) return "—";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toISOString().slice(0, 10);
}

/** Run a D1 query in a loader, returning a fallback if the table/query fails. */
export async function safeQuery<T>(
	fn: () => Promise<T>,
	fallback: T,
): Promise<T> {
	try {
		return await fn();
	} catch (err) {
		console.error("loader query failed", err);
		return fallback;
	}
}

export function relTime(iso: string | null | undefined): string {
	if (!iso) return "never";
	const d = new Date(iso).getTime();
	if (Number.isNaN(d)) return iso;
	const diff = Date.now() - d;
	const day = 86_400_000;
	if (diff < day) return "today";
	if (diff < 2 * day) return "yesterday";
	if (diff < 30 * day) return `${Math.floor(diff / day)}d ago`;
	return `${Math.floor(diff / (30 * day))}mo ago`;
}
