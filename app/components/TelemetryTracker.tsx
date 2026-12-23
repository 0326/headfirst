import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

interface PendingTelemetryEvent {
	kind: "pageview" | "module_impression" | "module_click" | "news_impression" | "news_click" | "zero_query";
	target: string;
	slot?: string;
	referrer?: string;
	landing?: boolean;
}

const queue: PendingTelemetryEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flushTelemetryQueue() {
	if (flushTimer) {
		clearTimeout(flushTimer);
		flushTimer = null;
	}
	if (queue.length === 0 || typeof window === "undefined") return;
	const batch = queue.splice(0, 35);
	const payload = JSON.stringify({ events: batch });
	try {
		if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
			const blob = new Blob([payload], { type: "application/json" });
			if (navigator.sendBeacon("/api/v1/telemetry", blob)) return;
		}
		void fetch("/api/v1/telemetry", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: payload,
			keepalive: true,
		}).catch(() => {});
	} catch {
		// Never surface telemetry errors to users
	}
}

export function enqueueTelemetry(ev: PendingTelemetryEvent) {
	if (typeof window === "undefined") return;
	if (window.location.pathname.startsWith("/admin")) return;
	queue.push(ev);
	if (queue.length >= 20) {
		flushTelemetryQueue();
		return;
	}
	if (!flushTimer) {
		flushTimer = setTimeout(flushTelemetryQueue, 1200);
	}
}

/**
 * Zero-cookie, non-blocking client telemetry observer:
 * - Tracks route pageviews + initial external HTTP referrer
 * - Uses `IntersectionObserver` to record genuine viewport impressions for `[data-hf-module]` and `[data-hf-news]`
 * - Uses delegated click & details-toggle listeners so individual components stay fast and declarative
 */
export function TelemetryTracker() {
	const location = useLocation();
	const initialReferrerSent = useRef(false);

	useEffect(() => {
		const landing = !initialReferrerSent.current;
		initialReferrerSent.current = true;
		if (location.pathname.startsWith("/admin")) return;

		enqueueTelemetry({
			kind: "pageview",
			target: location.pathname,
			...(landing ? { landing: true, referrer: document.referrer || undefined } : {}),
		});

		const seenModules = new Set<string>();
		const seenNews = new Set<string>();

		const io =
			typeof IntersectionObserver !== "undefined"
				? new IntersectionObserver(
						(entries, obs) => {
							for (const entry of entries) {
								if (!entry.isIntersecting) continue;
								const el = entry.target as HTMLElement;
								const mod = el.dataset.hfModule;
								if (mod && !seenModules.has(mod)) {
									seenModules.add(mod);
									enqueueTelemetry({ kind: "module_impression", target: mod });
								}
								const newsHash = el.dataset.hfNews;
								const slot = el.dataset.hfSlot || "stream_rest";
								if (newsHash && !seenNews.has(`${newsHash}:${slot}`)) {
									seenNews.add(`${newsHash}:${slot}`);
									enqueueTelemetry({ kind: "news_impression", target: newsHash, slot });
								}
								obs.unobserve(el);
							}
						},
						{ threshold: 0.35 },
					)
				: null;

		if (io) {
			const nodes = document.querySelectorAll<HTMLElement>("[data-hf-module], [data-hf-news]");
			nodes.forEach((node) => io.observe(node));
		}

		// Record zero/low-result search queries on homepage
		const zeroEl = document.querySelector<HTMLElement>("[data-hf-zero-query]");
		const zeroQuery = zeroEl?.dataset.hfZeroQuery?.trim();
		if (zeroQuery) {
			enqueueTelemetry({ kind: "zero_query", target: zeroQuery });
		}

		const onPageHide = () => flushTelemetryQueue();
		window.addEventListener("pagehide", onPageHide);
		return () => {
			io?.disconnect();
			window.removeEventListener("pagehide", onPageHide);
		};
	}, [location.pathname, location.search]);

	useEffect(() => {
		function handleClick(e: MouseEvent) {
			const target = e.target as HTMLElement | null;
			if (!target) return;

			const trackEl = target.closest<HTMLElement>("[data-hf-track]");
			if (trackEl?.dataset.hfTrack) {
				enqueueTelemetry({ kind: "module_click", target: trackEl.dataset.hfTrack });
			}

			const newsLink = target.closest<HTMLElement>("[data-hf-news-click]");
			if (newsLink?.dataset.hfNewsClick) {
				const card = newsLink.closest<HTMLElement>("[data-hf-slot]");
				enqueueTelemetry({
					kind: "news_click",
					target: newsLink.dataset.hfNewsClick,
					slot: newsLink.dataset.hfSlot || card?.dataset.hfSlot || "stream_rest",
				});
			}
		}

		function handleToggle(e: Event) {
			const el = e.target as HTMLDetailsElement | null;
			if (!el || el.tagName !== "DETAILS" || !el.open) return;
			if (el.dataset.hfTrack) {
				enqueueTelemetry({ kind: "module_click", target: el.dataset.hfTrack });
			}
		}

		document.addEventListener("click", handleClick, { capture: true, passive: true });
		document.addEventListener("toggle", handleToggle, { capture: true, passive: true });
		return () => {
			document.removeEventListener("click", handleClick, { capture: true });
			document.removeEventListener("toggle", handleToggle, { capture: true });
		};
	}, []);

	return null;
}
