// Copyright (c) 2026 Falko Schumann. MIT license.

import {
  base,
  defineConfig,
  globalIgnores,
  node,
} from "@muspellheim/scripts/eslint";

// The packages are linted with their own configurations.
export default defineConfig([
  globalIgnores(["packages/**"]),
  base({ tsconfigRootDir: import.meta.dirname }),
  node,
]);
