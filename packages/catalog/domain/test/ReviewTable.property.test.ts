/**
 * The file with markers in place of the cells no review reads (`tableForReview`) against the whole file: over any
 * headings, any cells, any matchings one after another, some with no text that reads, any decisions, any stored items
 * and any stored suggestion of a column, the review, the count it starts with, the keys the file names, the press's
 * digest and what a match puts out of force are the same of either. So are the review and the digest over fewer stored
 * items than the markers were made beside. Then the cases that would hurt a person if they were lost, each alone, and
 * what a review of a cell that was not kept says.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { Field, fields } from "@inventory/catalog-contract/values/Field.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { needsAtStartOf, reviewDraft } from "@inventory/catalog-domain/Draft/DraftReview.rules"
import { noFile } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftRead } from "@inventory/catalog-domain/Draft/values/DraftRead.value"
import { ColumnsText } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { isBlanked } from "@inventory/catalog-domain/Review/CellRules.rules"
import { headingWords } from "@inventory/catalog-domain/Review/Mapping.rules"
import { tableForReview } from "@inventory/catalog-domain/Review/ReviewTable.rules"
import { keysUnderFile } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
import type { TableToReview } from "@inventory/catalog-domain/Review/values/ReviewTable.value"

import { confirmStock } from "./confirmFixture.ts"
import { acceptOf, editOf, group, matchings, own, read, stocked } from "./matchedColumns.ts"

const everyWord = A.flatMap(fields, (field) => A.map(headingWords[field], (word) => ({ field, word })))
const codes = ["AAA-0001", "AAA-0002", "FMT-0123"] as const
const longText = Str.repeat(3_000)("oak ")
const columnCount = 7
/** The matching a file is staged with, and one after each pick. */
const matchingCount = 5
const at = S.Int.check(S.isBetween({ minimum: 0, maximum: columnCount - 1 }))

/** A cell as a file holds it. The code of a stored item comes in another case, with spaces, and shown over a number. */
class Cell extends S.Opaque<Cell, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Cell text as a file holds it.
    text: S.Literals([
      "AAA-0001",
      " aaa-0002 ",
      "aaa-0009",
      "123",
      "Total",
      " grand total: ",
      "",
      "   ",
      "Oak Crate",
      "packaging",
      "EA",
      "each",
      "12.50",
      "about 4",
      "10",
      "yes",
      "03/04/2026",
      longText
    ]),
    // literal-case: What a spreadsheet shows over a number.
    shown: S.Literals(["", "FMT-0123", "fmt-0123 ", "Total", " "])
  })
) {}
class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(
  S.Struct({ cells: S.Array(Cell).check(S.isMaxLength(columnCount)), shows: S.Boolean })
) {}
/** A heading that names a field, by any of its words, or one that names none. */
const Heading = S.Int.check(S.isBetween({ minimum: 0, maximum: everyWord.length + 20 }))
/** One matching: a field given a column, or none on purpose, which frees the one it had. */
class MatchPick extends S.Opaque<MatchPick, { readonly brand: unique symbol }>()(
  S.Struct({ field: Field, column: S.Option(at) })
) {}
class Made extends S.Opaque<Made, { readonly brand: unique symbol }>()(
  S.Struct({
    headings: S.Array(Heading).check(S.isMinLength(columnCount), S.isMaxLength(columnCount)),
    rows: S.NonEmptyArray(Row).check(S.isMaxLength(5)),
    picks: S.Array(MatchPick).check(S.isMaxLength(matchingCount - 1)),
    /** What is stored of each matching: its text, nothing, or a text that does not read, which a review passes over. */
    texts: S.Array(S.Literals(["Kept", "LeftOut", "Unreadable"])).check(
      S.isMinLength(matchingCount),
      S.isMaxLength(matchingCount)
    ),
    suggested: S.Option(S.Struct({ field: Field, column: at })),
    held: S.Array(S.Literals(codes)).check(S.isMaxLength(3)),
    decided: S.Array(
      S.Struct({
        /** None for an answer nobody gave yet. */
        stored: S.Option(S.Literals(["Keep", "Replace"])),
        out: S.Boolean,
        // literal-case: A SKU as a person types it.
        typed: S.Option(S.Literals(["aaa-0001", "NEW-0001", ""])),
        madeOn: S.Int.check(S.isBetween({ minimum: 0, maximum: 4 }))
      })
    ).check(S.isMaxLength(5)),
    accepted: Field
  })
) {}

const stockOf = (held: ReadonlyArray<string>): ReadonlyArray<StoredItem> => {
  const one = O.getOrThrow(A.head(confirmStock))
  return A.map(A.dedupe(held), (sku, index) =>
    StoredItem.make(
      Struct.assign(one, { sku, name: "Oak Crate", id: ItemId.make(`00000000-0000-4000-8000-0000000000${index + 10}`) })
    )
  )
}

