import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["packages/*/test/**/*.test.ts"], reporters: ["verbose", "json"], outputFile: { json: "apps/studio/public/test-results.json" } },
});
