/**
 * The choices `ImportReview` reads back from an import's columns (`choicesAt`) against the choices the person made:
 * over any run of matches, each recorded as a matching whenever it changes the columns, `review` reads the file the
 * same from either. The columns each match records are what a screen sends: the review's mapping under the person's
 * choices, a choice of none kept as none on purpose.
 *
 * The one known divergence: a field picked by hand to the column its heading already gives reads `how: "heading"` from
 * the derived choices and `how: "person"` from the person's, the column the same. So the reading compared is every row,
 * count and unused column, and each field's column, the mapping's `how` left to the derivation. `at` is not compared
 * either: `review` does not read it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ColumnMatch, matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
import { sameColumn } from "@inventory/catalog-domain/Import/Rematch.rules"
import type { ColumnsAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import type { FieldColumns } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

const labels = ["Name", "Cost", "SKU", "Unit", "Tags", "Bin", "Shelf", "Remark", "Supplier ref", "Notes"]
const lines = [
  ["Hex bolt M8", "0.42", "HB-8", "pcs", "steel", "B4", "S1", "", "V-118", "ok"],
  ["Washer", "1,05", "WS-2", "box", "", "B5", "S2", "fragile", "V-119", ""],
  ["Total", "1.47", "", "", "", "", "", "", "", ""]
]
/** A file whose first five columns have headings the app knows and whose last five have none. */
const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: A.map(labels, (label, index) =>
    StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
  ),
  notes: [],
  rows: A.map(lines, (line, index) => ({
    rowNumber: index + 2,
    cells: A.map(line, (text) => StagedCell.make({ text, shown: O.none() }))
  }))
})
const head = StagedHead.make(table)

class Pick extends S.Opaque<Pick, { readonly brand: unique symbol }>()(
  S.Struct({
    field: S.Literals(fields),
    column: S.Option(S.Int.check(S.isBetween({ minimum: 0, maximum: labels.length - 1 })))
  })
) {}
const Picks = S.Array(Pick).check(S.isMaxLength(6))

/** What a screen sends after a match: the mapping the stored choices give, a choice of none kept as on purpose. */
const columnsUnder = (choices: ReadonlyArray<MappingChoice>): FieldColumns =>
  fieldColumnsOf([
    ...matchColumns({ table, choices }),
    ...A.flatMap(choices, (choice): ReadonlyArray<ColumnMatch> =>
      O.match(choice.column, {
        onNone: () => [ColumnMatch.cases.Person.make({ field: choice.field, column: O.none() })],
        onSome: () => []
      })
    )
  ])

/** The person's choices after the picks, the columns at each matching the picks recorded, and the last of them. */
type Run = {
  readonly picked: ReadonlyArray<MappingChoice>
  readonly columnsAt: ColumnsAt
  readonly last: MatchingColumns
}

const staged = MatchingColumns.make({ matching: 0, change: 0, columns: columnsUnder([]) })

/** One pick on a run so far: the field's newest choice, and the matching it records when the columns change. */
const step: {
  (pick: Pick): (sofar: Run) => Effect.Effect<Run, S.SchemaError>
  (sofar: Run, pick: Pick): Effect.Effect<Run, S.SchemaError>
} = dual(
  2,
  Effect.fnUntraced(function* (sofar: Run, pick: Pick): Effect.fn.Return<Run, S.SchemaError> {
    // A choice already so is no match.
    if (A.some(sofar.picked, (old) => old.field === pick.field && sameColumn(old.column, pick.column))) return sofar
    const matching = sofar.last.matching + 1
    const picked = [
      ...A.filter(sofar.picked, (old) => old.field !== pick.field),
      MappingChoice.make({ field: pick.field, column: pick.column, by: "Person", at: matching })
    ]
    const columns = columnsUnder(picked)
    const now = yield* ColumnsText.encodeEffect(columns)
    const before = yield* ColumnsText.encodeEffect(sofar.last.columns)
    // The same columns again are no match: `MatchColumn` records nothing, so the matching does not move.
    if (now === before) return { ...sofar, picked }
    const matched = MatchingColumns.make({ matching, change: matching, columns })
    return { picked, columnsAt: [...sofar.columnsAt, matched], last: matched }
  })
)

const run = (picks: ReadonlyArray<Pick>): Effect.Effect<Run, S.SchemaError> =>
  Effect.reduce(
    picks,
    (): Run => ({ picked: [], columnsAt: [staged], last: staged }),
    (sofar, pick) => step(sofar, pick)
  )

/** What `review` reads under some choices, with the column each field reads but not how it was settled. */
const readingUnder = (choices: ReadonlyArray<MappingChoice>) => {
  const { mapping, ...rest } = review({
    formatters: englishReviewFormatters,
    table,
    choices,
    decisions: {},
    storedItems: [],
    createdIds: [],
    takenKeys: [],
    suggestions: [],
    itemsOf: itemsOfRow
  })
  return {
    ...rest,
    columns: A.map(mapping, (match) => [match.field, O.map(matchedColumn(match), (column) => column.index)] as const)
  }
}

describe("the choices read back from the columns", () => {
  it.effect.prop(
    "give `review` the same reading of the file as the choices the person made, over any matches",
    [Arbitrary.schema(Picks)],
    Effect.fnUntraced(function* ([picks]): Effect.fn.Return<void, S.SchemaError> {
      const { picked, columnsAt } = yield* run(picks)
      const derived = choicesAt({ head, columnsAt })
      expect(readingUnder(derived)).toEqual(readingUnder(picked))
    }),
    { arbitrary: { runs: 500 } }
  )

  // `MatchColumn` accepts any columns that read, so a matching may leave a field unmatched where its heading gives it a
  // column. Left out of the choices, `review` would read the heading's column where the events say none.
  it("read a field left unmatched over its heading's column as a choice of none", () => {
    const skuUnmatched = MatchingColumns.make({
      matching: 1,
      change: 1,
      columns: fieldColumnsOf([...matchColumns({ table, choices: [] }), ColumnMatch.cases.None.make({ field: "sku" })])
    })
    const derived = choicesAt({ head, columnsAt: [staged, skuUnmatched] })
    expect(derived).toEqual([MappingChoice.make({ field: "sku", column: O.none(), by: "Person", at: 1 })])
    expect(readingUnder(derived).columns).toContainEqual(["sku", O.none()])
  })
})
