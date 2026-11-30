/**
 * The Result screen's numbers are an import's result: the five counts are the rows of each outcome and add up to the
 * rows of the file, and the values a rule changed sit in no fewer cells than rows. Results are generated from the
 * schema, then broken one way at a time; each broken copy must be refused, so every rule of the check is seen to hold.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaIssue from "effect/SchemaIssue"
import * as TestSchema from "effect/testing/TestSchema"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { decidedByPerson } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportResult, resultCounts } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { Instant } from "@inventory/kernel/Text"

const runs = { arbitrary: { runs: 200 } }

const counts = ["created", "updated", "already", "notImported", "takenBack"] as const

describe("an import's result", () => {
  it.effect(
    "counts five distinct frequencies and reads the same counts back from the wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SchemaIssue.Issue | ImportResult> {
      const row = { rowNumber: 1, part: O.none<number>(), sku: "AB-3", name: "Bolts" }
      const rows = [
        RowOutcome.cases.created.make(row),
        ...A.replicate(RowOutcome.cases.updated.make(row), 2),
        ...A.replicate(RowOutcome.cases.already.make({ ...row, reason: "Already in stock" }), 3),
        ...A.replicate(
          RowOutcome.cases.notImported.make({
            ...row,
            reason: "Left out",
            decidedBy: decidedByPerson(O.none())
          }),
          4
        ),
        ...A.replicate(RowOutcome.cases.takenBack.make(row), 5)
      ]
      const expected = { created: 1, updated: 2, already: 3, notImported: 4, takenBack: 5 }
      expect(resultCounts(rows)).toEqual(expected)
      const importedAt = yield* S.decodeEffect(Instant)("2026-01-05T00:00:00.000Z")
      const result = ImportResult.make({
        importedBy: "Stock editor",
        importedAt,
        fixed: { rows: 2, cells: 2 },
        rows,
        ...expected
      })
      const wire = yield* S.encodeEffect(ImportResult)(result)
      const decoding = new TestSchema.Asserts(ImportResult).decoding()
      const issue = yield* Effect.flip(decoding.decodeUnknownEffect({ ...wire, fixed: { ...wire.fixed, cells: 1 } }))
      expect(issue).toBeInstanceOf(SchemaIssue.InvalidType)
      if (issue instanceof SchemaIssue.InvalidType) {
        expect(SchemaAST.resolveAt("expected")(issue.ast)).toBe(
          "a result whose counts are the rows of each outcome, and whose fixed cells are at least its fixed rows"
        )
      }
      const decoded = yield* decoding.decodeUnknownEffect(wire)
      expect(decoded).toMatchObject({ ...expected, fixed: { rows: 2, cells: 2 } })
      expect(decoded.created + decoded.updated + decoded.already + decoded.notImported + decoded.takenBack).toBe(15)
      expect(decoded.rows).toHaveLength(15)
    })
  )

  it.prop(
    "is refused when any one count is off by one from its rows, either way",
    [Arbitrary.schema(ImportResult)],
    ([result]) => {
      expect(S.is(ImportResult)(result)).toBe(true)
      for (const name of counts) {
        expect(S.is(ImportResult)({ ...result, [name]: result[name] + 1 })).toBe(false)
        if (result[name] > 0) expect(S.is(ImportResult)({ ...result, [name]: result[name] - 1 })).toBe(false)
      }
    },
    runs
  )

  it.prop(
    "is refused when a count moves to another outcome, though the five still add up to the rows",
    [Arbitrary.schema(ImportResult)],
    ([result]) => {
      for (const from of counts) {
        for (const to of counts) {
          if (from !== to && result[from] > 0) {
            expect(S.is(ImportResult)({ ...result, [from]: result[from] - 1, [to]: result[to] + 1 })).toBe(false)
          }
        }
      }
    },
    runs
  )

  it.prop(
    "is refused when the values a rule changed sit in fewer cells than rows",
    [Arbitrary.schema(ImportResult)],
    ([result]) => {
      const { rows } = result.fixed
      if (rows > 0) expect(S.is(ImportResult)({ ...result, fixed: { rows, cells: rows - 1 } })).toBe(false)
      expect(S.is(ImportResult)({ ...result, fixed: { rows, cells: rows } })).toBe(true)
    },
    runs
  )

  it.prop(
    "names every row by a row id, its part when it has one",
    [Arbitrary.schema(ImportResult)],
    ([result]) => {
      for (const row of result.rows) {
        expect(rowId({ rowNumber: row.rowNumber, part: row.part })).toBe(
          O.match(row.part, {
            onNone: () => `row-${row.rowNumber}`,
            onSome: (part) => `row-${row.rowNumber}.${part}`
          })
        )
      }
    },
    runs
  )

  it.effect.prop(
    "reads back from the wire as it was sent",
    [Arbitrary.schema(ImportResult)],
    ([result]) =>
      Effect.gen(function* () {
        const wire = yield* S.encodeEffect(ImportResult)(result)
        const back = yield* S.decodeEffect(ImportResult)(wire)
        expect(back).toEqual(result)
      }),
    runs
  )
})
