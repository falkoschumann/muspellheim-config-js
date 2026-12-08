// Copyright (c) 2026 Falko Schumann. MIT license.

import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { run } from "../lib/cli.js";

const PACKAGE_DIR = path.resolve(import.meta.dirname, "..");
const FIXTURE_DIR = path.join(import.meta.dirname, "fixtures", "basic");

/** @type {string} */
let tempDir;

/** @type {string} */
let projectDir;

beforeEach(() => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), "muspellheim-scripts-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("CLI in a monorepo", () => {
  beforeEach(() => {
    writeFileSync(
      path.join(tempDir, "package.json"),
      JSON.stringify({
        private: true,
        type: "module",
        workspaces: ["packages/*"],
      }),
    );
    linkThisPackage(tempDir);
    projectDir = createProject(path.join(tempDir, "packages", "app"));
  });

  it("formats with the Prettier configuration of the root", async () => {
    writeFileSync(
      path.join(tempDir, ".prettierrc"),
      JSON.stringify({ semi: false }),
    );

    const result = await runInProject(["format"]);

    expect(result.status).not.toBe(0);
    expect(result.output).toContain("src/greeting.ts");
  });

  it("lints scripts with the ESLint configuration of the root", async () => {
    writeFileSync(
      path.join(projectDir, "src", "ignored.ts"),
      "export const answer = 42;\n",
    );
    writeFileSync(
      path.join(tempDir, "eslint.config.js"),
      `// Copyright (c) 2026 Falko Schumann. MIT license.

import {
  base,
  defineConfig,
  globalIgnores,
  vitest,
} from "@muspellheim/scripts/eslint";

export default defineConfig([globalIgnores(["**/ignored.ts"]), base(), vitest]);
`,
    );

    const result = await runInProject(["lint"]);

    expect(result.status, result.output).toBe(0);
  });

  it("lints styles with the Stylelint configuration of the root", async () => {
    writeFileSync(
      path.join(projectDir, "src", "long.css"),
      ".long {\n  color: #FFFFFF;\n}\n",
    );
    writeFileSync(
      path.join(tempDir, "stylelint.config.js"),
      `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base } from "@muspellheim/scripts/stylelint";

export default { ...base, rules: { "color-hex-length": null } };
`,
    );

    const result = await runInProject(["lint"]);

    expect(result.status, result.output).toBe(0);
  });
});

describe("CLI installed isolated like Bun in a workspace", () => {
  beforeEach(() => {
    projectDir = path.join(tempDir, "packages", "app");
    cpSync(FIXTURE_DIR, projectDir, { recursive: true });
    linkThisPackageFromStore(projectDir);
  });

  it("runs tests with the TypeScript configuration of this package", async () => {
    const result = await runInProject(["test"]);

    expect(result.status, result.output).toBe(0);
    expect(result.output).toContain("2 passed");
  });
});

