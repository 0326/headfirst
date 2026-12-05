import { defineConfig } from "vitest/config";

// Standalone config (no RR/cloudflare plugins) so unit tests run in plain Node.
export default defineConfig({
	test: {
		environment: "node",
		include: ["**/*.test.ts", "**/*.test.mjs"],
		exclude: ["node_modules", "build", ".react-router", "dist"],
	},
});
