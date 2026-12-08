// Copyright (c) 2026 Falko Schumann. MIT license.

// Sheriff transpiles `sheriff.config.ts` to CommonJS and requires its imports,
// so `sheriff.cjs` provides the same exports for `require`.

/**
 * @typedef {import("@sheriff-arch/sheriff-core").SheriffConfig} SheriffConfig
 */

export * from "@muspellheim/sheriff-config";
export { anyTag, noDependencies, sameTag } from "@sheriff-arch/sheriff-core";
