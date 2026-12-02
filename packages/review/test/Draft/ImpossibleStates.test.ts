/**
 * Schemas say only what the code builds (answer 19): a group act names each row once, and a changed value's `source`
 * and `decidedBy` are the ones its `how` allows. Every combination the code builds still decodes, under the field
 * names written before.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Act } from "@inventory/review/Draft/values/Act.value"
import { typedMark } from "@inventory/review/Draft/values/CellMark.value"
import { ImportChange, changeFromMark } from "@inventory/review/Region/values/ImportChange.value"

const groupAct: Act.Encoded = {
  type: "group",
  step: "step-1",
  parts: [
    { patch: { kind: "keep" }, rows: ["a"] },
    { patch: { kind: "leaveOut" }, rows: ["b", "c"] }
  ],
  label: "3 rows",
  count: 3
}

/** A changed value as it is encoded, with any how, source and decider: what a caller could send. */
const change = (input: { readonly how: string; readonly source: string; readonly decidedBy: string }) => ({
  column: "unit",
  from: "PCS",
  to: "pcs",
  basis: "6 of 7 lines say pcs",
  confidence: O.none(),
  ...input
})

describe("a group act names each row once (answer 19)", () => {
  it.effect("decodes a group act whose parts name different rows", () =>
    new TestSchema.Asserts(Act).decoding().succeedEffect(groupAct)
  )

  it.effect("refuses one act that both keeps and leaves out the same row", () =>
    S.decodeEffect(Act)({
      ...groupAct,
      parts: [
        { patch: { kind: "keep" }, rows: ["a"] },
        { patch: { kind: "leaveOut" }, rows: ["a"] }
      ],
      count: 2
    }).pipe(Effect.flip)
  )

  it.effect("refuses a part that names one row twice", () =>
    S.decodeEffect(Act)({ ...groupAct, parts: [{ patch: { kind: "leaveOut" }, rows: ["a", "a"] }], count: 2 }).pipe(
      Effect.flip
    )
  )
})

describe("a changed value's source and decider follow how it came into force (answer 19)", () => {
  const decode = S.decodeUnknownOption(ImportChange)

  it.effect(
    "decodes each combination the review builds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const valid of [
        change({ how: "typed or chose a value", source: "person", decidedBy: "person" }),
        change({ how: "accepted a proposal", source: "model", decidedBy: "person" }),
        change({ how: "accepted a proposal", source: "unknown", decidedBy: "person" }),
        change({ how: "applied by a rule", source: "rule", decidedBy: "rule" })
      ]) {
        const decoded = yield* S.decodeUnknownEffect(ImportChange)(valid)
        expect(decoded.how).toBe(valid.how)
      }
    })
  )

  it("refuses provenance its how rules out", () => {
    assertNone(decode(change({ how: "typed or chose a value", source: "rule", decidedBy: "rule" })))
    assertNone(decode(change({ how: "accepted a proposal", source: "person", decidedBy: "person" })))
    assertNone(decode(change({ how: "accepted a proposal", source: "rule", decidedBy: "rule" })))
    assertNone(decode(change({ how: "applied by a rule", source: "model", decidedBy: "person" })))
  })

  it.effect(
    "a typed value is the person's, encoded under the fields written before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError> {
      const made = yield* Effect.fromOption(changeFromMark("unit", typedMark("PCS", "pcs")))
      const encoded = yield* S.encodeEffect(ImportChange)(made)
      expect(encoded).toStrictEqual({
        column: "unit",
        from: "PCS",
        to: "pcs",
        how: "typed or chose a value",
        source: "person",
        decidedBy: "person",
        confidence: O.none()
      })
      assertNone(changeFromMark("unit", typedMark("pcs", "pcs")))
    })
  )
})
