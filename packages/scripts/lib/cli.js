// Copyright (c) 2026 Falko Schumann. MIT license.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @import {
 *   Command,
 *   Context,
 *   RunOptions,
 *   RunResult,
 *   Tool,
 * } from "./types.js"
 */

const STYLE_FILES = "**/*.{css,scss}";

const VITEST_CONFIG_FILES = ["vitest", "vite"].flatMap((name) =>
  ["ts", "mts", "cts", "js", "mjs", "cjs"].map(
    (extension) => `${name}.config.${extension}`,
  ),
);

/** @satisfies {Record<string, Tool>} */
const TOOLS = {
  eslint: {
    packageName: "eslint",
    binName: "eslint",
    async hasConfig(cwd) {
      const { ESLint } = await import("eslint");
      return (await new ESLint({ cwd }).findConfigFile()) != null;
    },
    defaultConfigArgs: () => ["--config", defaultConfig("eslint")],
  },
  prettier: {
    packageName: "prettier",
    binName: "prettier",
    async hasConfig(cwd) {
      const prettier = await import("prettier");
      return (await prettier.resolveConfigFile(fileInDir(cwd))) != null;
    },
    defaultConfigArgs: () => ["--config", defaultConfig("prettier")],
  },
  stylelint: {
    packageName: "stylelint",
    binName: "stylelint",
    async hasConfig(cwd) {
      const { default: stylelint } = await import("stylelint");
      try {
        await stylelint.resolveConfig(fileInDir(cwd), { cwd });
        return true;
      } catch (error) {
        // Stylelint throws instead of returning nothing.
        if (
          error instanceof Error &&
          error.message.startsWith("No configuration provided")
        ) {
          return false;
        }
        throw error;
      }
    },
    defaultConfigArgs: (cwd) => [
      "--config",
      defaultConfig("stylelint"),
      // Resolve relative paths like ignored files from the project.
      "--config-basedir",
      cwd,
    ],
  },
  typescript: {
    packageName: "typescript",
    binName: "tsc",
  },
  vitest: {
    packageName: "vitest",
    binName: "vitest",
    // Vitest only looks for a configuration in the root of the project.
    async hasConfig(cwd, args) {
      return (
        args.some((arg) => arg === "--config" || arg === "-c") ||
        VITEST_CONFIG_FILES.some((file) => existsSync(path.join(cwd, file)))
      );
    },
    defaultConfigArgs: (cwd) => [
      "--config",
      defaultConfig("vitest"),
      "--root",
      cwd,
    ],
  },
};

/** @type {Record<string, Command>} */
const COMMANDS = {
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
      const eslintStatus = await runTool(
        TOOLS.eslint,
        [".", ...fixArgs],
        context,
      );
      const stylelintStatus = await runTool(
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
Without an own configuration the default configuration is used.`;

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
  if (unknown.length > 0) {
    print(
      `Unknown options for ${command}: ${unknown.join(" ")}\n\n${USAGE}`,
      context,
    );
    return undefined;
  }

  return options.includes("--fix");
}

/**
 * Runs a tool with the default configuration, if the project does not have
 * an own.
 *
 * @param {Tool} tool
 * @param {string[]} args
 * @param {Context} context
 * @returns {Promise<number>} the exit code
 */
async function runTool(tool, args, context) {
  const { defaultConfigArgs } = tool;
  const configArgs =
    defaultConfigArgs != null && !(await hasOwnConfig(tool, args, context.cwd))
      ? defaultConfigArgs(context.cwd)
      : [];
  return execute(tool, [...args, ...configArgs], context);
}

/**
 * @param {Tool} tool
 * @param {string[]} args
 * @param {string} cwd
 */
async function hasOwnConfig(tool, args, cwd) {
  try {
    return (await tool.hasConfig?.(cwd, args)) ?? false;
  } catch {
    // An invalid configuration is still an own configuration. The tool
    // reports the error itself.
    return true;
  }
}

/**
 * Runs the binary of a tool with the current Node.js.
 *
 * The binary is resolved from this package and not from the project, so the
 * project does not need to depend on the tool itself.
 *
 * @param {Tool} tool
 * @param {string[]} args
 * @param {Context} context
 * @returns {number} the exit code
 */
function execute(tool, args, context) {
  const result = spawnSync(process.execPath, [resolveBin(tool), ...args], {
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
 * @param {Tool} tool
 */
function resolveBin({ packageName, binName }) {
  const packageJsonPath = fileURLToPath(
    import.meta.resolve(`${packageName}/package.json`),
  );
  const { bin } = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  // A package with a single binary can declare it as string.
  const binPath = typeof bin === "string" ? bin : bin[binName];
  return path.join(path.dirname(packageJsonPath), binPath);
}

/**
 * Returns the path of the default configuration of a tool.
 *
 * The files are not named like configuration files, so the tools do not
 * find them for the files of this package.
 *
 * @param {string} toolName
 */
function defaultConfig(toolName) {
  return fileURLToPath(new URL(`./${toolName}.default.js`, import.meta.url));
}

/**
 * Returns a path of a file in a directory to start the search for a
 * configuration from. Stylelint and Prettier search a configuration for a
 * file, beginning in the directory of the file.
 *
 * @param {string} dir
 */
function fileInDir(dir) {
  return path.join(dir, "index.js");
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
