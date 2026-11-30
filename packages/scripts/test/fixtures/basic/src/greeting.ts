// Copyright (c) 2026 Falko Schumann. MIT license.

import { now } from "./clock.ts";

export function greet(name: string): string {
  return now().getHours() < 12 ? `Good morning, ${name}!` : `Hello, ${name}!`;
}