const columnsOf = (labels: ReadonlyArray<string>) =>
  A.map(labels, (label, index) => StagedColumn.make({ index, letter: columnLetter(index), label }))
const tableFrom = (input: {
  readonly labels: ReadonlyArray<string>
  readonly rows: ReadonlyArray<ReadonlyArray<StagedCell>>
}): StagedTable =>
  StagedTable.make(
    Struct.assign(stocked, {
      columns: columnsOf(input.labels),
      rows: A.map(input.rows, (cells, index) => ({ rowNumber: index + 2, cells }))
    })
  )
const cellOf = (text: string): StagedCell => StagedCell.make({ text, shown: O.none() })
const rowOf = (index: number): RowId => RowId.make(`row-${index + 2}`)

/** One import: its whole file, its matchings, its decisions and the stored items, as the generated parts make it. */
const importOf = (made: Made) => {
  const table = tableFrom({
    labels: A.map(made.headings, (heading) =>
      O.match(A.get(everyWord, heading), { onNone: () => `Shelf ${heading}`, onSome: ({ word }) => word })
    ),
    rows: A.map(made.rows, ({ cells, shows }) =>
      A.map(cells, ({ shown, text }) =>
        StagedCell.make({ text, shown: shows && Str.isNonEmpty(shown) ? O.some(shown) : O.none() })
      )
    )
  })
  const picked = A.map(made.picks, ({ column, field }, index) =>
    MappingChoice.make({ field, column, by: "Person", at: index + 1 })
  )
  const columnsAt = matchings(
    table,
    A.map(picked, (_, index) => A.take(picked, index + 1))
  )
  const decided = A.take(made.decided, made.rows.length)
  const flagsOf = ({ out, stored, typed }: (typeof decided)[number]) => ({
    ...R.getSomes({ stored }),
    out,
    edits: O.match(typed, { onNone: R.empty<string, string>, onSome: (sku) => ({ sku }) })
  })
  const suggestions = A.flatMap(O.toArray(made.suggested), ({ column, field }) =>
    A.map(A.take(A.drop(table.columns, column), 1), ({ label }) =>
      Suggestion.cases.Column.make({
        id: SuggestionId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56"),
        field,
        column,
        heading: label,
        by: suggestedByRule,
        confidence: "Low",
        basis: ProposalEvidence.cases.Legacy.make({ text: "A suggestion stored earlier" })
      })
    )
  )
  const { accepted, texts } = made
  return { table, columnsAt, texts, decided, flagsOf, stock: stockOf(made.held), accepted, suggestions }
}
type Imported = ReturnType<typeof importOf>

/** An import nobody decided anything on, over an organization that stores nothing. */
const undecided = (input: Pick<Imported, "table" | "columnsAt" | "accepted">): Imported =>
  Struct.assign(
    importOf(
      Made.make({
        headings: A.makeBy(columnCount, () => everyWord.length),
        rows: [Row.make({ cells: [], shows: false })],
        picks: [],
        texts: A.makeBy(matchingCount, () => "Kept" as const),
        suggested: O.none(),
        held: [],
        decided: [],
        accepted: "sku"
      })
    ),
    input
  )

/** The matchings of the import by their numbers, each with the text stored of it. */
const storedMatchings = ({ columnsAt, texts }: Pick<Imported, "columnsAt" | "texts">) => {
  const all = A.map(A.zip(columnsAt, texts), ([{ columns }, stored], matching) => ({ matching, columns, stored }))
  return A.map(
    A.filter(all, ({ stored }) => stored !== "LeftOut"),
    ({ columns, matching, stored }) => ({
      matching,
      columns: stored === "Kept" ? O.getOrThrow(ColumnsText.encodeOption(columns)) : "not columns"
    })
  )
}
const blankedOf = (imported: Pick<Imported, "table" | "columnsAt" | "texts" | "stock">): TableToReview =>
  tableForReview({
    table: imported.table,
    matchings: A.map(storedMatchings(imported), ({ columns }) => columns),
    keys: A.map(imported.stock, skuKey)
  })

/** The review a press is made on, over `table`, under the import's first `matched` matchings. */
const reviewedOver = (input: {
  readonly imported: Imported
  readonly table: TableToReview
  readonly matched: number
}) => {
  const { imported } = input
  return reviewDraft({
    facts: A.map(
      A.filter(storedMatchings(imported), ({ matching }) => matching < input.matched),
      ({ columns, matching }) => DraftFact.cases.Matched.make({ matching, change: matching * 10, columns })
    ),
    written: DraftRead.make({
      decisions: A.map(imported.decided, (decided, index) =>
        DecisionRow.make({
          row: rowOf(index),
          decision: RowDecision.fromFlags(imported.flagsOf(decided)),
          by: "mem_ana",
          holds: 1
        })
      ),
      takenBack: [],
      place: DraftPlace.make({ change: 100, standing: "Open" }),
      start: O.none()
    }),
    compared: Struct.assign(noFile, {
      table: O.some(input.table),
      storedItems: A.map(imported.stock, fieldsOf),
      suggestions: imported.suggestions
    })
  })
}

