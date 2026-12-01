import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

/**
 * React Router's build-time `viteChildCompiler` strips `configureServer` from
 * plugins and sets `server.hmr = false`, so `@cloudflare/vite-plugin` never
 * attaches a Miniflare WebSocket to the SSR environment's hot channel.
 * Guard `hot.send` when HMR is disabled so pruned-module/dep-optimizer notices
 * during cold-cache builds never throw `The WebSocket is undefined`.
 */
function guardChildCompilerHotChannel(): Plugin {
	let hmrDisabled = false;
	return {
		name: "headfirst:guard-child-compiler-hot",
		configResolved(config) {
			hmrDisabled = config.server.hmr === false;
		},
		buildStart() {
			if (hmrDisabled && "hot" in this.environment && this.environment.hot) {
				this.environment.hot.send = () => {};
			}
		},
	};
}

export default defineConfig({
	plugins: [
		cloudflare({ viteEnvironment: { name: "ssr" }, remoteBindings: false }),
		guardChildCompilerHotChannel(),
		tailwindcss(),
		reactRouter(),
	],
});
