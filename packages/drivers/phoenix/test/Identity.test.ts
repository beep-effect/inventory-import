/**
 * `@beep/phoenix` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $I } from "../src/internal/identity.ts"

describe("@beep/phoenix", () => {
  it("composes its identifiers under its own path", () => {
    expect($I.id("Smoke")).toBe("@beep/phoenix/Smoke")
    expect($I.requestContext("Actor", "CurrentActor")).toBe("@beep/phoenix/Actor/CurrentActor")
  })
})
