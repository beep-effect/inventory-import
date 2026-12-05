/**
 * The schemas of a safe fix generate only valid values (SF-7): span edits, drafts and rewrites, deferrals, ends, the
 * acceptance of a pass, failures, written rewrites, the file fixed, the outcome, the ledger guard and what the imports
 * law's repairs made.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import {
  Acceptance,
  AppliedRewrite,
  Deferral,
  FixEnd,
  FixFailure,
  FixOutcome,
  FixSubject,
  ImportRepair,
  ImportsRepaired,
  LedgerGuard,
  Rewrite,
  RewriteDraft,
  SpanEdit
} from "../src/commands/Fix/Fix.schema.ts"

describe("the schemas of a safe fix", () => {
  it("generates only valid edits, drafts, rewrites, deferrals and acceptances", () => {
    new TestSchema.Asserts(SpanEdit).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RewriteDraft).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Rewrite).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Deferral).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Acceptance).arbitrary().verifyGeneration()
  })

  it("generates only valid ends, failures, written rewrites, files and outcomes", () => {
    new TestSchema.Asserts(FixEnd).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FixFailure).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AppliedRewrite).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FixSubject).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FixOutcome).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LedgerGuard).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ImportRepair).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ImportsRepaired).arbitrary().verifyGeneration()
  })

  it.effect("a file to fix decoded without the laws that hold it is held by none", () =>
    new TestSchema.Asserts(FixSubject)
      .decoding()
      .succeedEffect(
        { file: "src/a.ts", source: "", hashedKit: [] },
        FixSubject.make({ file: "src/a.ts", source: "", hashedKit: [], ledgered: [] })
      )
  )
})
