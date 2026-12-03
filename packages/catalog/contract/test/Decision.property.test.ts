/**
 * A saved decision is what the person said about a row, and the review reads it to settle the row's outcome: so it
 * names only fields of an item, each once, never one both accepted and undone, and only rows a row id can name. A
 * value that names nothing (a junk field, a junk row) is never read as something the person said. All data here is
 * generated from the schemas; the oracle is the list of fields and the row number a row id spells.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { ConfirmRequest, SaveRequest, rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import {
  RowDecision,
  RowDecisionFlags,
  decisionFromFlags,
  decisionOf,
  decisionToFlags,
  editsInFieldOrder
} from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

const runs = { arbitrary: { runs: 200 } }

const isField = (name: string): boolean => A.contains(fields, name)

/** The row id a key spells, read back from its number and part: the same text only for a key that is a row id. */
const respelled = (key: string): string => {
  const parts = Str.split(".")(Str.slice(4)(key))
  return rowId({ rowNumber: Number(A.headNonEmpty(parts)), part: O.map(A.get(parts, 1), Number) })
}

// A text that is no field of an item: a schema of its own, so the junk is generated like everything else.
const junkField = Arbitrary.schema(
  S.String.check(S.makeFilter((text: string) => !isField(text), { expected: "a text that names no field" }))
)

