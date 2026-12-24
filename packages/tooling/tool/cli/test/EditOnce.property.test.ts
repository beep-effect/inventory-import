/**
 * The schemas of what `hook edit` did and of its record line generate only valid values (SF-7), and each reads and
 * writes back as itself; a record line written as text is read back whole.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import {
  EditDone,
  EditEnding,
  EditOutcome,
  EditRecord,
  EditTimes,
  FixStageEnd,
  LawCount,
  LawFixed,
  LawRefused
} from "../src/commands/Hook/EditOnce.schema.ts"

describe("the schemas of hook edit's outcome and record", () => {
  it("generates only valid words, counts, outcomes and record lines", () => {
    new TestSchema.Asserts(FixStageEnd).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EditOutcome).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EditEnding).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LawFixed).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LawRefused).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EditDone).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LawCount).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EditTimes).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EditRecord).arbitrary().verifyGeneration()
  })

  it.effect("an outcome and a record line encode and decode back to themselves", () =>
    Effect.all(
      [
        new TestSchema.Asserts(EditDone).verifyRoundTripEffect(),
        new TestSchema.Asserts(EditRecord).verifyRoundTripEffect()
      ],
      { concurrency: 1, discard: true }
    )
  )

  it.effect(
    "a record line written as text holds its counts and reads back whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const line = EditRecord.make({
        v: 1,
        at: DateTime.makeUnsafe("2026-12-05T10:00:00.000Z"),
        hook: "edit",
        ending: O.some("ts"),
        outcome: "Passed",
        fixEnd: "Settled",
        passes: 2,
        deferred: 0,
        failed: [],
        laws: [LawCount.make({ law: "option-identity", fixed: 2, refusedLines: 0 })],
        ms: EditTimes.make({ fix: 40, format: O.some(80), laws: O.some(300), advice: O.some(400), total: 900 }),
        programBuilt: O.some(true),
        harness: O.none(),
        peak: O.none()
      })
      const text = yield* EditRecord.FromJson.encodeEffect(line)
      expect(text).toContain('"law":"option-identity","fixed":2,"refusedLines":0')
      expect(text).toContain('"at":"2026-12-05T10:00:00.000Z"')
      expect(text).toContain('"ms":{"fix":40,"format":80,"laws":300,"advice":400,"total":900}')
      expect(text).toContain('"programBuilt":true')
      const back = yield* EditRecord.FromJson.decodeEffect(text)
      expect(back.laws).toEqual(line.laws)
      expect(back.ms).toEqual(line.ms)
      expect(back.programBuilt).toEqual(line.programBuilt)
    })
  )
})
