import { useRevalidator } from "react-router";
import { LANGS, useT, type Lang } from "../lib/i18n";

/**
 * EN / 中 switcher. Persists the choice in a `lang` cookie (read server-side by
 * the root loader) and revalidates so every loader re-runs in the new language
 * without a full page reload.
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
		<div className="flex items-center rounded-full border border-border text-xs">
			{LANGS.map((l) => (
				<button
					key={l}
					onClick={() => setLang(l)}
					aria-pressed={l === lang}
					className={
						l === lang
							? "rounded-full bg-ink px-2.5 py-1 font-medium text-canvas"
							: "px-2.5 py-1 text-muted hover:text-ink"
					}
				>
					{l === "en" ? "EN" : "中"}
				</button>
			))}
		</div>
	);
}
