// Copyright (c) 2026 Falko Schumann. MIT license.

import { greet } from "./greeting.ts";

// Uses the globals of Vitest without importing them. vi.hoisted() and
// vi.mock() are hoisted above the import of greeting.ts.
const now = vi.hoisted(() => vi.fn<() => Date>());
vi.mock("./clock.ts", () => ({ now }));

describe("Greeting", () => {
  it("greets with good morning before noon", () => {
    now.mockReturnValue(new Date(2026, 10, 30, 9, 0));

    const greeting = greet("Alice");

    expect(greeting).toBe("Good morning, Alice!");
  });

  it("greets with hello after noon", () => {
    now.mockReturnValue(new Date(2026, 10, 30, 15, 0));

    const greeting = greet("Bob");

    expect(greeting).toBe("Hello, Bob!");
  });
});
