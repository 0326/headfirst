import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

/**
 * Light (default) / Dark theme switcher. Persists in localStorage and toggles
 * `html.dark` immediately. Matches the inline head script so there is no FOUC.
 */
export function ThemeToggle() {
	const [theme, setTheme] = useState<Theme>("light");

	useEffect(() => {
		const isDark = document.documentElement.classList.contains("dark");
		// eslint-disable-next-line react-hooks/set-state-in-effect -- sync client toggle with pre-hydration html class
		setTheme(isDark ? "dark" : "light");
	}, []);

	function toggle() {
		const next: Theme = theme === "light" ? "dark" : "light";
		document.documentElement.classList.toggle("dark", next === "dark");
		try {
			window.localStorage.setItem("hf_theme", next);
		} catch {
			// ignore storage quota / private mode errors
		}
		setTheme(next);
	}

	return (
		<button
			type="button"
			onClick={toggle}
			aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
			title={theme === "dark" ? "浅色模式 / Light" : "深色模式 / Dark"}
			className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-surface text-muted transition-colors hover:border-border-strong hover:text-ink"
		>
			{theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
		</button>
	);
}
