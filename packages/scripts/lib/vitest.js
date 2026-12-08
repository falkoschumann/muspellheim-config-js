// Copyright (c) 2026 Falko Schumann. MIT license.

import * as vitestConfig from "@muspellheim/vitest-config";
import { defineConfig, mergeConfig } from "vitest/config";

export { configDefaults, defineConfig, mergeConfig } from "vitest/config";

// Importing `vi` from another module than `vitest` breaks the hoisting of
// `vi.mock()` and `vi.hoisted()`, so the configurations enable the globals.
const globals = defineConfig({ test: { globals: true } });

/**
 * Runs tests in Node.js with the globals of Vitest, so tests do not need to
 * import `vitest`.
 */
export const base = mergeConfig(vitestConfig.base, globals);

/**
 * Extends `base` and runs tests in a DOM with jsdom.
 */
export const web = mergeConfig(vitestConfig.web, globals);
