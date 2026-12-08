// Copyright (c) 2026 Falko Schumann. MIT license.

// Default configuration if a project does not have its own.

import { existsSync } from "node:fs";
import path from "node:path";

import { base, defineConfig, sheriff, vitest } from "./eslint.js";

const cwd = process.cwd();

export default defineConfig([
  base({ tsconfigRootDir: cwd }),
  vitest,
  // Without a configuration, Sheriff would check the project with its own
  // defaults.
  existsSync(path.join(cwd, "sheriff.config.ts")) ? sheriff : [],
]);
