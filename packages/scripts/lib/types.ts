// Copyright (c) 2026 Falko Schumann. MIT license.

// Types of the CLI. This file only contains types and is not imported at
// runtime.

export type Stdio = "inherit" | "pipe";

export interface RunOptions {
  /** The directory of the project, defaults to the current working directory. */
  cwd?: string;

  /** The environment of the tools. */
  env?: NodeJS.ProcessEnv;

  /** Whether the output of the tools is passed through or collected. */
  stdio?: Stdio;
}

export interface RunResult {
  /** The exit code, 0 on success. */
  status: number;

  /** The collected output if `stdio` is `"pipe"`. */
  output: string;
}

export interface Context {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdio: Stdio;
  output: string;
}

/**
 * A tool of the project is run with its command line interface in an own
 * process.
 */
export interface Tool {
  /** The name of the tool for messages. */
  name: string;

  /** The package providing the tool. */
  packageName: string;

  /** The binary of the package. */
  binName: string;

  /** Whether a project can do without the tool. */
  optional?: boolean;

  /** Whether the project has a configuration. */
  hasConfig?(cwd: string, args: string[]): boolean;
}

/** A configuration `init` creates. */
export interface InitConfig {
  tool: Tool;

  /** Whether the root of a monorepo does not need the configuration. */
  skipInWorkspaceRoot?: boolean;

  /** A file with the configuration. */
  file?: { name: string; content: string };

  /** A key in `package.json` with the configuration. */
  packageJson?: { key: string; value: unknown };
}

export interface Command {
  synopsis: string;
  description: string;
  run(options: string[], context: Context): Promise<number>;
}
