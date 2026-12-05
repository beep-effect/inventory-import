/**
 * What a confirm may say of the revisions its decisions were made on (`madeOn`) is bounded as the rows it
 * speaks of are. A key that is no row id names no row and is not read; a row that names no revision counts as made on
 * revision 0. More than 50,000 rows is refused as the request it is. Data is generated from the schemas, except the
 * 50,000 row ids of the bound, which the contract's own `rowId` spells.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as TestSchema from "effect/testing/TestSchema"

import { ConfirmRequest, rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

const runs = { arbitrary: { runs: 100 } }

/** What a confirm sends besides its decisions: its press's id and what its screen named (`ImportView.press`). */
const press = { commandId: "0b5d3c0e-6a4c-4f8e-9a3e-2f6f1b7c9d10", seen: 0, shown: "" }

const confirm = S.decodeUnknownOption(ConfirmRequest)

/** What a confirm that says this of its rows is read as saying; none where it is refused. */
const read = (madeOn: Readonly<Record<string, number>>) =>
  O.map(confirm({ ...press, revision: 1, madeOn, set: {}, clear: [] }), (request) => request.madeOn)

const Revisions = S.Record(RowId, S.Natural).check(S.isMaxProperties(20))
const isRowId = S.is(RowId)
const NoRowId = S.String.check(S.makeFilter((text: string) => !isRowId(text), { expected: "a text that is no row id" }))
const isRevision = S.is(S.Natural)
const NoRevision = S.Finite.check(S.makeFilter((n: number) => !isRevision(n), { expected: "a number no revision is" }))

/** The revisions of this many rows, numbered from 1. */
const rows = (count: number) =>
  R.fromEntries(A.makeBy(count, (n) => [rowId({ rowNumber: n + 1, part: O.none() }), 1] as const))

describe("the revisions a confirm's decisions were made on", () => {
  it.prop(
    "are read for row ids, and a key that is no row id is not read",
    [Arbitrary.schema(Revisions), Arbitrary.schema(NoRowId), Arbitrary.schema(S.Natural)],
    ([madeOn, junk, revision]) => {
      expect(read(madeOn)).toEqual(O.some(madeOn))
      expect(read({ ...madeOn, [junk]: revision })).toEqual(O.some(madeOn))
    },
    runs
  )

  it("are of at most 50,000 rows: one more is refused", () => {
    assertSome(read(rows(50_000)), rows(50_000))
    assertNone(read(rows(50_001)))
  })

  it.effect(
    "a confirm accepts the largest safe revision and refuses the next integer at its row key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue | ConfirmRequest> {
      const decoding = new TestSchema.Asserts(ConfirmRequest).decoding()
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

  it.prop(
    "are revisions, never negative and always whole: anything else is refused",
    [Arbitrary.schema(Revisions), Arbitrary.schema(RowId), Arbitrary.schema(NoRevision)],
    ([madeOn, row, wrong]) => {
      assertNone(read({ ...madeOn, [row]: wrong }))
    },
    runs
  )
})
