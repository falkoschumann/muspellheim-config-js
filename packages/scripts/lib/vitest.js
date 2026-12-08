// Copyright (c) 2026 Falko Schumann. MIT license.

import * as vitestConfig from "@muspellheim/vitest-config";
import { defineConfig, mergeConfig } from "vitest/config";

export { configDefaults, defineConfig, mergeConfig } from "vitest/config";

/**
 * Enables the globals of Vitest, so tests do not need to import `vitest`.
 *
 * Importing `vi` from another module than `vitest` breaks the hoisting of
 * `vi.mock()` and `vi.hoisted()`.
 */
export const base = mergeConfig(
  vitestConfig.base,
  defineConfig({ test: { globals: true } }),
);

export const web = mergeConfig(base, vitestConfig.web);
