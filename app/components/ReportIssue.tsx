import { useState } from "react";

/**
 * Community QC island — lets any reader flag a wrong row. Posts to
 * /api/report-issue (Hono). Fully client-side; the page around it is SSR.
 */
export function ReportIssue({
	entityType,
	entityRef,
}: {
	entityType: string;
	entityRef: string;
}) {
	const [open, setOpen] = useState(false);
	const [message, setMessage] = useState("");
	const [state, setState] = useState<"idle" | "sending" | "done" | "error">(
		"idle",
	);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (!message.trim()) return;
		setState("sending");
		try {
			const res = await fetch("/api/report-issue", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ entityType, entityRef, message }),
			});
			setState(res.ok ? "done" : "error");
		} catch {
			setState("error");
		}
	}

	if (state === "done") {
		return <span className="text-xs text-good">Thanks — reported.</span>;
	}

	if (!open) {
		return (
			<button
				onClick={() => setOpen(true)}
				className="text-xs text-faint underline-offset-2 hover:text-clay hover:underline"
			>
				Report an issue
			</button>
		);
	}

	return (
		<form onSubmit={submit} className="flex items-center gap-2">
			<input
				value={message}
				onChange={(e) => setMessage(e.target.value)}
				placeholder="What's wrong with this row?"
				className="w-56 rounded border border-border bg-surface px-2 py-1 text-xs"
			/>
			<button
				type="submit"
				disabled={state === "sending"}
				className="rounded bg-clay px-2 py-1 text-xs text-white disabled:opacity-50"
			>
				{state === "sending" ? "…" : "Send"}
			</button>
			{state === "error" ? (
				<span className="text-xs text-warn">Failed — retry</span>
			) : null}
		</form>
	);
}
