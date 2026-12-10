// Copyright (c) 2026 Falko Schumann. MIT license.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/**
 * @import {
 *   Command,
 *   Context,
 *   InitConfig,
 *   RunOptions,
 *   RunResult,
 *   Tool,
 * } from "./types.js"
 */

const STYLE_FILES = "**/*.{css,scss}";

const SCRIPT_EXTENSIONS = ["js", "mjs", "cjs", "ts", "mts", "cts"];

const ESLINT_CONFIG_FILES = SCRIPT_EXTENSIONS.map(
  (extension) => `eslint.config.${extension}`,
);

const PRETTIER_CONFIG_FILES = [
  ".prettierrc",
  ...["json", "yaml", "yml", "json5", "toml", ...SCRIPT_EXTENSIONS].map(
    (extension) => `.prettierrc.${extension}`,
  ),
  ...SCRIPT_EXTENSIONS.map((extension) => `prettier.config.${extension}`),
];

const STYLELINT_CONFIG_FILES = [
  ".stylelintrc",
  ...["json", "yaml", "yml", "js", "mjs", "cjs"].map(
    (extension) => `.stylelintrc.${extension}`,
  ),
  ...["js", "mjs", "cjs"].map((extension) => `stylelint.config.${extension}`),
];

const VITEST_CONFIG_FILES = ["vitest", "vite"].flatMap((name) =>
  SCRIPT_EXTENSIONS.map((extension) => `${name}.config.${extension}`),
);

// The configurations are found like the tools find them: ESLint, Prettier
// and Stylelint search from the project upwards, Vitest only in the project.

/** @satisfies {Record<string, Tool>} */
const TOOLS = {
  eslint: {
    name: "ESLint",
    packageName: "eslint",
    binName: "eslint",
    hasConfig: (cwd, args) =>
      hasConfigOption(args) || findUp(cwd, hasFile(ESLINT_CONFIG_FILES)),
  },
  prettier: {
    name: "Prettier",
    packageName: "prettier",
    binName: "prettier",
    hasConfig: (cwd, args) =>
      hasConfigOption(args) ||
      findUp(
        cwd,
        (dir) =>
          hasFile(PRETTIER_CONFIG_FILES)(dir) ||
          hasPackageJsonKey(dir, "prettier"),
      ),
  },
  stylelint: {
    name: "Stylelint",
    packageName: "stylelint",
    binName: "stylelint",
    optional: true,
    hasConfig: (cwd, args) =>
      hasConfigOption(args) ||
      findUp(
        cwd,
        (dir) =>
          hasFile(STYLELINT_CONFIG_FILES)(dir) ||
          hasPackageJsonKey(dir, "stylelint"),
      ),
  },
  typescript: {
    name: "TypeScript",
    packageName: "typescript",
    binName: "tsc",
  },
  vitest: {
    name: "Vitest",
    packageName: "vitest",
    binName: "vitest",
    hasConfig: (cwd, args) =>
      hasConfigOption(args) || hasFile(VITEST_CONFIG_FILES)(cwd),
  },
};

const FILE_HEADER = `// Copyright (c) ${new Date().getFullYear()} Falko Schumann. MIT license.`;

/**
 * The configurations `init` creates, if the project does not have them.
 *
 * @type {InitConfig[]}
 */
const INIT_CONFIGS = [
  {
    tool: TOOLS.eslint,
    file: {
      name: "eslint.config.js",
      content: `${FILE_HEADER}

import { recommended } from "@muspellheim/scripts/eslint";

export default recommended({ root: import.meta.dirname });
`,
    },
  },
  {
    tool: TOOLS.prettier,
    packageJson: {
      key: "prettier",
      value: "@muspellheim/scripts/prettier/default",
    },
  },
  {
    tool: TOOLS.stylelint,
    // Not with `extends` in package.json: Stylelint resolves the ignored
    // files of an extended configuration from its package, not from the
    // project.
    file: {
      name: "stylelint.config.js",
      content: `${FILE_HEADER}

export { default } from "@muspellheim/scripts/stylelint/default";
`,
    },
  },
  {
    tool: TOOLS.vitest,
    // The root of a monorepo has no tests, each package has its own
    // configuration.
    skipInWorkspaceRoot: true,
    file: {
      name: "vitest.config.js",
      content: `${FILE_HEADER}

export { default } from "@muspellheim/scripts/vitest/default";
`,
    },
  },
];

