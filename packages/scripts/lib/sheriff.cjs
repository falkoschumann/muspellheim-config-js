// Copyright (c) 2026 Falko Schumann. MIT license.

// Sheriff transpiles `sheriff.config.ts` to CommonJS and requires its imports,
// so this module provides the exports of `sheriff.js` for `require`.

const sheriffConfig = require("@muspellheim/sheriff-config");
const sheriffCore = require("@sheriff-arch/sheriff-core");

module.exports = {
  ...sheriffConfig,
  anyTag: sheriffCore.anyTag,
  noDependencies: sheriffCore.noDependencies,
  sameTag: sheriffCore.sameTag,
};
