# Shared

[![Build](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml/badge.svg)](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml)
[![NPM Version](https://img.shields.io/npm/v/%40muspellheim%2Feslint-config)](https://www.npmjs.com/package/@muspellheim/eslint-config)

Some shared ESLint configurations from my projects.

## Installation

```bash
npm install --save-dev @muspellheim/eslint-config

# add peer dependencies
npm install --save-dev eslint@10
npm install --save-dev typescript@6
```

## Usage

Provided configurations:

- `base` with the rules for JavaScript and TypeScript, the parser of
  typescript-eslint parses the latest ECMAScript and JSX
- `node` declares the globals of Node.js
- `web` declares the globals of browsers
- `react` with the rules for React
- `sheriff` checks the module boundaries with Sheriff

Like the TypeScript configurations, `base` does not declare the globals of an
environment. Add `node`, `web` or both, for example for an Electron preload
script. The globals only matter for JavaScript files, TypeScript checks the
globals of TypeScript files.

Create `eslint.config.js`:

```typescript
import { defineConfig } from "eslint/config";

import { base, react, sheriff, web } from "@muspellheim/eslint-config";

const config = defineConfig([base(), web, react, sheriff]);

export default config;
```
