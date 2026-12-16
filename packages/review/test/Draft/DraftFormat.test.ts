/**
 * A draft saved before the review region became a package, with the decisions and their undo history in it, is a
 * version 1 record. The fixture is the exact localStorage text that build wrote, kept as .txt so no formatter touches
 * it. The rule that would hurt if wrong: a person's unfinished review is never thrown away by a new build. Version 1
 * is read as version 2 with every field the person's work is in (the step, the file, the unticked fix groups, the
 * counts) and without the decisions, which are read from the server, and the next write is version 2.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { DecisionFlags, toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewDecisionFromFlags } from "@inventory/review/Draft/values/ReviewDecisionFromFlags.value"
import { isKept, isLeftOut, kept, leftOut, open, putBack } from "@inventory/review/Draft/values/RowPlace.value"
import { progressWith } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { SavedProgress } from "@inventory/review/SavedProgress/values/SavedProgress.value"
import { StoredProgress } from "@inventory/review/SavedProgress/values/StoredProgress.value"

import before from "../fixtures/draft-before-the-move.txt?raw"

// The stored text as the saved progress atom reads and writes it.
const Kept = StoredProgress.pipe(S.OptionFromNullOr, S.fromJsonString)

describe("a draft saved by the build before the move", () => {
  it.effect(
    "is a version 1 record, read as version 2 with its decisions left out and everything else kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      expect(before).toMatch(/^\{"version":1,/)
      const read = yield* S.decodeEffect(Kept)(before)
      expect(read).toEqual(
        O.some(
          SavedProgress.make({
            step: "review",
            file: O.none(),
            decided: 2,
            needed: 0,
            savedAt: DateTime.makeUnsafe("2026-11-19T02:14:56.999Z")
          })
        )
      )
    })
  )

  it.effect(
    "is replaced by the next write, as version 2 text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* S.decodeEffect(Kept)(before)
      const now = DateTime.makeUnsafe("2026-12-10T12:00:00.000Z")
      const next = progressWith({ before: read, change: { decided: 3 }, now })
      const text = yield* S.encodeEffect(Kept)(next)
      expect(text).toBe(
        '{"version":2,"step":"review","file":null,"decided":3,"needed":0,"savedAt":"2026-12-10T12:00:00.000Z"}'
      )
      const again = yield* S.decodeEffect(Kept)(text)
      expect(again).toEqual(next)
    })
  )
})

it.effect(
  "projects a structurally valid decision and leaves column checks to the codec",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    | ReviewDecision
    | {
        readonly out?: boolean
        readonly kept?: boolean
        readonly accepted?: readonly string[]
        readonly reverted?: readonly string[]
        readonly edits?: R.ReadonlyRecord<string, string>
      }
  > {
    const decision: ReviewDecision.Encoded = { place: open, accepted: [""], reverted: [], edits: {} }
    const flags = toFlags(decision)
    expect(flags).toEqual({ accepted: [""] })
    const failure = yield* Effect.flip(ReviewDecisionFromFlags.decodeEffect(flags))
    assertTrue(S.isSchemaError(failure))
    const invalid = ReviewDecision.make(decision, { disableChecks: true })
    const encodingFailure = yield* Effect.flip(ReviewDecisionFromFlags.encodeEffect(invalid))
    assertTrue(S.isSchemaError(encodingFailure))
  })
)

describe("the row place", () => {
  it.effect(
    "reads a kept row the person then left out, and putting it back keeps it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decision = yield* ReviewDecisionFromFlags.decodeEffect({ out: true, kept: true })
      expect(decision.place).toEqual({ kind: "LeftOut", wasKept: true })
      expect(putBack(decision.place).kind).toBe("Kept")
      const flags = yield* ReviewDecisionFromFlags.encodeEffect(decision)
      expect(flags).toEqual({ out: true, kept: true })
    })
  )

  it.effect(
    "reads every place discriminant and keeps the two stored flags exact",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const [place, out, keptHere, flags] of [
        [open, false, false, {}],
        [kept, false, true, { kept: true }],
        [leftOut(false), true, false, { out: true }],
        [leftOut(true), true, false, { out: true, kept: true }]
      ] as const) {
        expect([isLeftOut(place), isKept(place)]).toEqual([out, keptHere])
        const decision = ReviewDecision.make({ place })
        expect(toFlags(decision)).toEqual(flags)
        const encoded = yield* ReviewDecisionFromFlags.encodeEffect(decision)
        expect(encoded).toEqual(flags)
        const back = yield* ReviewDecisionFromFlags.decodeEffect(encoded)
        expect(back.place).toEqual(place)
      }
    })
  )

  it.effect(
    "restores written false flags and empty columns and writes only the nonempty fields back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const flags = yield* S.decodeEffect(DecisionFlags)({ out: false, kept: true, accepted: [], reverted: ["unit"] })
      expect(flags).toMatchObject({ out: false, kept: true, accepted: [], reverted: ["unit"], edits: {} })
      const restored = yield* S.encodeEffect(DecisionFlags)(flags)
      expect(restored).toEqual({ kept: true, reverted: ["unit"] })
      const created = yield* S.encodeEffect(DecisionFlags)(DecisionFlags.make({ out: true, accepted: ["name"] }))
      expect(created).toEqual({
        out: true,
        accepted: ["name"]
      })
    })
  )

  it.effect(
    "writes an empty decision as an empty object, as drafts always held it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const flags = yield* ReviewDecisionFromFlags.encodeEffect(ReviewDecision.make({}))
      expect(flags).toEqual({})
    })
  )
})
