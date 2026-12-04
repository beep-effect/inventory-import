/**
 * Temporary fixture for the reference-grade merge queue proof.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { existsSync } from "node:fs"

it("queue proof A cannot coexist with B", () => {
  expect(existsSync(new URL("./MergeQueueProofB.test.ts", import.meta.url))).toBe(false)
})
