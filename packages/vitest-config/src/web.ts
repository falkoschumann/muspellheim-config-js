// Copyright (c) 2026 Falko Schumann. MIT license.

import { defineConfig, mergeConfig } from "vitest/config";

import { base } from "./base.ts";

export const web = mergeConfig(
  base,
  defineConfig({
    test: {
      environment: "jsdom",
      isolate: false,
    },
  }),
);
