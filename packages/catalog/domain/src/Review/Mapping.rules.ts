/**
 * Which file column fills which field: by its heading, ignoring case, spaces and punctuation, or as a person chose.
 * The one thing not to break: a heading is matched by name only, never by what the column holds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedNote } from "@inventory/catalog-contract/Staging/values/StagedNote.value"
import { Field, fields } from "@inventory/catalog-contract/values/Field.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"

import { NoteKind } from "../Reading/values/NoteKind.value.ts"
import { filledText, isBlanked, isFilledAt, isTotalCell, keptCellAt } from "./CellRules.rules.ts"
import type { RowToReview, TableToReview } from "./values/ReviewTable.value.ts"

/**
 * Maps and keeps the values that exist. Effect 4's `A.filterMap` takes a Result, not an Option.
 *
 * @category combinators
 */
export const keepSome: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Keep the values the reader found)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { keepSome } from "@inventory/catalog-domain/Review/Mapping.rules"
   *
   * keepSome((word: string) => word === "" ? O.none() : O.some(word))(["", "EA"])
   * // => ["EA"]
   * ```
   */
  <A, B>(f: (a: A, index: number) => O.Option<B>): (list: ReadonlyArray<A>) => Array<B>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep the values the reader found)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { keepSome } from "@inventory/catalog-domain/Review/Mapping.rules"
   *
   * keepSome(["", "EA"], (word) => word === "" ? O.none() : O.some(word))
   * // => ["EA"]
   * ```
   */
  <A, B>(list: ReadonlyArray<A>, f: (a: A, index: number) => O.Option<B>): Array<B>
} = dual(2, <A, B>(list: ReadonlyArray<A>, f: (a: A, index: number) => O.Option<B>): Array<B> =>
  A.getSomes(A.map(list, f))
)

const headingKey = (heading: string): string => Str.toLowerCase(Str.replace(/[^a-z0-9]/gi, "")(heading))

/**
 * The headings each field answers to, compared without case, spaces or punctuation ("Unit Cost ($)" is "unitcost").
 *
 * @category constants
 */
export const headingWords: Record<Field, ReadonlyArray<string>> = {
  sku: ["sku", "code", "itemcode", "itemsku", "partnumber", "partno"],
  name: ["name", "itemname", "item", "title"],
  description: ["description", "desc", "details"],
  category: ["category", "cat", "itemcategory"],
  uom: ["uom", "unit", "unitofmeasure", "units"],
  unitCost: ["unitcost", "cost", "unitprice", "price"],
  quantityOnHand: ["quantityonhand", "qtyonhand", "quantity", "qty", "onhand", "stock"],
  reorderPoint: ["reorderpoint", "reorderpt", "reorder", "reorderlevel"],
  isActive: ["isactive", "active"],
  lotTracked: ["lottracked", "lottracking", "islottracked"],
  tags: ["tags", "tag", "labels"],
  firstReceivedOn: ["firstreceivedon", "firstreceived", "receivedon", "received"],
  discontinuedOn: ["discontinuedon", "discontinued"],
  dimensions: ["dimensions", "dimensionsjson", "dims", "size"],
  vendors: ["vendors", "vendorsjson", "vendor", "suppliers"]
}

const answersTo = (input: { readonly field: Field; readonly heading: string }): boolean =>
  A.contains(headingWords[input.field], headingKey(input.heading))

/**
 * Whether a heading names a field of an item, whichever, as `matchColumns` compares them.
 *
 * **Example** (Compare without case, spaces or punctuation)
 *
 * ```ts
 * import { namesField } from "@inventory/catalog-domain/Review/Mapping.rules"
 *
 * namesField("Unit Cost ($)") // => true
 * namesField("List price") // => false
 * ```
 *
 * @category predicates
 */
export const namesField = (heading: string): boolean => A.some(fields, (field) => answersTo({ field, heading }))

/**
 * The rows that add the file up: the ones the reader named, and any row with a cell that says only "Total", and of
 * those only the rows with no SKU. A row with a SKU is an item, whatever its name: an item called "Total" is counted.
 * `skuColumn` is the column the SKU is read from; with none, no row has a SKU.
 *
 * @category getters
 */
