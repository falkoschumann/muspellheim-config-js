// Copyright (c) 2026 Falko Schumann. MIT license.

import { defineConfig } from "eslint/config";
import globals from "globals";

export * from "@muspellheim/eslint-config";
export { defineConfig, globalIgnores } from "eslint/config";

/** @typedef {import("eslint/config").Config} Config */
/** @typedef {import("eslint/config").ConfigObject} ConfigObject */

/**
 * Declares the globals of Node.js like `process`.
 */
export const node = defineConfig([
  {
    languageOptions: {
      globals: globals.node,
    },
  },
]);

/**
 * Declares the globals of Vitest like `describe`, `it` and `vi` in tests.
 */
export const vitest = defineConfig([
  {
    files: ["**/*.test.*", "test/**"],
    languageOptions: {
      globals: globals.vitest,
    },
  },
]);