/** @type {Record<string, Command>} */
const COMMANDS = {
  init: {
    synopsis: "init",
    description: "Create missing configurations and list missing tools",
    async run(options, context) {
      if (!checkNoOptions("init", options, context)) {
        return 1;
      }

      return init(context);
    },
  },
  format: {
    synopsis: "format [--fix]",
    description: "Check or fix the formatting with Prettier",
    async run(options, context) {
      const fix = parseFixOption("format", options, context);
      if (fix == null) {
        return 1;
      }

      return runTool(
        TOOLS.prettier,
        [fix ? "--write" : "--check", "."],
        context,
      );
    },
  },
  lint: {
    synopsis: "lint [--fix]",
    description: "Lint scripts with ESLint and styles with Stylelint",
    async run(options, context) {
      const fix = parseFixOption("lint", options, context);
      if (fix == null) {
        return 1;
      }

      const fixArgs = fix ? ["--fix"] : [];
      // Run both linters to report all findings at once.
      const eslintStatus = runTool(TOOLS.eslint, [".", ...fixArgs], context);
      const stylelintStatus = runTool(
        TOOLS.stylelint,
        [STYLE_FILES, "--allow-empty-input", ...fixArgs],
        context,
      );
      return eslintStatus !== 0 ? eslintStatus : stylelintStatus;
    },
  },
  test: {
    synopsis: "test [--coverage] [--watch]",
    description: "Run tests with Vitest",
    async run(options, context) {
      const args = options.includes("--watch") ? options : ["run", ...options];
      return runTool(TOOLS.vitest, args, context);
    },
  },
  "check-types": {
    synopsis: "check-types",
    description: "Check types with TypeScript",
    async run(options, context) {
      return runTool(
        TOOLS.typescript,
        ["--build", "tsconfig.json", ...options],
        context,
      );
    },
  },
};

const HELP_OPTIONS = ["help", "--help", "-h"];

const USAGE = `Usage: muspellheim <command> [options]

Commands:
${Object.values(COMMANDS)
  .map(({ synopsis, description }) => `  ${synopsis.padEnd(29)}${description}`)
  .join("\n")}

Options of test and check-types are passed to Vitest and TypeScript.
The project depends on the tools and has their configurations.`;

/**
 * Runs a command of the build system.
 *
 * @param {string[]} args the command and its options
 * @param {RunOptions} [options]
 * @returns {Promise<RunResult>}
 */
export async function run(
  args,
  { cwd = process.cwd(), env = process.env, stdio = "inherit" } = {},
) {
  /** @type {Context} */
  const context = { cwd, env, stdio, output: "" };
  const [name, ...options] = args;
  const status = await runCommand(name, options, context);
  return { status, output: context.output };
}

/**
 * @param {string | undefined} name
 * @param {string[]} options
 * @param {Context} context
 * @returns {Promise<number>}
 */
async function runCommand(name, options, context) {
  if (name == null) {
    print(USAGE, context);
    return 1;
  }

  if (HELP_OPTIONS.includes(name)) {
    print(USAGE, context);
    return 0;
  }

  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (command == null) {
    print(`Unknown command: ${name}\n\n${USAGE}`, context);
    return 1;
  }

  return command.run(options, context);
}

/**
 * @param {string} command
 * @param {string[]} options
 * @param {Context} context
 * @returns {boolean} whether there are no options
 */
function checkNoOptions(command, options, context) {
  if (options.length > 0) {
    print(
      `Unknown options for ${command}: ${options.join(" ")}\n\n${USAGE}`,
      context,
    );
    return false;
  }

  return true;
}

/**
 * Parses the options of a command that only knows `--fix`.
 *
 * @param {string} command
 * @param {string[]} options
 * @param {Context} context
 * @returns {boolean | undefined} whether to fix, `undefined` for unknown
 *   options
 */
function parseFixOption(command, options, context) {
  const unknown = options.filter((option) => option !== "--fix");
  if (!checkNoOptions(command, unknown, context)) {
    return undefined;
  }

  return options.includes("--fix");
}

/**
 * Creates the missing configurations of the project and lists the tools the
 * project does not depend on. Existing configurations are not changed.
 *
 * @param {Context} context
 * @returns {number} the exit code
 */
function init(context) {
  const { cwd } = context;
  const packageJsonPath = path.join(cwd, "package.json");
  if (!existsSync(packageJsonPath)) {
    print(`No package.json found in ${cwd}.`, context);
    return 1;
  }

  /** @type {Record<string, unknown>} */
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  const isWorkspaceRoot = packageJson["workspaces"] != null;
  let packageJsonChanged = false;
  for (const config of INIT_CONFIGS) {
    if (
      (config.skipInWorkspaceRoot && isWorkspaceRoot) ||
      config.tool.hasConfig?.(cwd, [])
    ) {
      continue;
    }

    if (config.file != null) {
      writeFileSync(path.join(cwd, config.file.name), config.file.content);
      print(`Created ${config.file.name}`, context);
    }
    if (config.packageJson != null) {
      packageJson[config.packageJson.key] = config.packageJson.value;
      packageJsonChanged = true;
      print(`Added ${config.packageJson.key} to package.json`, context);
    }
  }
  if (packageJsonChanged) {
    writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
  }

  const missing = missingPeerDependencies(cwd);
  if (missing.length > 0) {
    print(
      `Add the missing tools to the project:\n\n  ${addDevCommand(context.env)} ${missing.join(" ")}`,
      context,
    );
  }
  return 0;
}

