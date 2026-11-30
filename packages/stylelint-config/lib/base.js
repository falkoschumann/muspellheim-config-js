// Copyright (c) 2026 Falko Schumann. MIT license.

import { fileURLToPath } from "node:url";

/**
 * Lints CSS and SCSS files.
 *
 * The shared configurations are resolved from this package with absolute
 * paths. Otherwise Stylelint resolves them from the project, which must then
 * depend on them.
 *
 * @type {import("stylelint").Config}
 */
export const base = {
  extends: [fileURLToPath(import.meta.resolve("stylelint-config-standard"))],
  overrides: [
    {
      files: ["**/*.scss"],
      extends: [
        fileURLToPath(import.meta.resolve("stylelint-config-standard-scss")),
      ],
    },
  ],
  ignoreFiles: [
    "**/build/**",
    "**/coverage/**",
    "**/coverage-e2e/**",
    "**/dist/**",
    "**/node_modules/**",
    "**/playwright-report/**",
    "**/test-results/**",
  ],
};
