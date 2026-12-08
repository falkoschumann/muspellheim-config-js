// Copyright (c) 2026 Falko Schumann. MIT license.

import { defineConfig } from "eslint/config";
import globals from "globals";

/**
 * Declares the globals of browsers like `window` and `document`.
 */
export const web = defineConfig([
  {
    languageOptions: {
      globals: globals.browser,
    },
  },
]);