/**
 * Returns the peer dependencies of this package the project does not
 * resolve, with their version range.
 *
 * @param {string} cwd
 */
function missingPeerDependencies(cwd) {
  /** @type {{ peerDependencies: Record<string, string> }} */
  const { peerDependencies } = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  return Object.entries(peerDependencies)
    .filter(([name]) => resolvePackageJson(name, cwd) == null)
    .map(([name, range]) => `${name}@${range}`);
}

/**
 * Returns the command to add development dependencies with the package
 * manager running this script.
 *
 * @param {NodeJS.ProcessEnv} env
 */
function addDevCommand(env) {
  const userAgent = env["npm_config_user_agent"] ?? "";
  if (userAgent.startsWith("bun")) {
    return "bun add --dev";
  }
  if (userAgent.startsWith("pnpm")) {
    return "pnpm add --save-dev";
  }
  if (userAgent.startsWith("yarn")) {
    return "yarn add --dev";
  }
  return "npm install --save-dev";
}

/**
 * Runs a tool of the project.
 *
 * The tool and its configuration are resolved from the project like an IDE
 * does, so the command line and the IDE use the same tool and configuration.
 *
 * @param {Tool} tool
 * @param {string[]} args
 * @param {Context} context
 * @returns {number} the exit code
 */
function runTool(tool, args, context) {
  const bin = resolveBin(tool, context.cwd);
  if (bin == null) {
    if (tool.optional) {
      print(`Skip ${tool.name}, it is not installed.`, context);
      return 0;
    }

    print(
      `${tool.name} is not installed. Run "muspellheim init" to list the missing tools.`,
      context,
    );
    return 1;
  }

  if (tool.hasConfig != null && !tool.hasConfig(context.cwd, args)) {
    print(
      `No configuration of ${tool.name} found. Run "muspellheim init" to create it.`,
      context,
    );
    return 1;
  }

  return execute(bin, args, context);
}

/**
 * Runs a binary with the current Node.js.
 *
 * @param {string} bin
 * @param {string[]} args
 * @param {Context} context
 * @returns {number} the exit code
 */
function execute(bin, args, context) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: context.cwd,
    env: context.env,
    stdio: context.stdio,
    encoding: "utf8",
  });
  if (result.error) {
    throw result.error;
  }
  if (context.stdio === "pipe") {
    context.output += result.stdout + result.stderr;
  }
  // The status is null if the tool was killed by a signal.
  return result.status ?? 1;
}

/**
 * Returns the path of the binary of a tool the project resolves.
 *
 * @param {Tool} tool
 * @param {string} cwd
 * @returns {string | undefined}
 */
function resolveBin({ packageName, binName }, cwd) {
  const packageJsonPath = resolvePackageJson(packageName, cwd);
  if (packageJsonPath == null) {
    return undefined;
  }

  const { bin } = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  // A package with a single binary can declare it as string.
  const binPath = typeof bin === "string" ? bin : bin[binName];
  return path.join(path.dirname(packageJsonPath), binPath);
}

/**
 * Returns the path of the `package.json` of a package the project resolves.
 *
 * @param {string} packageName
 * @param {string} cwd
 * @returns {string | undefined}
 */
function resolvePackageJson(packageName, cwd) {
  const require = createRequire(path.join(cwd, "package.json"));
  try {
    return require.resolve(`${packageName}/package.json`);
  } catch {
    return undefined;
  }
}

/**
 * @param {string[]} args
 */
function hasConfigOption(args) {
  return args.some((arg) => arg === "--config" || arg === "-c");
}

/**
 * @param {string} dir the directory to start from
 * @param {(dir: string) => boolean} predicate
 * @returns {boolean} whether the directory or a parent matches
 */
function findUp(dir, predicate) {
  let current = path.resolve(dir);
  for (;;) {
    if (predicate(current)) {
      return true;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      return false;
    }
    current = parent;
  }
}

/**
 * @param {string[]} files
 * @returns {(dir: string) => boolean}
 */
function hasFile(files) {
  return (dir) => files.some((file) => existsSync(path.join(dir, file)));
}

/**
 * @param {string} dir
 * @param {string} key
 */
function hasPackageJsonKey(dir, key) {
  const file = path.join(dir, "package.json");
  if (!existsSync(file)) {
    return false;
  }

  try {
    return Object.hasOwn(JSON.parse(readFileSync(file, "utf8")), key);
  } catch {
    // An invalid package.json is not a configuration.
    return false;
  }
}

/**
 * @param {string} message
 * @param {Context} context
 */
function print(message, context) {
  if (context.stdio === "pipe") {
    context.output += `${message}\n`;
  } else {
    console.error(message);
  }
}
