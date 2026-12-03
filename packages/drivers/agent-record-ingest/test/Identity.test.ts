/**
 * `@beep/agent-record-ingest` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $AgentRecordIngestId } from "../src/internal/identity.ts"

describe("@beep/agent-record-ingest", () => {
  it("composes its identifiers under its own path", () => {
    expect($AgentRecordIngestId.make("Smoke")).toBe("@beep/agent-record-ingest/Smoke")
  })
})
