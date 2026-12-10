// Copyright (c) 2026 Falko Schumann. MIT license.

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { run } from "../lib/cli.js";

const PACKAGE_DIR = path.resolve(import.meta.dirname, "..");
const FIXTURE_DIR = path.join(import.meta.dirname, "fixtures", "basic");

/** @type {Record<string, string>} */
const PEER_DEPENDENCIES = JSON.parse(
  readFileSync(path.join(PACKAGE_DIR, "package.json"), "utf8"),
).peerDependencies;

const TOOLS = Object.keys(PEER_DEPENDENCIES);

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
    // The package finds the tools in the root, like a package manager
    // hoisting the dependencies.
    linkThisPackage(tempDir);
    linkTools(tempDir);
    projectDir = path.join(tempDir, "packages", "app");
    cpSync(FIXTURE_DIR, projectDir, { recursive: true });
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
} from "@muspellheim/scripts/eslint";

export default defineConfig([globalIgnores(["**/ignored.ts"]), base()]);
`,
    );
    writeRootStylelintConfig();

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
    writeRootEslintConfig();

    const result = await runInProject(["lint"]);

    expect(result.status, result.output).toBe(0);
  });

  it("ignores generated files with the recommended configurations of the root", async () => {
    writeRootEslintConfig();
    writeRootStylelintConfig();
    writeGeneratedFiles(projectDir);

    const result = await runInProject(["lint"]);

    expect(result.status, result.output).toBe(0);
  });

  it("creates in a package only the configurations missing in the root", async () => {
    writeRootEslintConfig();
    writeRootStylelintConfig();

    const result = await runInProject(["init"]);

    expect(result.status, result.output).toBe(0);
    expect(existsSync(path.join(projectDir, "eslint.config.js"))).toBe(false);
    expect(existsSync(path.join(projectDir, "vitest.config.js"))).toBe(true);
    expect(readPackageJson()).toEqual({
      name: "fixture-basic",
      private: true,
      type: "module",
      prettier: "@muspellheim/scripts/prettier/default",
    });
  });

  it("creates no Vitest configuration in the root", async () => {
    const result = await run(["init"], {
      cwd: tempDir,
      env: withoutVitestEnv(process.env),
      stdio: "pipe",
    });

    expect(result.status, result.output).toBe(0);
    expect(existsSync(path.join(tempDir, "eslint.config.js"))).toBe(true);
    expect(existsSync(path.join(tempDir, "vitest.config.js"))).toBe(false);
  });
});

describe("CLI installed isolated like Bun in a workspace", () => {
  beforeEach(async () => {
    projectDir = path.join(tempDir, "packages", "app");
    cpSync(FIXTURE_DIR, projectDir, { recursive: true });
    linkThisPackageFromStore(projectDir);
    linkTools(projectDir);
    await initProject();
  });

  it("runs tests with the configurations of this package", async () => {
    const result = await runInProject(["test"]);

    expect(result.status, result.output).toBe(0);
    expect(result.output).toContain("2 passed");
  });
});

describe("CLI", () => {
  beforeEach(async () => {
    projectDir = tempDir;
    cpSync(FIXTURE_DIR, projectDir, { recursive: true });
    linkThisPackage(projectDir);
    linkTools(projectDir);
    await initProject();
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

  it("fails if a tool is not installed", async () => {
    rmSync(path.join(projectDir, "node_modules", "vitest"));

    const result = await runInProject(["test"]);

    expect(result.status).toBe(1);
    expect(result.output).toContain(
      'Vitest is not installed. Run "muspellheim init" to list the missing tools.',
    );
  });

  describe("init", () => {
    it("creates the configurations of a project", async () => {
      // The configurations of the project were created by init.
      expect(readPackageJson()).toEqual({
        name: "fixture-basic",
        private: true,
        type: "module",
        prettier: "@muspellheim/scripts/prettier/default",
      });
      expect(readProjectFile("eslint.config.js")).toContain(
        "export default recommended({ root: import.meta.dirname });",
      );
      expect(readProjectFile("stylelint.config.js")).toContain(
        'export { default } from "@muspellheim/scripts/stylelint/default";',
      );
      expect(readProjectFile("vitest.config.js")).toContain(
        'export { default } from "@muspellheim/scripts/vitest/default";',
      );
    });

    it("keeps existing configurations", async () => {
      const eslintConfig = "// Own configuration\n";
      writeFileSync(path.join(projectDir, "eslint.config.js"), eslintConfig);
      updatePackageJson((json) => (json["prettier"] = { semi: false }));

      const result = await runInProject(["init"]);

      expect(result.status, result.output).toBe(0);
      expect(readProjectFile("eslint.config.js")).toBe(eslintConfig);
      expect(readPackageJson()["prettier"]).toEqual({ semi: false });
    });

    it("lists the missing tools with the package manager", async () => {
      rmSync(path.join(projectDir, "node_modules"), { recursive: true });
      linkThisPackage(projectDir);
      linkTools(projectDir, ["prettier", "typescript"]);

      const result = await runInProject(["init"], {
        npm_config_user_agent: "pnpm/10.0.0 npm/? node/v24.0.0",
      });

      expect(result.status, result.output).toBe(0);
      expect(result.output).toContain(
        `pnpm add --save-dev ${["@vitest/coverage-v8", "eslint", "stylelint", "vitest"].map((name) => `${name}@${PEER_DEPENDENCIES[name]}`).join(" ")}`,
      );
    });

    it("lists no tools if the project has all", async () => {
      const result = await runInProject(["init"]);

      expect(result.status, result.output).toBe(0);
      expect(result.output).not.toContain("missing tools");
    });

    it("fails without package.json", async () => {
      rmSync(path.join(projectDir, "package.json"));

      const result = await runInProject(["init"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain("No package.json found");
    });

    it("rejects unknown options", async () => {
      const result = await runInProject(["init", "--unknown"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain("Unknown options for init: --unknown");
    });
  });

  describe("format", () => {
    it("passes for a formatted project", async () => {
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

    it("fixes the formatting with the recommended configuration", async () => {
      const file = path.join(projectDir, "README.md");
      writeFileSync(
        file,
        "# Fixture\n\nA paragraph\nwith a manual\nline break.\n",
      );

      const result = await runInProject(["format", "--fix"]);

      expect(result.status, result.output).toBe(0);
      // The recommended configuration wraps prose.
      expect(readFileSync(file, "utf8")).toBe(
        "# Fixture\n\nA paragraph with a manual line break.\n",
      );
    });

    it("uses a configuration in package.json", async () => {
      updatePackageJson((json) => (json["prettier"] = { semi: false }));

      const result = await runInProject(["format"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("src/greeting.ts");
    });

    it("uses a configuration file importing from this package", async () => {
      updatePackageJson((json) => delete json["prettier"]);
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

    it("fails without a configuration", async () => {
      updatePackageJson((json) => delete json["prettier"]);

      const result = await runInProject(["format"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain(
        'No configuration of Prettier found. Run "muspellheim init" to create it.',
      );
    });

    it("rejects unknown options", async () => {
      const result = await runInProject(["format", "--unknown"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain("Unknown options for format: --unknown");
    });
  });

  describe("lint", () => {
    it("passes for a project with the recommended configurations", async () => {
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

    it("fails without a configuration of ESLint", async () => {
      rmSync(path.join(projectDir, "eslint.config.js"));

      const result = await runInProject(["lint"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain(
        'No configuration of ESLint found. Run "muspellheim init" to create it.',
      );
    });

    it("fails without a configuration of Stylelint", async () => {
      rmSync(path.join(projectDir, "stylelint.config.js"));

      const result = await runInProject(["lint"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain(
        'No configuration of Stylelint found. Run "muspellheim init" to create it.',
      );
    });

    it("ignores generated files with the recommended configurations", async () => {
      writeGeneratedFiles(projectDir);

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("skips Stylelint if it is not installed", async () => {
      rmSync(path.join(projectDir, "node_modules", "stylelint"));
      writeFileSync(
        path.join(projectDir, "src", "bad.css"),
        ".bad { color: #FFFFFF; }\n",
      );

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
      expect(result.output).toContain("Skip Stylelint, it is not installed.");
    });

    it("requires the file header of the recommended configuration", async () => {
      writeFileSync(
        path.join(projectDir, "eslint.config.js"),
        `// Copyright (c) 2026 Falko Schumann. MIT license.

