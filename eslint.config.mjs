import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated output:
    "playwright-report/**",
    "test-results/**",
    // PocketBase's own JS runtime (its globals, its types in pb_data/types.d.ts):
    "pb/pb_hooks/**",
    "pb/pb_migrations/**",
  ]),
]);

export default eslintConfig;