/** What the matchings of the import took back of its decisions, over `table`. */
const takenBackOver = (input: { readonly imported: Imported; readonly table: TableToReview }) => {
  const { columnsAt, decided, flagsOf, stock, accepted } = input.imported
  const last = columnsAt.length - 1
  return read({
    table: input.table,
    storedItems: A.map(stock, fieldsOf),
    columnsAt,
    own: R.fromEntries(
      A.map(decided, (one, index) => [rowOf(index), own(Math.min(one.madeOn, last), flagsOf(one))] as const)
    ),
    groups: [
      group({ change: 3, madeOn: 0, parts: [{ patch: acceptOf(accepted), rows: [rowOf(0), rowOf(1)] }] }),
      group({ change: 4, madeOn: 0, parts: [{ patch: editOf(accepted, "EA"), rows: [rowOf(2)] }] })
    ]
  })
}

const digestOver = (input: { readonly imported: Imported; readonly table: TableToReview; readonly matched: number }) =>
  digestOf(confirmPicture({ rows: reviewedOver(input).current.rows, storedItems: input.imported.stock }))

describe("the file as a review is given it", () => {
  // Breaks when `keptColumns` leaves out the columns their headings name, those of a matching.
  it.effect.prop(
    "reviews as the whole file at every matching, names the same keys, and has the same digest and take-backs",
    [Arbitrary.schema(Made)],
    Effect.fnUntraced(function* ([made]): Effect.fn.Return<void> {
      const imported = importOf(made)
      const { table: whole, stock } = imported
      const given = blankedOf(imported)
      const keys = [...A.map(stock, skuKey), "ZZZ-0001"]
      expect(keysUnderFile({ table: O.some(given), keys })).toEqual(keysUnderFile({ table: O.some(whole), keys }))
      expect(needsAtStartOf(O.some(given))).toBe(needsAtStartOf(O.some(whole)))
      // A take-back is worked out under every matching, so its file is one whose matchings all have their text.
      const every = blankedOf({ ...imported, texts: A.map(imported.texts, () => "Kept" as const) })
      expect(takenBackOver({ imported, table: every })).toEqual(takenBackOver({ imported, table: whole }))
      yield* Effect.forEach(
        A.range(1, imported.columnsAt.length),
        Effect.fnUntraced(function* (matched): Effect.fn.Return<void> {
          expect(reviewedOver({ imported, table: given, matched })).toEqual(
            reviewedOver({ imported, table: whole, matched })
          )
          const digest = yield* digestOver({ imported, table: given, matched })
          const ofWhole = yield* digestOver({ imported, table: whole, matched })
          expect(digest).toBe(ofWhole)
          // A refused press is reviewed again without the newest items, over the table made beside all of them.
          yield* Effect.forEach(
            A.makeBy(stock.length, (kept) => ({ ...imported, stock: A.take(stock, kept) })),
            Effect.fnUntraced(function* (fewer): Effect.fn.Return<void> {
              expect(reviewedOver({ imported: fewer, table: given, matched })).toEqual(
                reviewedOver({ imported: fewer, table: whole, matched })
              )
              const without = yield* digestOver({ imported: fewer, table: given, matched })
              const ofWholeWithout = yield* digestOver({ imported: fewer, table: whole, matched })
              expect(without).toBe(ofWholeWithout)
            }),
            { concurrency: 1, discard: true }
          )
        }),
        { concurrency: 1, discard: true }
      )
    }),
    { arbitrary: { runs: 300 } }
  )

  // Breaks when `namesField` reads another list of words than `matchColumns`, or only the first word of each field.
  it.each(everyWord)("keeps the column headed $word, which fills $field with no matching stored", ({ field, word }) => {
    const table = tableFrom({ labels: [word, "Shelf"], rows: [[cellOf("Oak Crate"), cellOf("Aisle 4")]] })
    const given = tableForReview({ table, matchings: [], keys: [] })
    expect(A.map(given.rows, ({ cells }) => cells)).toEqual([[cellOf("Oak Crate"), "Filled"]])
    const imported = undecided({ table, columnsAt: matchings(table, []), accepted: field })
    const mapped = reviewedOver({ imported, table: given, matched: 1 })
    expect(
      A.map(
        A.filter(mapped.current.mapping, (match) => match.field === field),
        ({ how }) => how
      )
    ).toEqual(["Heading"])
  })
})