describe("CLI", () => {
  beforeEach(() => {
    projectDir = createProject(tempDir);
  });

  it("reports an invalid configuration with the tool", async () => {
    writeFileSync(
      path.join(projectDir, "stylelint.config.js"),
      'throw new Error("Invalid configuration");\n',
    );

    const result = await runInProject(["lint"]);

    expect(result.status).not.toBe(0);
    expect(result.output).toContain("Invalid configuration");
  });

  describe("format", () => {
    it("passes for a formatted project without own configuration", async () => {
      const result = await runInProject(["format"]);

      expect(result.status, result.output).toBe(0);
      expect(result.output).toContain("All matched files use Prettier");
    });

    it("fails if a file is not formatted", async () => {
      writeFileSync(
        path.join(projectDir, "src", "ugly.ts"),
        "export const answer=42\n",
      );

      const result = await runInProject(["format"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("src/ugly.ts");
    });

    it("fixes the formatting with the default configuration", async () => {
      const file = path.join(projectDir, "README.md");
      writeFileSync(
        file,
        "# Fixture\n\nA paragraph\nwith a manual\nline break.\n",
      );

      const result = await runInProject(["format", "--fix"]);

      expect(result.status, result.output).toBe(0);
      // The default configuration wraps prose.
      expect(readFileSync(file, "utf8")).toBe(
        "# Fixture\n\nA paragraph with a manual line break.\n",
      );
    });

    it("uses an own configuration", async () => {
      writeFileSync(
        path.join(projectDir, ".prettierrc"),
        JSON.stringify({ semi: false }),
      );

      const result = await runInProject(["format"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("src/greeting.ts");
    });

    it("uses an own configuration importing from this package", async () => {
      writeFileSync(
        path.join(projectDir, "prettier.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base } from "@muspellheim/scripts/prettier";

export default { ...base, semi: false };
`,
      );

      const result = await runInProject(["format"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("src/greeting.ts");
    });

    it("rejects unknown options", async () => {
      const result = await runInProject(["format", "--unknown"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain("Unknown options for format: --unknown");
    });
  });

  describe("lint", () => {
    it("passes for a project without own configuration", async () => {
      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("fails if a script has a finding", async () => {
      writeFileSync(
        path.join(projectDir, "src", "bad.ts"),
        "export const answer = 42;\n",
      );

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("headers/header-format");
    });

    it("fails if a style has a finding", async () => {
      writeFileSync(
        path.join(projectDir, "src", "bad.css"),
        ".bad { color: #FFFFFF; }\n",
      );

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("color-hex-length");
    });

    it("fails if an SCSS style has a finding", async () => {
      writeFileSync(
        path.join(projectDir, "src", "bad.scss"),
        "$color: #FFFFFF;\n\n.bad {\n  color: $color;\n}\n",
      );

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("src/bad.scss");
      expect(result.output).toContain("color-hex-length");
    });

    it("fails if a CSS style uses SCSS syntax", async () => {
      writeFileSync(
        path.join(projectDir, "src", "bad.css"),
        "// SCSS comment\n.bad {\n  color: #fff;\n}\n",
      );

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("no-invalid-double-slash-comments");
    });

    it("applies the rules of CSS and SCSS to their styles", async () => {
      // CSS expects the url notation for imports, SCSS a string.
      writeFileSync(
        path.join(projectDir, "src", "import.css"),
        '@import url("style.css");\n',
      );
      writeFileSync(
        path.join(projectDir, "src", "import.scss"),
        '@import "theme";\n',
      );

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("rejects unknown options", async () => {
      const result = await runInProject(["lint", "--unknown"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain("Unknown options for lint: --unknown");
    });

    it("uses an own ESLint configuration importing from this package", async () => {
      writeFileSync(
        path.join(projectDir, "eslint.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base, defineConfig, vitest } from "@muspellheim/scripts/eslint";

export default defineConfig([
  base({ fileHeader: "Custom header" }),
  vitest,
]);
`,
      );

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("headers/header-format");
    });

    it("lints React components with the React configuration", async () => {
      writeFileSync(
        path.join(projectDir, "eslint.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base, defineConfig, react, vitest } from "@muspellheim/scripts/eslint";

export default defineConfig([base(), react, vitest]);
`,
      );
      writeFileSync(
        path.join(projectDir, "src", "counter.tsx"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

export function Counter({ visible }: { visible: boolean }) {
  if (visible) {
    useState(0);
  }
  return <p>Counter</p>;
}
`,
      );

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("react-hooks/rules-of-hooks");
    });

    it("declares the globals of Node.js in scripts with the default configuration", async () => {
      writeScript("node.js", "export const cwd = process.cwd();");

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("does not declare the globals of browsers in scripts with the default configuration", async () => {
      writeScript("web.js", "export const title = document.title;");

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("'document' is not defined");
    });

    it("declares the globals of browsers in scripts with the web configuration", async () => {
      writeScript("web.js", "export const title = document.title;");
      writeFileSync(
        path.join(projectDir, "eslint.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base, defineConfig, vitest, web } from "@muspellheim/scripts/eslint";

export default defineConfig([base(), web, vitest]);
`,
      );

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("checks the dependency rules of Sheriff with a configuration importing from this package", async () => {
      writeSheriffConfig();
      writeLayerViolation();

      const result = await runInProject(["lint"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("src/domain/order.ts");
      expect(result.output).toContain("@sheriff-arch/sheriff/dependency-rule");
    });

    it("passes the dependency rules of Sheriff for allowed dependencies", async () => {
      writeSheriffConfig();
      writeFileSync(
        path.join(projectDir, "src", "main.ts"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { greet } from "./greeting.ts";

console.info(greet("Alice"));
`,
      );

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("does not check the dependency rules of Sheriff without its configuration", async () => {
      writeLayerViolation();

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("uses an own Stylelint configuration in package.json", async () => {
      // The configuration does not support SCSS.
      rmSync(path.join(projectDir, "src", "theme.scss"));
      writeFileSync(
        path.join(projectDir, "src", "bad.css"),
        ".bad { color: #FFFFFF; }\n",
      );
      writeFileSync(
        path.join(projectDir, "package.json"),
        JSON.stringify({
          name: "fixture-basic",
          private: true,
          type: "module",
          stylelint: { rules: {} },
        }),
      );

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("fixes findings with an own Stylelint configuration importing from this package", async () => {
      const file = path.join(projectDir, "src", "bad.css");
      writeFileSync(file, ".bad {\n  color: #FFFFFF;\n}\n");
      writeFileSync(
        path.join(projectDir, "stylelint.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

export { base as default } from "@muspellheim/scripts/stylelint";
`,
      );

      const result = await runInProject(["lint", "--fix"]);

      expect(result.status, result.output).toBe(0);
      expect(readFileSync(file, "utf8")).toBe(".bad {\n  color: #FFF;\n}\n");
    });
  });

  describe("test", () => {
    it("runs tests using globals and vi.mock() without importing vitest", async () => {
      const result = await runInProject(["test"]);

      expect(result.status, result.output).toBe(0);
      expect(result.output).toContain("2 passed");
    });

    it("checks coverage", async () => {
      const result = await runInProject(["test", "--coverage"]);

      expect(result.status, result.output).toBe(0);
      expect(result.output).toContain("Coverage report");
    });

    it("fails if a test fails", async () => {
      writeFailingTest();

      const result = await runInProject(["test"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("1 failed");
    });

    it("uses an own configuration importing from this package", async () => {
      writeFailingTest();
      writeFileSync(
        path.join(projectDir, "vitest.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base, defineConfig, mergeConfig } from "@muspellheim/scripts/vitest";

export default mergeConfig(
  base,
  defineConfig({ test: { include: ["src/greeting.test.ts"] } }),
);
`,
      );

      const result = await runInProject(["test"]);

      expect(result.status, result.output).toBe(0);
      expect(result.output).toContain("2 passed");
    });

    it("runs tests in a DOM with the web configuration", async () => {
      writeDomTest();
      writeFileSync(
        path.join(projectDir, "vitest.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

export { web as default } from "@muspellheim/scripts/vitest";
`,
      );

      const result = await runInProject(["test"]);

      expect(result.status, result.output).toBe(0);
      expect(result.output).toContain("3 passed");
    });

    it("checks the coverage thresholds of base with the web configuration", async () => {
      writeFileSync(
        path.join(projectDir, "vitest.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

export { web as default } from "@muspellheim/scripts/vitest";
`,
      );
      writeFileSync(
        path.join(projectDir, "src", "untested.ts"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

export function untested(a: number, b: number): number {
  const sum = a + b;
  const product = a * b;
  const difference = a - b;
  const quotient = a / b;
  return sum + product + difference + quotient;
}
`,
      );
      // Vitest only covers files loaded by a test.
      writeFileSync(
        path.join(projectDir, "src", "untested.test.ts"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { untested } from "./untested.ts";

it("loads the module", () => {
  expect(untested).toBeTypeOf("function");
});
`,
      );

      const result = await runInProject(["test", "--coverage"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("does not meet global threshold");
    });

    it("runs tests without a DOM by default", async () => {
      writeDomTest();

      const result = await runInProject(["test"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("document is not defined");
    });

    it("uses a configuration given as option", async () => {
      writeFailingTest();
      writeFileSync(
        path.join(projectDir, "vitest.custom.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base, defineConfig, mergeConfig } from "@muspellheim/scripts/vitest";

export default mergeConfig(
  base,
  defineConfig({ test: { include: ["src/failing.test.ts"] } }),
);
`,
      );

      const result = await runInProject([
        "test",
        "--config",
        "vitest.custom.js",
      ]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("1 failed");
    });
  });

  describe("check-types", () => {
    it.each([
      ["node", "process.cwd()"],
      ["web", "document.title"],
      ["bun", "Bun.version"],
      ["electron-preload", "`${process.cwd()} ${document.title}`"],
    ])(
      "passes with the configuration %s using its globals",
      async (configuration, expression) => {
        writeTsconfig(configuration);
        writeFileSync(
          path.join(projectDir, "src", "globals.ts"),
          `export const value: string = ${expression};\n`,
        );

        const result = await runInProject(["check-types"]);

        expect(result.status, result.output).toBe(0);
      },
    );

    it("fails with the configuration web using globals of Node.js", async () => {
      writeTsconfig("web");
      writeFileSync(
        path.join(projectDir, "src", "globals.ts"),
        "export const value: string = process.cwd();\n",
      );

      const result = await runInProject(["check-types"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("Cannot find name 'process'");
    });

    it("passes with globals of Node.js and Vitest", async () => {
      const result = await runInProject(["check-types"]);

      expect(result.status, result.output).toBe(0);
    });

    it("fails if a type is wrong", async () => {
      writeFileSync(
        path.join(projectDir, "src", "bad.ts"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

export const answer: number = "42";
`,
      );

      const result = await runInProject(["check-types"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("TS2322");
    });
  });

  it("fails for an unknown command", async () => {
    const result = await runInProject(["unknown"]);

    expect(result.status).toBe(1);
    expect(result.output).toContain("Unknown command: unknown");
  });

  it.each(["help", "--help", "-h"])("prints usage with %s", async (command) => {
    const result = await runInProject([command]);

    expect(result.status).toBe(0);
    expect(result.output).toContain("Usage: muspellheim <command>");
  });

  it("prints usage and fails without a command", async () => {
    const result = await runInProject([]);

    expect(result.status).toBe(1);
    expect(result.output).toContain("Usage: muspellheim <command>");
  });
});

/**
 * Copies the fixture to a directory. The project only depends on this
 * package, like a project installed with a strict package manager.
 *
 * @param {string} dir
 */
function createProject(dir) {
  cpSync(FIXTURE_DIR, dir, { recursive: true });
  linkThisPackage(dir);
  return dir;
}

/**
 * @param {string} dir
 */
function linkThisPackage(dir) {
  const scopeDir = path.join(dir, "node_modules", "@muspellheim");
  mkdirSync(scopeDir, { recursive: true });
  symlinkSync(PACKAGE_DIR, path.join(scopeDir, "scripts"), "dir");
}

/**
 * Links this package like Bun installs it isolated in a workspace: the project
 * links to a copy in a store, and the dependencies of this package are only
 * its siblings in the store, not in the `node_modules` of the project. Vite
 * resolves configurations from the path of the link, not from the store.
 *
 * Only the files for the TypeScript configurations are copied, the tools still
 * run from this package.
 *
 * @param {string} dir
 */
function linkThisPackageFromStore(dir) {
  const storeScopeDir = path.join(
    tempDir,
    "node_modules",
    ".bun",
    "@muspellheim+scripts",
    "node_modules",
    "@muspellheim",
  );
  const storePackageDir = path.join(storeScopeDir, "scripts");
  mkdirSync(storePackageDir, { recursive: true });
  for (const file of ["package.json", "globals", "tsconfig"]) {
    cpSync(path.join(PACKAGE_DIR, file), path.join(storePackageDir, file), {
      recursive: true,
    });
  }
  const scopeDir = path.join(dir, "node_modules", "@muspellheim");
  mkdirSync(scopeDir, { recursive: true });
  symlinkSync(storePackageDir, path.join(scopeDir, "scripts"), "dir");
}

/**
 * Replaces the TypeScript configuration of the project.
 *
 * @param {string} configuration the name of a configuration of this package
 */
function writeTsconfig(configuration) {
  writeFileSync(
    path.join(projectDir, "tsconfig.json"),
    JSON.stringify({
      extends: `@muspellheim/scripts/tsconfig/${configuration}.json`,
      compilerOptions: {
        composite: true,
        tsBuildInfoFile: "./node_modules/.cache/tsconfig.tsbuildinfo",
      },
      include: ["src"],
    }),
  );
}

/**
 * Writes a JavaScript file with a file header to `src/`.
 *
 * @param {string} name
 * @param {string} code
 */
function writeScript(name, code) {
  writeFileSync(
    path.join(projectDir, "src", name),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

${code}
`,
  );
}

/**
 * Writes the configuration of Sheriff and a solution style
 * `tsconfig.json`. Sheriff only resolves a relative `extends`, not one of a
 * package.
 */
function writeSheriffConfig() {
  renameSync(
    path.join(projectDir, "tsconfig.json"),
    path.join(projectDir, "tsconfig.app.json"),
  );
  writeFileSync(
    path.join(projectDir, "tsconfig.json"),
    JSON.stringify({
      files: [],
      references: [{ path: "./tsconfig.app.json" }],
    }),
  );
  writeFileSync(
    path.join(projectDir, "sheriff.config.ts"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

import { base, type SheriffConfig } from "@muspellheim/scripts/sheriff";

export const config: SheriffConfig = {
  ...base,
  entryPoints: { main: "src/main.ts" },
};
`,
  );
}

/**
 * Writes a domain depending on the application, which the dependency rules
 * of the configuration `base` forbid.
 */
function writeLayerViolation() {
  mkdirSync(path.join(projectDir, "src", "application"));
  mkdirSync(path.join(projectDir, "src", "domain"));
  writeFileSync(
    path.join(projectDir, "src", "application", "order_service.ts"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

export const serviceName = "orders";
`,
  );
  writeFileSync(
    path.join(projectDir, "src", "domain", "order.ts"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

import { serviceName } from "../application/order_service.ts";

export const orderSource = serviceName;
`,
  );
  writeFileSync(
    path.join(projectDir, "src", "main.ts"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

import { orderSource } from "./domain/order.ts";

console.info(orderSource);
`,
  );
}

function writeDomTest() {
  writeFileSync(
    path.join(projectDir, "src", "dom.test.ts"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

it("creates an element", () => {
  expect(document.createElement("div").tagName).toBe("DIV");
});
`,
  );
}

function writeFailingTest() {
  writeFileSync(
    path.join(projectDir, "src", "failing.test.ts"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

it("fails", () => {
  expect(1).toBe(2);
});
`,
  );
}

/**
 * @param {string[]} args
 */
function runInProject(args) {
  return run(args, {
    cwd: projectDir,
    env: withoutVitestEnv(process.env),
    stdio: "pipe",
  });
}

/**
 * Removes the environment of this test run, so the nested Vitest does not
 * think it runs inside a worker.
 *
 * @param {NodeJS.ProcessEnv} env
 */
function withoutVitestEnv(env) {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([key]) =>
        !key.startsWith("VITEST") && key !== "NODE_ENV" && key !== "TEST",
    ),
  );
}