import { recommended } from "@muspellheim/scripts/eslint";

export default recommended({
  root: import.meta.dirname,
  fileHeader: "Custom header",
});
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

import { base, defineConfig, react } from "@muspellheim/scripts/eslint";

export default defineConfig([base(), react]);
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

    it("declares the globals of Node.js in scripts with the recommended configuration", async () => {
      writeScript("node.js", "export const cwd = process.cwd();");

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("does not declare the globals of browsers in scripts with the recommended configuration", async () => {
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

import { base, defineConfig, web } from "@muspellheim/scripts/eslint";

export default defineConfig([base(), web]);
`,
      );

      const result = await runInProject(["lint"]);

      expect(result.status, result.output).toBe(0);
    });

    it("checks the dependency rules of Sheriff with the recommended configuration", async () => {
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
      rmSync(path.join(projectDir, "stylelint.config.js"));
      updatePackageJson((json) => (json["stylelint"] = { rules: {} }));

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
    it("runs tests with vi.mock() hoisted above the imports", async () => {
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

    it("fails without a configuration", async () => {
      rmSync(path.join(projectDir, "vitest.config.js"));

      const result = await runInProject(["test"]);

      expect(result.status).toBe(1);
      expect(result.output).toContain(
        'No configuration of Vitest found. Run "muspellheim init" to create it.',
      );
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

import { expect, it } from "vitest";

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

    it("runs tests without a DOM with the recommended configuration", async () => {
      writeDomTest();

      const result = await runInProject(["test"]);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain("document is not defined");
    });

    it("uses a configuration given as option", async () => {
      writeFailingTest();
      rmSync(path.join(projectDir, "vitest.config.js"));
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

    it("passes with tests importing Vitest", async () => {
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
 * Creates the configurations of the project with `init`.
 */
async function initProject() {
  const result = await runInProject(["init"]);
  expect(result.status, result.output).toBe(0);
}

/**
 * @param {string} dir
 */
function linkThisPackage(dir) {
  linkPackage(
    path.join(dir, "node_modules"),
    "@muspellheim/scripts",
    PACKAGE_DIR,
  );
}

/**
 * Links the tools like a project depending on them.
 *
 * @param {string} dir
 * @param {string[]} [tools]
 */
function linkTools(dir, tools = TOOLS) {
  for (const name of tools) {
    linkPackage(path.join(dir, "node_modules"), name, resolvePackageDir(name));
  }
}

/**
 * Links this package like Bun installs it isolated in a workspace: the project
 * links to a copy in a store, and the dependencies of this package are only
 * its siblings in the store, not in the `node_modules` of the project. Vite
 * resolves configurations from the path of the link, not from the store.
 *
 * @param {string} dir
 */
function linkThisPackageFromStore(dir) {
  const storeModulesDir = path.join(
    tempDir,
    "node_modules",
    ".bun",
    "@muspellheim+scripts",
    "node_modules",
  );
  const storePackageDir = path.join(storeModulesDir, "@muspellheim", "scripts");
  mkdirSync(storePackageDir, { recursive: true });
  for (const file of ["package.json", "globals", "lib", "tsconfig"]) {
    cpSync(path.join(PACKAGE_DIR, file), path.join(storePackageDir, file), {
      recursive: true,
    });
  }
  const { dependencies } = JSON.parse(
    readFileSync(path.join(PACKAGE_DIR, "package.json"), "utf8"),
  );
  // Bun links the peer dependencies to the versions of the project.
  for (const name of [...Object.keys(dependencies), ...TOOLS]) {
    linkPackage(storeModulesDir, name, resolvePackageDir(name));
  }
  linkPackage(
    path.join(dir, "node_modules"),
    "@muspellheim/scripts",
    storePackageDir,
  );
}

/**
 * @param {string} nodeModulesDir
 * @param {string} name
 * @param {string} target
 */
function linkPackage(nodeModulesDir, name, target) {
  const link = path.join(nodeModulesDir, name);
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(target, link, "dir");
}

/**
 * Returns the directory of a dependency of this package.
 *
 * @param {string} name
 */
function resolvePackageDir(name) {
  return realpathSync(path.join(PACKAGE_DIR, "node_modules", name));
}

/**
 * @returns {Record<string, unknown>}
 */
function readPackageJson() {
  return JSON.parse(readProjectFile("package.json"));
}

/**
 * @param {(json: Record<string, unknown>) => void} update
 */
function updatePackageJson(update) {
  const json = readPackageJson();
  update(json);
  writeFileSync(
    path.join(projectDir, "package.json"),
    `${JSON.stringify(json, null, 2)}\n`,
  );
}

/**
 * @param {string} file
 */
function readProjectFile(file) {
  return readFileSync(path.join(projectDir, file), "utf8");
}

function writeRootEslintConfig() {
  writeFileSync(
    path.join(tempDir, "eslint.config.js"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

import { recommended } from "@muspellheim/scripts/eslint";

export default recommended({ root: import.meta.dirname });
`,
  );
}

function writeRootStylelintConfig() {
  writeFileSync(
    path.join(tempDir, "stylelint.config.js"),
    `// Copyright (c) 2026 Falko Schumann. MIT license.

export { default } from "@muspellheim/scripts/stylelint/default";
`,
  );
}

/**
 * Writes files with findings to directories of generated files like a
 * coverage report.
 *
 * @param {string} dir
 */
function writeGeneratedFiles(dir) {
  for (const generatedDir of ["build", "coverage", "dist"]) {
    mkdirSync(path.join(dir, generatedDir));
    writeFileSync(
      path.join(dir, generatedDir, "bad.css"),
      ".bad { color: #FFFFFF; }\n",
    );
    writeFileSync(
      path.join(dir, generatedDir, "bad.js"),
      "export const answer = 42;\n",
    );
  }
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

import { expect, it } from "vitest";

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

import { expect, it } from "vitest";

it("fails", () => {
  expect(1).toBe(2);
});
`,
  );
}

/**
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} [env] additional environment variables
 */
function runInProject(args, env = {}) {
  return run(args, {
    cwd: projectDir,
    env: { ...withoutVitestEnv(process.env), ...env },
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
