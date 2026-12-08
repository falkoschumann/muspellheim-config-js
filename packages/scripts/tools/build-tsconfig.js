// Copyright (c) 2026 Falko Schumann. MIT license.

// Builds the TypeScript configurations of this package from src/tsconfig/
// into tsconfig/ and resolves their `extends`.
//
// A configuration must not extend a configuration of another package: Bun
// installs the dependencies of this package isolated in a workspace, and Vite
// does not find another package from a configuration of this package.
//
// Usage: node tools/build-tsconfig.js

import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import ts from "typescript";

const PACKAGE_DIR = path.resolve(import.meta.dirname, "..");
const SOURCE_DIR = path.join(PACKAGE_DIR, "src", "tsconfig");
const TARGET_DIR = path.join(PACKAGE_DIR, "tsconfig");

rmSync(TARGET_DIR, { recursive: true, force: true });
mkdirSync(TARGET_DIR);
for (const file of readdirSync(SOURCE_DIR)) {
  if (!file.endsWith(".json")) {
    continue;
  }

  const source = readConfig(path.join(SOURCE_DIR, file));
  const target = {
    $schema: source["$schema"],
    display: source["display"],
    compilerOptions: resolveCompilerOptions(path.join(SOURCE_DIR, file)),
  };
  writeFileSync(
    path.join(TARGET_DIR, file),
    `${JSON.stringify(target, null, 2)}\n`,
  );
}

/**
 * Merges the compiler options of a configuration with the ones it extends,
 * like TypeScript does: later configurations override options of earlier
 * ones, and the configuration itself overrides all it extends.
 *
 * @param {string} file
 * @returns {Record<string, unknown>}
 */
function resolveCompilerOptions(file) {
  const config = readConfig(file);
  /** @type {unknown} */
  const extendsValue = config["extends"];
  const bases =
    extendsValue == null
      ? []
      : Array.isArray(extendsValue)
        ? extendsValue
        : [extendsValue];
  /** @type {Record<string, unknown>} */
  let compilerOptions = {};
  for (const base of bases) {
    compilerOptions = {
      ...compilerOptions,
      ...resolveCompilerOptions(resolveExtends(String(base), file)),
    };
  }
  return {
    ...compilerOptions,
    .../** @type {Record<string, unknown>} */ (config["compilerOptions"] ?? {}),
  };
}

/**
 * @param {string} specifier
 * @param {string} file the configuration extending the specifier
 */
function resolveExtends(specifier, file) {
  if (specifier.startsWith(".")) {
    return path.resolve(path.dirname(file), specifier);
  }

  return createRequire(file).resolve(specifier);
}

/**
 * Reads a configuration with comments.
 *
 * @param {string} file
 * @returns {Record<string, unknown>}
 */
function readConfig(file) {
  const { config, error } = ts.readConfigFile(file, ts.sys.readFile);
  if (error != null) {
    throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
  }
  return config;
}
