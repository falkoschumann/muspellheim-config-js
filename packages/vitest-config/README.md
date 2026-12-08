# Shared

[![Build](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml/badge.svg)](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml)
[![NPM Version](https://img.shields.io/npm/v/%40muspellheim%2Fvitest-config)](https://www.npmjs.com/package/@muspellheim/vitest-config)

Some shared Vitest configurations from my projects.

## Installation

```bash
npm install --save-dev @muspellheim/vitest-config

# add peer dependencies
npm install --save-dev vitest@5
npm install --save-dev @vitest/coverage-v8@5
```

## Usage

Provided configurations:

- `base` for tests in Node.js with thresholds for the coverage
- `web` extends `base` and runs tests in a DOM with jsdom

Create `vitest.config.ts` or `vitest.config.js` ...

Example 1:

```typescript
export { web as default } from "@muspellheim/vitest-config";
```

Example 2:

```typescript
import { base } from "@muspellheim/vitest-config";
import { defineConfig, mergeConfig } from "vitest/config";

export default mergeConfig(
  base,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: "main",
            environment: "node",
            include: ["src/{backend,shared}/**/*.test.ts"],
          },
        },
        {
          extends: true,
          test: {
            name: "renderer",
            environment: "jsdom",
            include: ["src/frontend/**/*.test.{ts,tsx}"],
          },
        },
      ],
    },
  }),
);
```
