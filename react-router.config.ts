import type { Config } from "@react-router/dev/config";

// SSR is the core of the GEO strategy: every content route renders structured
// HTML on the edge so AI assistants & crawlers can cite dated, sourced facts.
// v8_viteEnvironmentApi makes RR use the Vite Environment API so its server build
// shares the "ssr" environment that @cloudflare/vite-plugin sets up for the Worker.
export default {
	ssr: true,
	future: {
		v8_viteEnvironmentApi: true,
	},
} satisfies Config;
