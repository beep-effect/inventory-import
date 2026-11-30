/**
 * `@beep/observability` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $ObservabilityId } from "../src/internal/identity.ts"

describe("@beep/observability", () => {
  it("composes its identifiers under its own path", () => {
    expect($ObservabilityId.make("Smoke")).toBe("@beep/observability/Smoke")
  })
})
