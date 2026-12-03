/**
 * `@beep/agent-record-model` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $AgentRecordModelId } from "../src/internal/identity.ts"

describe("@beep/agent-record-model", () => {
  it("composes its identifiers under its own path", () => {
    expect($AgentRecordModelId.make("Smoke")).toBe("@beep/agent-record-model/Smoke")
  })
})
