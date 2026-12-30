import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts"],
    globalSetup: "./vitest.global-setup.ts",
    // One shared database.
    fileParallelism: false,
    hookTimeout: 60_000,
  },
});
