// Copyright (c) 2026 Falko Schumann. MIT license.

import {
  base,
  defineConfig,
  globalIgnores,
  node,
  vitest,
} from "./lib/eslint.js";

export default defineConfig([
  globalIgnores(["test/fixtures/**"]),
  base({ tsconfigRootDir: import.meta.dirname }),
  node,
  vitest,
  {
    // CommonJS modules for tools that only require their configuration.
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
]);
