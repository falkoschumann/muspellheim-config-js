// Copyright (c) 2026 Falko Schumann. MIT license.

import { base, defineConfig, mergeConfig } from "./lib/vitest.js";

export default mergeConfig(
  base,
  defineConfig({
    test: {
      exclude: ["test/fixtures/**", "node_modules/**"],
      // Tests run the real tools on a fixture project.
      testTimeout: 120_000,
    },
  }),
);
