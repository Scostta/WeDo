import { defineConfig } from "vitest/config";

/** `pnpm test:db`: PocketBase API rules and hooks, against the local PocketBase (`pnpm pb:start`). */
export default defineConfig({
  test: {
    include: ["pb/tests/**/*.test.ts"],
    // One shared fixture per file, in order.
    sequence: { concurrent: false },
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
