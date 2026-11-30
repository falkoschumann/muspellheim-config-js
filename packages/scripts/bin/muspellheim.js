#!/usr/bin/env node
// Copyright (c) 2026 Falko Schumann. MIT license.

import { run } from "../lib/cli.js";

const { status } = await run(process.argv.slice(2));
process.exitCode = status;
