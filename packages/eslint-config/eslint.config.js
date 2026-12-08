// Copyright (c) 2026 Falko Schumann. MIT license.

import { defineConfig } from "eslint/config";

import { base } from "./lib/base.js";
import { node } from "./lib/node.js";

export default defineConfig([
  base({ tsconfigRootDir: import.meta.dirname }),
  node,
]);
