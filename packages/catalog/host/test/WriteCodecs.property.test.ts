/**
 * Canonical draft journal and import change writes round-trip through the D1 columns.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFalse, assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Change, changeFromStored, changeToStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { ActionNotice } from "@inventory/catalog-domain/Review/values/ActionNotice.value"

import { ChangeInsert } from "../src/internal/changeInsert.ts"
import { JournalEntry } from "../src/internal/draftJournal.ts"

const fact = new TestSchema.Asserts(JournalEntry.cases.Fact)
const act = new TestSchema.Asserts(JournalEntry.cases.Act)
const change = new TestSchema.Asserts(ChangeInsert)

it("generates valid fact, act and change writes", () => {
  fact.arbitrary().verifyGeneration()
  act.arbitrary().verifyGeneration()
  change.arbitrary().verifyGeneration()
})

it.effect("round-trips a journal fact through kind and JSON", () => fact.verifyRoundTripEffect())

it.effect(
  "keeps a typed action notice in the journal and rejects model text as a fact's notice",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const notice = ActionNotice.cases.ActionSet.make({ count: 2, value: "Équerre" })
    const payload = DraftFact.cases.Group.make({
      step: "set-two",
      change: 1,
      by: "ana",
      madeOn: 0,
      label: "Set two values",
      patch: '[{"kind":"Edit","column":"name","value":"Équerre"}]',
      rows: '[["row-2","row-3"]]',
      notice: O.some(notice)
    })
    const entry = JournalEntry.cases.Fact.make({ kind: "Fact", payload })
    assertFalse(S.is(JournalEntry.cases.Fact)({ ...entry, payload: { ...payload, notice: "\u0000" } }))
    const encoded = yield* S.encodeEffect(DraftFact)(payload)
    expect(encoded).toHaveProperty("notice", notice)
    assertNone(S.decodeUnknownOption(DraftFact)({ ...encoded, notice: "\u0000" }))
    const stored = yield* S.encodeEffect(JournalEntry.cases.Fact)(entry)
    const back = yield* S.decodeEffect(JournalEntry.cases.Fact)(stored)
    expect(back).toStrictEqual(entry)
  })
)

/** A fact with no recorded name, as the schema holds it: the name is none. */
const unnamed = {
  kind: "Fact" as const,
  payload: DraftFact.cases.Matched.make({ matching: 0, change: 0, columns: "" })
}

/**
 * What the property found on #410's CI (54 runs, 2 shrinks): the same fact with an explicit `undefined` name, which a
 * JSON round trip drops, so it came back unequal.
 */
const shrunk = { kind: "Fact", payload: { ...unnamed.payload, byName: undefined } }

it.effect(
  "holds a name not recorded as none, never as an explicit undefined that JSON drops",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    expect(S.is(JournalEntry.cases.Fact)(shrunk)).toBe(false)
    const stored = yield* S.encodeEffect(JournalEntry.cases.Fact)(unnamed)
    expect(stored.payload).toBe('{"_tag":"Matched","matching":0,"change":0,"columns":""}')
    const back = yield* S.decodeEffect(JournalEntry.cases.Fact)(stored)
    expect(back).toStrictEqual(unnamed)
  })
)

// Its replay token, [0,"-2485473767101859",53,5,[1,1],"ReturnedFalse"], reproduces the failure only while it exists, so
// the seed is kept instead: the same generation, every run of it.
it.effect("round-trips a journal fact on the seed that found it", () =>
  fact.verifyRoundTripEffect({ seed: "-2485473767101859" })
)

it.effect("round-trips a journal act through kind and JSON", () => act.verifyRoundTripEffect())

it.effect.each(["Typed", "AcceptedProposal", "AppliedByRule"] as const)(
  "round-trips %s changes with and without a decision name",
  (how) =>
    Effect.forEach(
      [true, false],
      (hasName) => {
        const values = ChangeInsert.check(
          S.makeFilter(({ change, decidedByName }) => Change.guards[how](change) && O.isSome(decidedByName) === hasName)
        )
        return Arbitrary.checkEffect(Arbitrary.schema(values), (value) =>
          S.encodeEffect(ChangeInsert)(ChangeInsert.make(value)).pipe(
            Effect.flatMap(S.decodeEffect(ChangeInsert)),
            Effect.map((decoded) =>
              S.toEquivalence(ChangeInsert)(
                decoded,
                ChangeInsert.make({
                  ...value,
                  change: changeFromStored(changeToStored(value.change))
                })
              )
            )
          )
        ).pipe(Effect.tap((result) => Effect.sync(() => expect(Arbitrary.formatCheckFailure(result)).toBeUndefined())))
      },
      { discard: true, concurrency: 1 }
    )
)
