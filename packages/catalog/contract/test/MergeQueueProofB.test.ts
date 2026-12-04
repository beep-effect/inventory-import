/**
 * Temporary fixture for the reference-grade merge queue proof.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { existsSync } from "node:fs"

it("queue proof B cannot coexist with A", () => {
  expect(existsSync(new URL("./MergeQueueProofA.test.ts", import.meta.url))).toBe(false)
})
