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
 * A tool is run with its command line interface in an own process. Its
 * configuration is found with its API, like the tool itself does.
 */
export interface Tool {
  /** The package providing the tool. */
  packageName: string;

  /** The binary of the package. */
  binName: string;

  /** Whether the project has an own configuration. */
  hasConfig?(cwd: string, args: string[]): Promise<boolean>;

  /** The arguments to use the default configuration of this package. */
  defaultConfigArgs?(cwd: string): string[];
}

export interface Command {
  synopsis: string;
  description: string;
  run(options: string[], context: Context): Promise<number>;
}
