/**
 * `@inventory/catalog-local` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $I } from "../src/internal/identity.ts"

describe("@inventory/catalog-local", () => {
  it("composes its identifiers under its own path", () => {
    expect($I.id("Smoke")).toBe("@inventory/catalog-local/Smoke")
    expect($I.requestContext("Actor", "CurrentActor")).toBe("@inventory/catalog-local/Actor/CurrentActor")
  })
})
