import { LANGS, useT } from "../lib/i18n";

/**
 * Instant 0ms 中 / EN switcher. Updates client LangContext immediately and persists
 * the `lang` cookie for future SSR requests without triggering any loader revalidation.
 */
export function LanguageToggle() {
	const { lang, setLang } = useT();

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
