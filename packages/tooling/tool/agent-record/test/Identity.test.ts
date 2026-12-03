/**
 * `@beep/agent-record` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $AgentRecordId } from "../src/internal/identity.ts"

describe("@beep/agent-record", () => {
  it("composes its identifiers under its own path", () => {
    expect($AgentRecordId.make("Smoke")).toBe("@beep/agent-record/Smoke")
  })
})
