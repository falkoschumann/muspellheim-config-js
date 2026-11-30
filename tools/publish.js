// Copyright (c) 2026 Falko Schumann. MIT license.

// Publishes the packages of this repository to npm.
//
// A version that is already published is skipped, so an aborted release can
// be run again. Packages are published after the packages they depend on, so
// a published package never requires a version that is not published yet.
//
// Usage: bun tools/publish.js [--dry-run]

import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * @typedef {object} Package
 * @property {string} dir
 * @property {string} name
 * @property {string} version
 * @property {string[]} dependencies the names of all dependencies
 */

const dryRun = process.argv.includes("--dry-run");
const packagesDir = path.resolve("packages");

const packages = sortByDependencies(readPackages(packagesDir));
for (const { dir, name, version } of packages) {
  if (isPublished(name, version)) {
    console.log(`Skip ${name}@${version}, it is already published.`);
    continue;
  }

  console.log(`Publish ${name}@${version}.`);
  const args = ["publish", "--access", "public"];
  if (dryRun) {
    args.push("--dry-run");
  }
  const result = spawnSync("npm", args, { cwd: dir, stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

/**
 * @param {string} dir
 * @returns {Package[]}
 */
function readPackages(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const packageDir = path.join(dir, entry.name);
      const json = JSON.parse(
        readFileSync(path.join(packageDir, "package.json"), "utf8"),
      );
      return {
        dir: packageDir,
        name: json.name,
        version: json.version,
        dependencies: Object.keys({
          ...json.dependencies,
          ...json.peerDependencies,
        }),
      };
    });
}

/**
 * Sorts the packages, so each package comes after the packages of this
 * repository it depends on.
 *
 * @param {Package[]} packages
 * @returns {Package[]}
 */
function sortByDependencies(packages) {
  const byName = new Map(packages.map((it) => [it.name, it]));
  /** @type {Package[]} */
  const sorted = [];
  const visited = new Set();

  /** @param {Package} it */
  function visit(it) {
    if (visited.has(it.name)) {
      return;
    }

    visited.add(it.name);
    for (const name of it.dependencies) {
      const dependency = byName.get(name);
      if (dependency != null) {
        visit(dependency);
      }
    }
    sorted.push(it);
  }

  packages.forEach(visit);
  return sorted;
}

/**
 * @param {string} name
 * @param {string} version
 */
function isPublished(name, version) {
  const result = spawnSync("npm", ["view", `${name}@${version}`, "version"], {
    encoding: "utf8",
  });
  // npm prints nothing if the package exists, but not the version.
  return result.status === 0 && result.stdout.trim() === version;
}
