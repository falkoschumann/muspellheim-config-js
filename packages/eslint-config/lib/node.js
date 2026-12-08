// Copyright (c) 2026 Falko Schumann. MIT license.

import { defineConfig } from "eslint/config";
import globals from "globals";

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
