import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Bundled agents (npm run build:agent) — generated, gitignored
    "dist-agents/**",
    // MediaPipe wasm, copied from node_modules (scripts/copy-mediapipe.mjs) — gitignored
    "public/mediapipe/**",
  ]),
  // Honor the `_`-prefix convention for intentionally-unused identifiers
  // (function args, destructured props, caught errors). Common pattern when
  // a signature is fixed by an interface but the implementation doesn't
  // need a given param. Without this, every `_foo` triggers a warning.
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
    },
  },
]);

export default eslintConfig;
