/**
 * Check that {@link $I} prefixes identifiers with `@inventory/agent-briefings-host`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $I } from "../src/internal/identity.ts"

describe("@inventory/agent-briefings-host", () => {
  it("composes its identifiers under its own path", () => {
    expect($I.id("Smoke")).toBe("@inventory/agent-briefings-host/Smoke")
  })
})
