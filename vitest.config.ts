import { defineConfig } from "vitest/config";

// Standalone config (no RR/cloudflare plugins) so unit tests run in plain Node.
export default defineConfig({
	test: {
		environment: "node",
		include: ["**/*.test.ts"],
		exclude: ["node_modules", "build", ".react-router", "dist"],
	},
});
