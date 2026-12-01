import { useRevalidator } from "react-router";
import { LANGS, useT, type Lang } from "../lib/i18n";

/**
 * 中 / EN switcher. Persists the choice in a `lang` cookie (read server-side by
 * the root loader) and revalidates without a full page reload.
 */
export function LanguageToggle() {
	const { lang } = useT();
	const revalidator = useRevalidator();

	function setLang(next: Lang) {
		if (next === lang) return;
		// eslint-disable-next-line react-hooks/immutability -- event-handler side effect, not render
		document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
		revalidator.revalidate();
	}

	return (
		<div className="inline-flex h-7 items-center rounded-md border border-border bg-surface p-0.5 text-[11px]">
			{LANGS.map((l) => (
				<button
					key={l}
					type="button"
					onClick={() => setLang(l)}
					aria-pressed={l === lang}
					className={
						l === lang
							? "rounded px-2 py-0.5 font-semibold bg-ink text-canvas transition-colors"
							: "rounded px-2 py-0.5 font-medium text-muted transition-colors hover:text-ink"
					}
				>
					{l === "en" ? "EN" : "中"}
				</button>
			))}
		</div>
	);
}
