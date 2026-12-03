/**
 * `@beep/duckdb` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $DuckdbId } from "../src/internal/identity.ts"

describe("@beep/duckdb", () => {
  it("composes its identifiers under its own path", () => {
    expect($DuckdbId.make("Smoke")).toBe("@beep/duckdb/Smoke")
  })
})
