/**
 * Canonical draft journal and import change writes round-trip through the D1 columns.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"

import { ChangeInsert } from "../src/internal/changeInsert.ts"
import { JournalEntry } from "../src/internal/draftJournal.ts"

const fact = new TestSchema.Asserts(JournalEntry.cases.fact)
const act = new TestSchema.Asserts(JournalEntry.cases.act)
const change = new TestSchema.Asserts(ChangeInsert)

it("generates valid fact, act and change writes", () => {
  fact.arbitrary().verifyGeneration()
  act.arbitrary().verifyGeneration()
  change.arbitrary().verifyGeneration()
})

it.effect("round-trips a journal fact through kind and JSON", () => fact.verifyRoundTripEffect())

it.effect("round-trips a journal act through kind and JSON", () => act.verifyRoundTripEffect())

it.effect.each(["typed", "acceptedProposal", "appliedByRule"] as const)(
  "round-trips %s changes with and without a decision name",
  (how) => {
    const only = ChangeInsert.check(S.makeFilter(({ change }) => Change.guards[how](change)))
    const named = only.check(S.makeFilter(({ decidedByName }) => O.isSome(decidedByName)))
    const unnamed = only.check(S.makeFilter(({ decidedByName }) => O.isNone(decidedByName)))
    return Effect.andThen(
      new TestSchema.Asserts(named).verifyRoundTripEffect(),
      new TestSchema.Asserts(unnamed).verifyRoundTripEffect()
    )
  }
)
