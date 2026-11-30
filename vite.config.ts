import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
	plugins: [
		cloudflare({ viteEnvironment: { name: "ssr" }, remoteBindings: false }),
		tailwindcss(),
		reactRouter(),
	],
	environments: {
		ssr: {
			optimizeDeps: {
				include: [
					"react",
					"react/jsx-runtime",
					"react/jsx-dev-runtime",
					"react-dom",
					"react-dom/server",
					"react-router",
				],
				...(mode === "production" ? { noDiscovery: true } : {}),
			},
		},
	},
}));
