// Copyright (c) 2026 Falko Schumann. MIT license.

import { existsSync } from "node:fs";
import path from "node:path";

import { base, node, sheriff } from "@muspellheim/eslint-config";
import { defineConfig } from "eslint/config";

export * from "@muspellheim/eslint-config";
export * from "eslint/config";

/**
 * The recommended configuration of a project: the base rules with the
 * globals of Node.js, because scripts like the configurations of the tools
 * usually run in Node.js, and the rules of Sheriff if the project has its
 * configuration.
 *
 * @param {object} options
 * @param {string} options.root the root directory of the project, usually
 *   `import.meta.dirname`
 * @param {string} [options.fileHeader] the required file header
 */
export function recommended({ root, fileHeader }) {
  return defineConfig([
    base({ tsconfigRootDir: root, fileHeader }),
    node,
    existsSync(path.join(root, "sheriff.config.ts")) ? sheriff : [],
  ]);
}
