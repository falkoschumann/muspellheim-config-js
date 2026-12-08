// Copyright (c) 2026 Falko Schumann. MIT license.

import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettierConfig from "eslint-config-prettier";
// @ts-expect-error ESLint headers plugin does not have TypeScript types
import headersPlugin from "eslint-plugin-headers";
import ts from "typescript-eslint";

/**
 * @param {object} [options]
 * @param {string} [options.fileHeader] the required file header
 * @param {string} [options.tsconfigRootDir] the root directory of the
 *   tsconfig.json, usually `import.meta.dirname`. Recommended when using the
 *   ESLint plugin for VS Code and a monorepo.
 */
export const base = ({
  fileHeader = "Copyright (c) (year) Falko Schumann. MIT license.",
  tsconfigRootDir = undefined,
} = {}) =>
  defineConfig([
    globalIgnores([
      "**/build/**",
      "**/coverage/**",
      "**/dist/**",
      "**/coverage-e2e/**",
      "**/playwright-report/**",
      "**/test-results/**",
      "**/types/**",
    ]),
    {
      extends: [js.configs.recommended, ts.configs.recommended, prettierConfig],
      files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
      // The parser of typescript-eslint parses the latest syntax with JSX
      // like TypeScript and declares the globals of the latest ECMAScript, so
      // the configuration does not set the ECMAScript version or JSX. The
      // environments `node` and `web` declare their globals.
      languageOptions: {
        parserOptions: {
          tsconfigRootDir,
        },
      },
      plugins: {
        headers: headersPlugin,
      },
      rules: {
        "headers/header-format": [
          "error",
          {
            source: "string",
            style: "line",
            content: fileHeader,
            patterns: {
              year: {
                pattern: "\\d{4}",
                defaultValue: String(new Date().getFullYear()),
              },
            },
            trailingNewlines: 2,
          },
        ],
        "@typescript-eslint/no-unused-vars": [
          "error",
          {
            argsIgnorePattern: "^_", // allow ignoring leading parameters
          },
        ],
      },
    },
  ]);
