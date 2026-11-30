// Copyright (c) 2026 Falko Schumann. MIT license.

// Sets the dependencies between the packages of this repository to the
// current version of each package. Run it after bumping the versions.
//
// Dependencies and peer dependencies get the exact version, so a published
// package requires the versions it was tested with. Development dependencies
// are not installed with a published package and keep their range.
//
// Usage: bun tools/sync-versions.js [root directory]

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const SYNCED_FIELDS = ["dependencies", "peerDependencies"];

const rootDir = path.resolve(process.argv[2] ?? ".");
const packagesDir = path.join(rootDir, "packages");

const packages = readdirSync(packagesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const file = path.join(packagesDir, entry.name, "package.json");
    return { file, json: JSON.parse(readFileSync(file, "utf8")) };
  });

const versions = new Map(packages.map(({ json }) => [json.name, json.version]));

for (const { file, json } of packages) {
  let changed = false;
  for (const field of SYNCED_FIELDS) {
    const dependencies = json[field] ?? {};
    for (const name of Object.keys(dependencies)) {
      const version = versions.get(name);
      if (version != null && dependencies[name] !== version) {
        console.log(
          `${json.name}: ${name} ${dependencies[name]} -> ${version}`,
        );
        dependencies[name] = version;
        changed = true;
      }
    }
  }
  if (changed) {
    writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
  }
}
