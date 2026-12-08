# Scripts

[![Build](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml/badge.svg)](https://github.com/falkoschumann/muspellheim-config-js/actions/workflows/build.yml)
[![NPM Version](https://img.shields.io/npm/v/%40muspellheim%2Fscripts)](https://www.npmjs.com/package/@muspellheim/scripts)

A common build system for my projects. It brings ESLint, Stylelint, Prettier,
Vitest and TypeScript with the shared configurations, so a project only depends
on this package.

## Installation

```bash
npm install --save-dev @muspellheim/scripts
```

## Usage

Add scripts to `package.json`:

```json
{
  "scripts": {
    "test": "muspellheim test",
    "test:coverage": "muspellheim test --coverage",
    "test:watch": "muspellheim test --watch",
    "format": "muspellheim format",
    "format:fix": "muspellheim format --fix",
    "lint": "muspellheim lint",
    "lint:fix": "muspellheim lint --fix",
    "check-types": "muspellheim check-types"
  }
}
```

Commands:

- `muspellheim format [--fix]` checks the formatting of all files with Prettier
  or fixes it.
- `muspellheim lint [--fix]` lints scripts with ESLint and `**/*.{css,scss}`
  with Stylelint.
- `muspellheim test [options]` runs the tests with Vitest. Options like
  `--coverage`, `--watch` or a file filter are passed to Vitest.
- `muspellheim check-types [options]` checks the types with
  `tsc --build tsconfig.json`.

### Configuration

Without an own configuration file, the default configuration is used for ESLint,
Stylelint, Prettier and Vitest. Create `tsconfig.json`:

```json
{
  "extends": "@muspellheim/scripts/tsconfig/node.json",
  "include": ["src", "test"]
}
```

Provided TypeScript configurations:

- `@muspellheim/scripts/tsconfig/node.json` with the types of Node.js
- `@muspellheim/scripts/tsconfig/web.json` with the types of the DOM
- `@muspellheim/scripts/tsconfig/bun.json` with the types of Node.js and Bun
- `@muspellheim/scripts/tsconfig/electron-preload.json` with the types of
  Node.js and the DOM

All configurations include the globals of Vitest. The project does not need to
depend on `@types/node`, `@types/bun` or `vitest`.

An own `types` replaces the types of the configuration. Without an own
dependency on `@types/node`, `@types/bun` or `vitest`, add the globals of this
package instead of `node`, `bun` or `vitest/globals`:

```json
{
  "extends": "@muspellheim/scripts/tsconfig/web.json",
  "compilerOptions": {
    "types": ["@muspellheim/scripts/globals/vitest", "vite/client"]
  },
  "include": ["src"]
}
```

Globals provided by this package:

- `@muspellheim/scripts/globals/node` with the types of Node.js
- `@muspellheim/scripts/globals/bun` with the types of Bun
- `@muspellheim/scripts/globals/vitest` with the globals of Vitest

To customize a configuration, import it from this package and not from the tools
or the configuration packages, so the project does not need to depend on them.

`eslint.config.js`:

```javascript
import {
  base,
  defineConfig,
  react,
  vitest,
  web,
} from "@muspellheim/scripts/eslint";

export default defineConfig([
  base({ tsconfigRootDir: import.meta.dirname }),
  web,
  react,
  vitest,
]);
```

The default configuration of ESLint declares the globals of Node.js, because
JavaScript files in a TypeScript project like the configurations of the tools
usually run in Node.js. An own configuration declares the globals with `node`,
`web` or both.

`stylelint.config.js`:

```javascript
import { base } from "@muspellheim/scripts/stylelint";

export default {
  ...base,
  rules: { "selector-class-pattern": null },
};
```

`prettier.config.js`:

```javascript
import { base } from "@muspellheim/scripts/prettier";

export default { ...base, semi: false };
```

`vitest.config.js`:

```javascript
import { defineConfig, mergeConfig, web } from "@muspellheim/scripts/vitest";

export default mergeConfig(web, defineConfig({ test: { setupFiles: [] } }));
```

### Sheriff

`muspellheim lint` checks the module boundaries with
[Sheriff](https://sheriff.softarc.io) if the project contains
`sheriff.config.ts`. Import the configuration from this package:

```typescript
import { base, type SheriffConfig } from "@muspellheim/scripts/sheriff";

export const config: SheriffConfig = {
  ...base,
  entryPoints: { main: "src/main.ts" },
};
```

Provided configurations:

- `base` for the layers in `src/`
- `components` for components in `src/` with their own layers

The module also exports `anyTag`, `noDependencies` and `sameTag` for own
dependency rules.

Sheriff searches `sheriff.config.ts` beside the `tsconfig.json` nearest to an
entry point. It only resolves a relative `extends` of the `tsconfig.json` and
not one of a package like `@muspellheim/scripts/tsconfig/node.json`. Use a
`tsconfig.json` with references instead, and extend the configuration of this
package in the referenced configurations:

```json
{
  "files": [],
  "references": [{ "path": "./tsconfig.app.json" }]
}
```

An own ESLint configuration adds the rules of Sheriff with `sheriff`:

```javascript
import { base, defineConfig, sheriff } from "@muspellheim/scripts/eslint";

export default defineConfig([
  base({ tsconfigRootDir: import.meta.dirname }),
  sheriff,
]);
```

### Monorepo

In a monorepo, each package depends on this package and adds the scripts to its
`package.json`. The root also depends on this package if it contains
configurations importing from it:

```json
{
  "private": true,
  "workspaces": ["packages/*"],
  "devDependencies": {
    "@muspellheim/scripts": "^0.5.0"
  }
}
```

ESLint, Stylelint and Prettier search their configuration from each file
upwards. A configuration in the root applies to all packages, so it does not
need to be duplicated:

```text
eslint.config.js
prettier.config.js
stylelint.config.js
packages/
  app/
    package.json
    tsconfig.json
  lib/
    package.json
    tsconfig.json
```

A package can still have its own configuration, it replaces the configuration of
the root for the files of the package. The default ignores of the configurations
apply in each package, for example `build/`, `coverage/` and `dist/`.

Vitest and TypeScript only use the configuration in the directory of the
package:

- Vitest uses the `vitest.config.js` of the package or the default
  configuration. A configuration in the root is not used.
- TypeScript needs a `tsconfig.json` in each package. To share it, create
  `tsconfig.base.json` in the root:

  ```json
  {
    "extends": "@muspellheim/scripts/tsconfig/node.json"
  }
  ```

  And extend it in `tsconfig.json` of each package:

  ```json
  {
    "extends": "../../tsconfig.base.json",
    "include": ["src", "test"]
  }
  ```

If the root contains own scripts and each package has its own configuration,
ignore the packages in the configuration of the root, so they are not linted
twice:

```javascript
import {
  base,
  defineConfig,
  globalIgnores,
  node,
} from "@muspellheim/scripts/eslint";

export default defineConfig([
  globalIgnores(["packages/**"]),
  base({ tsconfigRootDir: import.meta.dirname }),
  node,
]);
```

### Tests

The configurations of Vitest enable the globals. Tests use `describe`, `it`,
`expect` and `vi` without importing `vitest`:

```typescript
import { greet } from "./greeting.ts";

const now = vi.hoisted(() => vi.fn<() => Date>());
vi.mock("./clock.ts", () => ({ now }));

describe("Greeting", () => {
  it("greets with good morning before noon", () => {
    now.mockReturnValue(new Date(2026, 10, 30, 9, 0));

    expect(greet("Alice")).toBe("Good morning, Alice!");
  });
});
```

Do not re-export the API of Vitest from another module. Vitest only hoists
`vi.mock()` and `vi.hoisted()` above the imports if `vi` is imported from
`vitest` or is a global.
