/**
 * Check schema generation and read boundaries independently of transport fixtures.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { Scope as FolderScope, Page, Permission, Progress, Revision, Scan, Tab } from "@beep/google-workspace/Model"

it("generates valid folder identities and page observations", () => {
  new TestSchema.Asserts(FolderScope).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Tab).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Permission).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Revision).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Scan).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Progress).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Page).arbitrary().verifyGeneration()
})