/** Three columns with no heading the app knows after the SKU's own. */
const labels = ["sku", "Shelf", "Bin", "Remark"] as const
const lineOf = (texts: ReadonlyArray<string>) => A.map(texts, cellOf)

describe("the cells that keep their text", () => {
  const unmatched = (input: { readonly texts: ReadonlyArray<string>; readonly keys: ReadonlyArray<string> }) => {
    const table = tableFrom({ labels, rows: [lineOf(["", ...input.texts])] })
    const given = tableForReview({ table, matchings: [], keys: input.keys })
    return A.flatMap(given.rows, ({ cells }) => A.drop(cells, 1))
  }

  it("are not those of a column no field reads: spaces alone leave Empty, a long text leaves Filled", () => {
    expect(unmatched({ texts: ["Aisle 4", "   ", longText], keys: [] })).toEqual(["Filled", "Empty", "Filled"])
  })

  // Breaks without `isTotalCell` in `keepsText`: the row is then counted as an item with no SKU.
  it("are those that say Total in any column, which keep a footer from being counted as an item", () => {
    expect(unmatched({ texts: ["Total", " grand total: ", "Total weight"], keys: [] })).toEqual([
      cellOf("Total"),
      cellOf(" grand total: "),
      "Filled"
    ])
    const table = tableFrom({ labels, rows: [lineOf(["AAA-0001", "", "", ""]), lineOf(["", "", "", "Total"])] })
    const imported = undecided({ table, columnsAt: matchings(table, []), accepted: "sku" })
    const over = (one: TableToReview) => reviewedOver({ imported, table: one, matched: 1 }).current.totalRows
    const given = tableForReview({ table, matchings: [], keys: [] })
    expect(A.length(over(given))).toBe(1)
    expect(over(given)).toEqual(over(table))
  })

  // Breaks when `keepsText` compares the cell's text with the keys as it is written.
  it("are those that name a stored SKU in another case, with spaces, or only as the cell is shown", () => {
    expect(unmatched({ texts: [" aaa-0001 ", "AAA0001", "AAA-0002"], keys: ["AAA-0001"] })).toEqual([
      cellOf(" aaa-0001 "),
      "Filled",
      "Filled"
    ])
    const shown = StagedCell.make({ text: "123", shown: O.some("fmt-0123") })
    const table = tableFrom({ labels, rows: [[cellOf(""), shown]] })
    const given = tableForReview({ table, matchings: [], keys: ["FMT-0123"] })
    expect(A.map(given.rows, ({ cells }) => cells)).toEqual([[cellOf(""), shown]])
    expect(keysUnderFile({ table: O.some(given), keys: ["FMT-0123"] }).under).toEqual(["FMT-0123"])
  })

  // Breaks when only the last matching's columns are kept: what the later one took back is read under the earlier.
  it("are those of a column a field had and lost since, and those of the heading's own column", () => {
    const table = tableFrom({ labels, rows: [lineOf(["AAA-0001", "Aisle 4", "BIN-0001", "Fragile"])] })
    const picked = A.map([O.some(2), O.none<number>()], (column) =>
      MappingChoice.make({ field: "sku", column, by: "Person", at: 1 })
    )
    const columnsAt = matchings(
      table,
      A.map(picked, (choice) => [choice])
    )
    const given = blankedOf({ table, columnsAt, texts: ["Kept", "Kept", "Kept"], stock: [] })
    expect(A.map(given.rows, ({ cells }) => cells)).toEqual([
      [cellOf("AAA-0001"), "Filled", cellOf("BIN-0001"), "Filled"]
    ])
  })
})

describe("a review under a matching the file was not made with", () => {
  it("is a defect that names the column and the field, and nothing the cell held", () => {
    const table = tableFrom({ labels, rows: [lineOf(["AAA-0001", "Aisle 4", "", ""])] })
    const given = tableForReview({ table, matchings: [], keys: [] })
    const columnsAt = matchings(table, [
      [MappingChoice.make({ field: "name", column: O.some(1), by: "Person", at: 1 })]
    ])
    const imported = undecided({ table, columnsAt, accepted: "name" })
    const reviewed = Result.try({
      try: () => reviewedOver({ imported, table: given, matched: 2 }),
      catch: String
    })
    const said = Result.match(reviewed, { onFailure: (text) => text, onSuccess: () => "reviewed" })
    expect(said).toContain("the text of column 2 was not kept, and a review reads Name from it")
    expect(said).not.toContain("Aisle")
    expect(
      A.some(
        A.flatMap(given.rows, ({ cells }) => cells),
        isBlanked
      )
    ).toBe(true)
  })
})
