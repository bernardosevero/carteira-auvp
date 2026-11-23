import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
    coverage: {
      provider: "v8",
      // Reported for all of src, gated only where the rules live (#43): src/domain is pure, so
      // every branch can be reached from a unit test. UI and I/O are covered by e2e instead.
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/domain/test-helpers.ts", "src/domain/types.ts"],
      reporter: ["text-summary", "html"],
      thresholds: {
        "src/domain/**": { lines: 95, branches: 95 },
      },
    },
  },
});