describe("a row's decision", () => {
  it.effect(
    "preserves the exact stored-item choice flags",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(RowDecision)
      for (const [wire, stored] of [
        [{}, StoredChoice.cases.undecided.make({})],
        [{ stored: "keep" }, StoredChoice.cases.keep.make({})],
        [{ stored: "replace" }, StoredChoice.cases.replace.make({})]
      ] as const) {
        const decision = decisionOf({ stored })
        yield* asserts.decoding().succeedEffect(wire, decision)
        yield* asserts.encoding().succeedEffect(decision, wire)
      }
    })
  )

  it.effect(
    "keeps the unrelated undo when an acceptance overrides the undo of the same field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* new TestSchema.Asserts(RowDecision)
        .decoding()
        .succeedEffect(
          { accepted: ["unitCost"], reverted: ["unitCost", "uom"] },
          decisionOf({ accepted: ["unitCost"], reverted: ["uom"] })
        )
    })
  )

  for (const [list, field] of [
    ["accepted", "unitCost"],
    ["reverted", "uom"]
  ] as const) {
    it.effect(
      `refuses a repeated field in ${list}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RowDecision> {
        const decoding = new TestSchema.Asserts(RowDecision).decoding()
        yield* decoding.succeedEffect({ [list]: [field] }, decisionOf({ [list]: [field] }))

        const issue = yield* Effect.flip(decoding.decodeUnknownEffect({ [list]: [field, field] }))
        expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([
          [list]
        ])
      })
    )
  }

  it.effect(
    "encodes the keep whether or not the row was left out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const [out, kept, kind] of [
        [false, false, "open"],
        [false, true, "kept"],
        [true, false, "leftOut"],
        [true, true, "leftOut"]
      ] as const) {
        const decision = decisionFromFlags(RowDecisionFlags.make({ out, kept }))
        expect(decision.place.kind).toBe(kind)
        expect(hasKeep(decision)).toBe(kept)
        const wire = { ...(out ? { out } : {}), ...(kept ? { kept } : {}) }
        const asserts = new TestSchema.Asserts(RowDecision)
        yield* asserts.decoding().succeedEffect(wire, decision)
        yield* asserts.encoding().succeedEffect(decision, wire)
      }
    })
  )

  it.prop(
    "names only fields of an item, each once, and none both accepted and undone",
    [Arbitrary.schema(RowDecision)],
    ([decision]) => {
      for (const listed of [decision.accepted, decision.reverted]) {
        expect(A.every(listed, isField)).toBe(true)
        expect(A.dedupe(listed).length).toBe(listed.length)
      }
      expect(A.intersection(decision.accepted, decision.reverted)).toEqual([])
      expect(A.every(R.keys(decision.edits), isField)).toBe(true)
    },
    runs
  )

  it.effect.prop(
    "reads a field both accepted and undone as accepted, as the review does",
    [Arbitrary.schema(RowDecisionFlags)],
    Effect.fnUntraced(function* ([flags]): Effect.fn.Return<void, S.SchemaError> {
      const { accepted } = flags
      const both = RowDecisionFlags.make({ ...flags, reverted: A.dedupe([...flags.reverted, ...accepted]) })
      const sent = yield* S.encodeEffect(RowDecisionFlags)(both)
      const read = yield* S.decodeEffect(RowDecision)(sent)
      expect(read.accepted).toEqual(accepted)
      expect(A.intersection(read.reverted, accepted)).toEqual([])
      expect(decisionFromFlags(both)).toEqual(read)
    }),
    runs
  )

  it.effect.prop(
    "read from its flags in code is what decoding them reads, a value typed under no field left out by both",
    [Arbitrary.schema(RowDecisionFlags), junkField, Arbitrary.schema(S.String.check(S.isMaxLength(100)))],
    Effect.fnUntraced(function* ([flags, junk, value]): Effect.fn.Return<void, S.SchemaError> {
      const constructed = decisionFromFlags(
        RowDecisionFlags.make({ ...flags, edits: { ...flags.edits, [junk]: value } })
      )
      const sent = yield* S.encodeEffect(RowDecisionFlags)(flags)
      const decoded = yield* S.decodeEffect(RowDecision)({ ...sent, edits: { ...sent.edits, [junk]: value } })
      expect(decoded).toEqual(constructed)
      expect(R.has(constructed.edits, junk)).toBe(false)
      expect(R.has(decoded.edits, junk)).toBe(false)
    }),
    runs
  )

  it.prop(
    "refuses an accept or an undo of something that is no field",
    [Arbitrary.schema(RowDecisionFlags), junkField],
    ([flags, junk]) => {
      expect(S.is(RowDecisionFlags)({ ...flags, accepted: [...flags.accepted, junk] })).toBe(false)
      expect(S.is(RowDecisionFlags)({ ...flags, reverted: [...flags.reverted, junk] })).toBe(false)
    },
    runs
  )

  it.effect.prop(
    "is not changed by a value typed under something that is no field",
    [Arbitrary.schema(RowDecisionFlags), junkField, Arbitrary.schema(S.String.check(S.isMaxLength(100)))],
    Effect.fnUntraced(function* ([flags, junk, value]): Effect.fn.Return<void, S.SchemaError> {
      const sent = yield* S.encodeEffect(RowDecisionFlags)(flags)
      const plain = yield* S.decodeEffect(RowDecision)(sent)
      const withJunk = yield* S.decodeEffect(RowDecision)({ ...sent, edits: { ...sent.edits, [junk]: value } })
      expect(withJunk).toEqual(plain)
    }),
    runs
  )
})

// The model's `sameDecision` (`Rematch.rules.ts`) is this equivalence; the contract cannot import the model.
const sameDecision = S.toEquivalence(RowDecision)
const DecisionText = S.fromJsonString(RowDecision)
const inFieldOrder = <Entry extends readonly [string, unknown]>(entries: ReadonlyArray<Entry>): ReadonlyArray<Entry> =>
  A.flatMap(fields, (field) => A.filter(entries, ([name]) => name === field))

describe("a row's typed values", () => {
  it.effect.prop(
    "typed in any order are the same decision and the same stored bytes, in the item's field order",
    [Arbitrary.schema(RowDecision), Arbitrary.schema(S.Int.pipe(S.Array))],
    Effect.fnUntraced(function* ([decision, ranks]): Effect.fn.Return<void, S.SchemaError> {
      // The same values in another order: each entry ranked by a drawn number (ties, and the entries past the last
      // number drawn, in the order they came).
      const entries = R.toEntries(decision.edits)
      const ranked = A.sort(
        A.zip(ranks, entries),
        Order.mapInput(Order.Number, ([rank]: readonly [number, readonly [string, string]]) => rank)
      )
      const shuffled = [...A.map(ranked, ([, entry]) => entry), ...A.drop(entries, ranks.length)]
      const again = decisionOf({ ...decision, edits: R.fromEntries(shuffled) })
      const backwards = decisionOf({ ...decision, edits: R.fromEntries(A.reverse(entries)) })
      const text = yield* S.encodeEffect(DecisionText)(decision)
      for (const other of [again, backwards]) {
        expect(sameDecision(decision, other)).toBe(true)
        const otherText = yield* S.encodeEffect(DecisionText)(other)
        expect(otherText).toBe(text)
      }
      const written = decisionToFlags(backwards)
      expect(R.toEntries(written.edits)).toEqual(inFieldOrder(entries))
      expect(editsInFieldOrder(backwards.edits)).toEqual(inFieldOrder(entries))
      // No value changes, and the text reads back as the same decision.
      expect(written.edits).toEqual(decision.edits)
      const readBack = yield* S.decodeEffect(DecisionText)(text)
      expect(sameDecision(readBack, decision)).toBe(true)
    }),
    runs
  )

  it.effect(
    "stored in the order typed still read, and are written in field order at the next save",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const stored = '{"edits":{"unitCost":"4.58","name":"Steel Tube 1in"}}'
      const read = yield* S.decodeEffect(DecisionText)(stored)
      expect(read.edits).toEqual({ name: "Steel Tube 1in", unitCost: "4.58" })
      const saved = yield* S.encodeEffect(DecisionText)(read)
      expect(saved).toBe('{"edits":{"name":"Steel Tube 1in","unitCost":"4.58"}}')
    })
  )

  it.effect.prop(
    "leave the accepted and the undone fields in the order they were pressed in: another order is another decision",
    [Arbitrary.schema(RowDecision)],
    Effect.fnUntraced(function* ([decision]): Effect.fn.Return<void, S.SchemaError> {
      const written = decisionToFlags(decision)
      expect(written.accepted).toEqual(decision.accepted)
      expect(written.reverted).toEqual(decision.reverted)
      for (const list of ["accepted", "reverted"] as const) {
        if (decision[list].length < 2) continue
        const turned = decisionOf({ ...decision, [list]: A.reverse(decision[list]) })
        expect(sameDecision(decision, turned)).toBe(false)
        const turnedText = yield* S.encodeEffect(DecisionText)(turned)
        const text = yield* S.encodeEffect(DecisionText)(decision)
        expect(turnedText).not.toBe(text)
      }
    }),
    runs
  )
})

describe("the decisions of a draft", () => {
  it.prop(
    "are keyed by row ids, each spelling its row's number and part",
    [Arbitrary.schema(SavedDecisions)],
    ([decisions]) => {
      for (const key of R.keys(decisions)) expect(respelled(key)).toBe(key)
    },
    runs
  )

  it.prop(
    "a save names its rows and their revisions by row ids, each spelling its row's number and part",
    [Arbitrary.schema(SaveRequest)],
    ([save]) => {
      for (const key of [...save.clear, ...R.keys(save.set), ...R.keys(save.madeOn), ...R.keys(save.over)]) {
        expect(respelled(key)).toBe(key)
      }
    },
    runs
  )

  // Each is generated valid, then given a row it also sets to clear, or a row it already clears to clear again.
  for (const [name, schema] of [
    ["a save", SaveRequest],
    ["a change of decisions", DecisionDelta],
    ["a confirm", ConfirmRequest]
  ] as const) {
    it.prop(
      `${name} that clears a row it also sets, or clears one twice, is refused`,
      [Arbitrary.schema(schema)],
      ([request]) => {
        expect(S.is(schema)(request)).toBe(true)
        const set = A.head(R.keys(request.set))
        if (A.isReadonlyArrayNonEmpty(R.keys(request.set))) {
          assertTrue(O.isSome(set), "expected the tested value to be present")
          expect(S.is(schema)({ ...request, clear: [...request.clear, set.value] })).toBe(false)
        }
        const cleared = A.head(request.clear)
        if (A.isReadonlyArrayNonEmpty(request.clear)) {
          assertTrue(O.isSome(cleared), "expected the tested value to be present")
          expect(S.is(schema)({ ...request, clear: [...request.clear, cleared.value] })).toBe(false)
        }
      },
      runs
    )
  }

  // Each is written out by hand, so the row a refusal names and the words it says are checked too.
  const setId = RowId.make("row-7")
  const clearId = RowId.make("row-8")
  const decision = decisionOf({ accepted: ["uom"] })
  for (const [name, schema] of [
    ["a save", SaveRequest],
    ["a change of decisions", DecisionDelta],
    ["a confirm", ConfirmRequest]
  ] as const) {
    it.effect(
      `${name} refuses a row cleared twice or also set`,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | SchemaIssue.Issue | ConfirmRequest | DecisionDelta | SaveRequest
      > {
        const wire = yield* S.encodeEffect(RowDecision)(decision)
        // A confirm's press (its id and what its screen named) rides along; the others do not read it.
        const baseline = {
          commandId: "0b5d3c0e-6a4c-4f8e-9a3e-2f6f1b7c9d10",
          seen: 0,
          shown: "",
          madeOn: { [setId]: 2 },
          revision: 2,
          set: { [setId]: wire },
          clear: [clearId]
        }
        const decoding = new TestSchema.Asserts(schema).decoding()
        const valid = yield* decoding.decodeUnknownEffect(baseline)
        expect(valid.set).toEqual({ [setId]: decision })
        expect(valid.clear).toEqual([clearId])
        const malformed = yield* Effect.flip(decoding.decodeUnknownEffect({ ...baseline, clear: ["row-08"] }))
        expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(malformed).issues, (issue) => issue.path)).toEqual([
          ["clear", 0]
        ])
        const overlap = yield* Effect.flip(decoding.decodeUnknownEffect({ ...baseline, clear: [clearId, setId] }))
        expect(SchemaIssue.makeFormatterStandardSchemaV1()(overlap).issues).toEqual([
          { message: "Expected no row both in `set` and in `clear`", path: ["clear", setId] }
        ])
        const duplicates = yield* Effect.flip(decoding.decodeUnknownEffect({ ...baseline, clear: [clearId, clearId] }))
        const issues = SchemaIssue.makeFormatterStandardSchemaV1()(duplicates).issues
        expect(A.map(issues, (issue) => issue.path)).toEqual([["clear"]])
      })
    )
  }
})

// A save is generated whole: each decision of a row that waited is drawn as one a person can make, never thrown away.
describe("a save", () => {
  it.effect("is sent and read back as itself", () => new TestSchema.Asserts(SaveRequest).verifyRoundTripEffect())
})
