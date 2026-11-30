// Copyright (c) 2026 Falko Schumann. MIT license.

// Default configuration if a project does not have its own.

import { base, defineConfig, vitest } from "./eslint.js";

export default defineConfig([base({ tsconfigRootDir: process.cwd() }), vitest]);
