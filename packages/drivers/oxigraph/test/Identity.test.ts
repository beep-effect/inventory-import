/**
 * `@beep/oxigraph` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $I } from "../src/internal/identity.ts"

describe("@beep/oxigraph", () => {
  it("composes its identifiers under its own path", () => {
    expect($I.id("Smoke")).toBe("@beep/oxigraph/Smoke")
    expect($I.requestContext("Actor", "CurrentActor")).toBe("@beep/oxigraph/Actor/CurrentActor")
  })
})
