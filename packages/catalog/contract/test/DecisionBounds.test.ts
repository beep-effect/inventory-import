/**
 * What a save and a confirm may say of the revisions their decisions were made on (`madeOn`) is bounded as the rows it
 * speaks of are. A key that is no row id names no row and is not read; a row that names no revision counts as made on
 * revision 0. More than 50,000 rows is refused as the request it is. Data is generated from the schemas, except the
 * 50,000 row ids of the bound, which the contract's own `rowId` spells.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as TestSchema from "effect/testing/TestSchema"

import { ConfirmRequest, SaveRequest, rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { RowDecision, decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

const runs = { arbitrary: { runs: 100 } }

/** What a confirm sends besides its decisions: its press's id and what its screen named (`ImportView.press`). */
const press = { commandId: "0b5d3c0e-6a4c-4f8e-9a3e-2f6f1b7c9d10", seen: 0, shown: "" }

const save = S.decodeUnknownOption(SaveRequest)
const confirm = S.decodeUnknownOption(ConfirmRequest)

/** What a save, and a confirm, that says this of its rows is read as saying; none where it is refused. */
const read = (madeOn: Readonly<Record<string, number>>) => [
  O.map(save({ madeOn, set: {}, clear: [] }), (request) => request.madeOn),
  O.map(confirm({ ...press, revision: 1, madeOn, set: {}, clear: [] }), (request) => request.madeOn)
]
const both = <A>(one: A) => [one, one]

const Revisions = S.Record(RowId, S.Natural).check(S.isMaxProperties(20))
const isRowId = S.is(RowId)
const NoRowId = S.String.check(S.makeFilter((text: string) => !isRowId(text), { expected: "a text that is no row id" }))
const isRevision = S.is(S.Natural)
const NoRevision = S.Finite.check(S.makeFilter((n: number) => !isRevision(n), { expected: "a number no revision is" }))

/** The revisions of this many rows, numbered from 1. */
const rows = (count: number) =>
  R.fromEntries(A.makeBy(count, (n) => [rowId({ rowNumber: n + 1, part: O.none() }), 1] as const))

describe("the revisions a save's or a confirm's decisions were made on", () => {
  it.prop(
    "are read for row ids, and a key that is no row id is not read",
    [Arbitrary.schema(Revisions), Arbitrary.schema(NoRowId), Arbitrary.schema(S.Natural)],
    ([madeOn, junk, revision]) => {
      expect(read(madeOn)).toEqual(both(O.some(madeOn)))
      expect(read({ ...madeOn, [junk]: revision })).toEqual(both(O.some(madeOn)))
    },
    runs
  )

  it("are of at most 50,000 rows: one more is refused", () => {
    expect(A.map(read(rows(50_000)), O.isSome)).toEqual(both(true))
    expect(A.map(read(rows(50_001)), O.isSome)).toEqual(both(false))
  })

  for (const [name, schema] of [
    ["save", SaveRequest],
    ["confirm", ConfirmRequest]
  ] as const) {
    it.effect(
      `a ${name} accepts the largest safe revision and refuses the next integer at its row key`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue | SaveRequest | ConfirmRequest> {
        const decoding = new TestSchema.Asserts(schema).decoding()
        const madeOn = { "row-7": Number.MAX_SAFE_INTEGER }
        const wire = { ...press, revision: 1, madeOn, set: {}, clear: [] }
        const valid = yield* decoding.decodeUnknownEffect(wire)
        expect(valid.madeOn).toEqual(madeOn)

        const issue = yield* Effect.flip(
          decoding.decodeUnknownEffect({ ...wire, madeOn: { "row-7": Number.MAX_SAFE_INTEGER + 1 } })
        )
        expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([
          ["madeOn", "row-7"]
        ])
      })
    )
  }

  it.prop(
    "are revisions, never negative and always whole: anything else is refused",
    [Arbitrary.schema(Revisions), Arbitrary.schema(RowId), Arbitrary.schema(NoRevision)],
    ([madeOn, row, wrong]) => {
      expect(A.map(read({ ...madeOn, [row]: wrong }), O.isSome)).toEqual(both(false))
    },
    runs
  )
})

describe("the alternatives a waiting save may name", () => {
  it.effect(
    "defaults omitted alternatives and accepts at most 50 per row, including null",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SchemaIssue.Issue | SaveRequest> {
      const row = RowId.make("row-7")
      const decision = decisionOf({ accepted: ["uom"] })
      const wire = yield* S.encodeEffect(RowDecision)(decision)
      const baseline = { madeOn: { [row]: 2 }, set: { [row]: wire }, clear: [] }

      const decoding = new TestSchema.Asserts(SaveRequest).decoding()
      const omitted = yield* decoding.decodeUnknownEffect(baseline)
      expect(omitted.over).toEqual({})
      const encodedOmitted = yield* S.encodeEffect(SaveRequest)(omitted)
      expect(encodedOmitted).toEqual(baseline)

      const alternatives = [null, wire, ...A.replicate(null, 48)]
      const atLimit = { ...baseline, over: { [row]: alternatives } }
      const decoded = yield* decoding.decodeUnknownEffect(atLimit)
      expect(decoded.over).toEqual({ [row]: [O.none(), O.some(decision), ...A.replicate(O.none(), 48)] })
      const encoded = yield* S.encodeEffect(SaveRequest)(decoded)
      expect(encoded).toEqual(atLimit)

      const issue = yield* Effect.flip(
        decoding.decodeUnknownEffect({ ...baseline, over: { [row]: [...alternatives, null] } })
      )
      expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([
        ["over", row]
      ])
    })
  )
})
