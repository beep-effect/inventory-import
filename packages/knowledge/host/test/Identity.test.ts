/**
 * `@inventory/knowledge-host` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $I } from "../src/internal/identity.ts"

describe("@inventory/knowledge-host", () => {
  it("composes its identifiers under its own path", () => {
    expect($I.id("Smoke")).toBe("@inventory/knowledge-host/Smoke")
    expect($I.requestContext("Actor", "CurrentActor")).toBe("@inventory/knowledge-host/Actor/CurrentActor")
  })
})