export const totalRowNumbers = (input: {
  readonly table: TableToReview
  readonly skuColumn: O.Option<number>
}): ReadonlyArray<number> => {
  const { table, skuColumn } = input
  const noted = A.flatMap(table.notes, (note: StagedNote): ReadonlyArray<number> =>
    NoteKind.is.TotalRow(note.kind) ? note.rows : []
  )
  const noSku = (row: RowToReview): boolean => !O.exists(skuColumn, (index) => isFilledAt({ row, index }))
  // A cell that says "Total" always keeps its text, so a marker never stands for one.
  const saysTotal = (row: RowToReview): boolean => A.some(row.cells, (cell) => !isBlanked(cell) && isTotalCell(cell))
  return A.map(
    A.filter(table.rows, (row) => noSku(row) && (A.contains(noted, row.rowNumber) || saysTotal(row))),
    (row) => row.rowNumber
  )
}

// The column picked for a field before the file's examples are read: a person's, a heading's, or none.
type Picked = Data.TaggedEnum<{
  readonly ByPerson: { readonly field: Field; readonly column: StagedColumn }
  readonly ByHeading: { readonly field: Field; readonly column: StagedColumn }
  readonly Unmatched: { readonly field: Field }
}>
const Picked = Data.taggedEnum<Picked>()

const pickedColumn = Picked.$match({
  ByPerson: ({ column }) => O.some(column),
  ByHeading: ({ column }) => O.some(column),
  Unmatched: () => O.none<StagedColumn>()
})

/**
 * Which file column fills which field. Headings are matched by name, ignoring case, spaces and punctuation; a
 * choice the person made overrides that. A field with no column stays empty and its rows say so, instead of the app
 * guessing from the data.
 *
 * @category getters
 */
export const matchColumns = (input: {
  readonly table: TableToReview
  readonly choices: ReadonlyArray<MappingChoice>
}): ReadonlyArray<ColumnMatch> => {
  const { table } = input
  // A column a person gave to one field is not also matched to another by its heading.
  const taken = keepSome(input.choices, (choice) => choice.column)
  const picked = A.map(fields, (field): Picked => {
    const choice = A.findLast(input.choices, (candidate) => candidate.field === field)
    const byName = A.findFirst(
      table.columns,
      (column) => answersTo({ field, heading: column.label }) && !A.contains(taken, column.index)
    )
    return O.match(choice, {
      // A person's choice of no column, or of one the file no longer has, leaves the field unmatched.
      onSome: ({ column }) =>
        column.pipe(
          O.flatMap((index) => A.findFirst(table.columns, (candidate) => candidate.index === index)),
          O.match({
            onNone: () => Picked.Unmatched({ field }),
            onSome: (found) => Picked.ByPerson({ field, column: found })
          })
        ),
      onNone: () =>
        O.match(byName, {
          onNone: () => Picked.Unmatched({ field }),
          onSome: (found) => Picked.ByHeading({ field, column: found })
        })
    })
  })
  // Which rows are totals depends on the SKU's column, so the columns are picked before the examples are read.
  const skuColumn = O.flatMap(
    A.findFirst(picked, (match) => match.field === "sku"),
    (match) => O.map(pickedColumn(match), (found) => found.index)
  )
  const totals = totalRowNumbers({ table, skuColumn })
  const itemRows = A.filter(table.rows, (row) => !A.contains(totals, row.rowNumber))
  const pick = ({ column, field }: { readonly column: StagedColumn; readonly field: Field }): ColumnPick =>
    ColumnPick.make({
      index: column.index,
      header: column.label,
      examples: A.take(
        A.dedupe(
          A.filterMap(
            itemRows,
            Filter.fromPredicateOption((row) => O.flatMap(keptCellAt({ row, index: column.index, field }), filledText))
          )
        ),
        3
      )
    })
  return A.map(
    picked,
    Picked.$match({
      ByPerson: ({ field, column }): ColumnMatch =>
        ColumnMatch.cases.Person.make({ field, column: O.some(pick({ field, column })) }),
      ByHeading: ({ field, column }): ColumnMatch =>
        ColumnMatch.cases.Heading.make({ field, column: pick({ field, column }) }),
      Unmatched: ({ field }): ColumnMatch => ColumnMatch.cases.None.make({ field })
    })
  )
}
