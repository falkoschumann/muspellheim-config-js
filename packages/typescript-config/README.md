# Shared

[![Build](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml/badge.svg)](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml)
[![NPM Version](https://img.shields.io/npm/v/%40muspellheim%2Ftypescript-config)](https://www.npmjs.com/package/@muspellheim/typescript-config)

Some shared TypeScript configurations from my projects:

- `@muspellheim/typescript-config/tsconfig.base.json`
- `@muspellheim/typescript-config/tsconfig.bun.json`
- `@muspellheim/typescript-config/tsconfig.electron-preload.json`
- `@muspellheim/typescript-config/tsconfig.node.json`
- `@muspellheim/typescript-config/tsconfig.web.json`

## Installation

```bash
npm install @muspellheim/typescript-config

# add peer dependencies
npm install --save-dev typescript@6
```

The configurations for Node.js and Bun include their types, so the project
depends on them too:

```bash
# for tsconfig.node.json and tsconfig.electron-preload.json
npm install --save-dev @types/node

# for tsconfig.bun.json
npm install --save-dev @types/node @types/bun
```

Install the version of `@types/node` matching the major version of Node.js the
project runs on, at least 22.

## Usage

Create `tsconfig.json`:

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.backend.json" },
    { "path": "./tsconfig.frontend.json" }
  ]
}
```

Create `tsconfig.backend.json`:

```json
{
  "extends": "@muspellheim/typescript-config/tsconfig.node.json",
  "compilerOptions": {
    "composite": true,
    "tsBuildInfoFile": "./node_modules/.cache/tsconfig.backend.tsbuildinfo"
  },
  "include": ["src/backend/**/*.ts", "src/shared/**/*.ts"]
}
```

Create `tsconfig.frontend.json`:

```json
{
  "extends": "@muspellheim/typescript-config/tsconfig.web.json",
  "compilerOptions": {
    "composite": true,
    "types": ["vite/client"],
    "tsBuildInfoFile": "./node_modules/.cache/tsconfig.frontend.tsbuildinfo"
  },
  "include": [
    "src/frontend/**/*.ts",
    "src/frontend/**/*.tsx",
    "src/shared/**/*.ts"
  ],
  "exclude": ["src/shared/**/*.test.ts"]
}
```
