import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

/**
 * React Router's build-time `viteChildCompiler` strips `configureServer` from
 * plugins and sets `server.hmr = false`, so `@cloudflare/vite-plugin` never
 * attaches a Miniflare WebSocket to the SSR environment's hot channel.
 * Guard `hot.send` on every environment (including `ssr`, whose `buildStart`
 * is not invoked by the child compiler) before `vite:import-analysis` can emit
 * pruned-module or dep-optimizer reload notifications.
 */
function guardChildCompilerHotChannel(): Plugin {
	let hmrDisabled = false;
	const patched = new WeakSet<object>();

	const silenceHot = (env: unknown) => {
		if (!hmrDisabled || !env || typeof env !== "object" || patched.has(env)) return;
		if ("hot" in env && env.hot && typeof env.hot === "object" && "send" in env.hot) {
			(env.hot as { send: () => void }).send = () => {};
			patched.add(env);
		}
	};

	return {
		name: "headfirst:guard-child-compiler-hot",
		enforce: "pre",
		configResolved(config) {
			hmrDisabled = config.server.hmr === false;
		},
		buildStart() {
			silenceHot(this.environment);
		},
		resolveId() {
			silenceHot(this.environment);
			return null;
		},
		transform() {
			silenceHot(this.environment);
			return null;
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
