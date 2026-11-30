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
]);
