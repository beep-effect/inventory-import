/**
 * What is wrong with one cell of a row, if anything: the one check behind every kind of problem.
 * Its package's own: `Review.rules.ts` asks `fault` for each field of each row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Str from "effect/String"

import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { ItemFields, maxNameLength } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { categories } from "@inventory/catalog-contract/values/Category.value"
import { Field, fieldWords, requiredFields } from "@inventory/catalog-contract/values/Field.value"

import {
  canonicalTags,
  isCategory,
  isUom,
  readCount,
  readDate,
  readDecimal,
  readDimensions,
  readVendors,
  twoDigitYear,
  wasRead
} from "../CellReading.rules.ts"
import { cellValue, discontinuedYetActive, hasSpacesRound, isBlank, isSku } from "../CellRules.rules.ts"
import type { ProblemKindId } from "../values/ProblemKindId.value.ts"
import type { Context } from "./context.ts"
import { preferredOf } from "./context.ts"

export type Wrong = Data.TaggedEnum<{
  readonly Replace: { readonly kind: ProblemKindId; readonly reason: RowReason; readonly ask: string }
  readonly Pick: {
    readonly kind: ProblemKindId
    readonly reason: RowReason
    readonly ask: string
    readonly choices: ReadonlyArray<string>
  }
  readonly Formatting: { readonly kind: ProblemKindId; readonly reason: RowReason }
}>

/**
 * The possible ways to settle a field that needs attention.
 *
 * @category constructors
 */
export const Wrong = Data.taggedEnum<Wrong>()

const isName: (text: string) => boolean = ItemFields.isName

/** What a cell of a required field that is empty answers: no column matched to the field, or the value missing. */
const absentFault = (cell: {
  readonly ctx: Context
  readonly field: Field
  readonly text: string
  readonly asked: string
}): O.Option<Wrong> => {
  const { ctx, field, text, asked } = cell
  const hasColumn = A.some(ctx.mapping, (match) => match.field === field && O.isSome(matchedColumn(match)))
  const empty = isBlank(text)
  const required = A.contains(requiredFields, field)
  if (!hasColumn && required && empty) {
    return O.some(
      Wrong.Replace({
        kind: "Column",
        reason: RowReason.cases.NoColumn.make({ field }),
        ask: `Type the ${asked}`
      })
    )
  }
  if (empty && required)
    return O.some(
      Wrong.Replace({
        kind: "Missing",
        reason: RowReason.cases.Missing.make({ field }),
        ask: `Type the ${asked}`
      })
    )
  return O.none()
}

/**
 * The one problem a row whose Active cell contradicts its discontinued date has, filed on Active: the two cells
 * contradict each other, and that is one question.
 */
const discontinuedFault = (cell: {
  readonly field: Field
  readonly text: string
  readonly values: R.ReadonlyRecord<Field, string>
}): O.Option<Wrong> => {
  const { field, text, values } = cell
  const empty = isBlank(text)
  if (Field.is.isActive(field) && (empty || text === "true") && discontinuedYetActive(values)) {
    return O.some(
      Wrong.Pick({
        kind: "Discontinued",
        reason: empty
          ? RowReason.cases.DiscontinuedImplicit.make({ date: cellValue(values.discontinuedOn) })
          : RowReason.cases.DiscontinuedActive.make({ date: cellValue(values.discontinuedOn) }),
        ask: "Choose not active",
        choices: ["true", "false"]
      })
    )
  }
  return O.none()
}

/**
 * What is wrong with one value of a row, with no proposal attached yet. None when it reads as an item stores it.
 *
 * **Example** (Flag a required SKU with no matched column)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 *
 * import * as English from "@beep/locale/English"
 * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * const table = StagedTable.make({
 *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
 *   rows: [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
 * })
 * const after = review({
 *   table, formatters: English.formatters, choices: [], decisions: {},
 *   storedItems: [], takenKeys: [], createdIds: [], suggestions: [], itemsOf: itemsOfRow
 * })
 *
 * const reasons = after.rows[0]?.reasons ?? []
 * A.some(reasons, (reason) => reason._tag === "NoColumn" && reason.field === "sku") // => true
 * ```
 *
 * @category getters
 */
export const fault: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Flag a required SKU with no matched column)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as A from "effect/Array"
   * import * as English from "@beep/locale/English"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
   * import { makeContext } from "./context.ts"
   * import { fault } from "./faults.ts"
   *
   * const table = StagedTable.make({
   *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
   *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
   *   rows: [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
   * })
   * const context = makeContext({
   *   table, formatters: English.formatters, choices: [], storedItems: [], takenKeys: [], suggestions: [], itemsOf: () => []
   * })
   * const row = O.getOrThrow(A.head(context.rows))
   * const after = fault("sku", row.file)(context)
   *
   * O.isSome(after) && after.value.kind // => "Column"
   * ```
   */
  (field: Field, values: R.ReadonlyRecord<Field, string>): (ctx: Context) => O.Option<Wrong>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Flag a required SKU with no matched column)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as A from "effect/Array"
   * import * as English from "@beep/locale/English"
   * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
   * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
   * import { makeContext } from "./context.ts"
   * import { fault } from "./faults.ts"
   *
   * const table = StagedTable.make({
   *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
   *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
   *   rows: [StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
   * })
   * const context = makeContext({
   *   table, formatters: English.formatters, choices: [], storedItems: [], takenKeys: [], suggestions: [], itemsOf: () => []
   * })
   * const row = O.getOrThrow(A.head(context.rows))
   * const after = fault(context, "sku", row.file)
   *
   * O.isSome(after) && after.value.kind // => "Column"
   * ```
   */
  (ctx: Context, field: Field, values: R.ReadonlyRecord<Field, string>): O.Option<Wrong>
} = dual(3, (ctx: Context, field: Field, values: R.ReadonlyRecord<Field, string>): O.Option<Wrong> => {
  const text = values[field]
  // What the edit button names: "SKU" keeps its capitals.
  const asked = fieldWords[field]
  const absent = absentFault({ ctx, field, text, asked })
  if (O.isSome(absent)) return absent
  const contradiction = discontinuedFault({ field, text, values })
  if (O.isSome(contradiction)) return contradiction
  if (isBlank(text)) return O.none()
  const skuFault = (): O.Option<Wrong> => {
    if (isSku(text)) return O.none()
    return hasSpacesRound(text) && isSku(cellValue(text))
      ? O.some(
          Wrong.Formatting({
            kind: "Spaces",
            reason: RowReason.cases.Spaces.make({ field, cell: text })
          })
        )
      : O.some(
          Wrong.Replace({
            kind: "Sku",
            reason: RowReason.cases.InvalidSku.make({ cell: cellValue(text) }),
            ask: "Type the SKU"
          })
        )
  }
  const nameFault = (): O.Option<Wrong> => {
    if (hasSpacesRound(text))
      return O.some(
        Wrong.Formatting({
          kind: "Spaces",
          reason: RowReason.cases.Spaces.make({ field, cell: text })
        })
      )
    return !isName(text)
      ? O.some(
          Wrong.Replace({
            kind: "Name",
            reason: RowReason.cases.LongName.make({ length: text.length, maximum: maxNameLength }),
            ask: "Shorten the name"
          })
        )
      : O.none()
  }
  const categoryFault = (): O.Option<Wrong> =>
    isCategory(text)
      ? O.none()
      : O.some(
          Wrong.Pick({
            kind: "Category",
            reason: RowReason.cases.InvalidCategory.make({ cell: text, count: categories.length }),
            ask: "Pick a category",
            choices: categories
          })
        )
  const uomFault = (): O.Option<Wrong> =>
    isUom(text)
      ? O.none()
      : O.some(
          Wrong.Pick({
            kind: "Uom",
            reason: RowReason.cases.InvalidUnit.make({ cell: text, units: uoms }),
            ask: "Pick a unit",
            choices: uoms
          })
        )
  const costFault = (): O.Option<Wrong> => {
    if (O.isSome(readDecimal(text))) return O.none()
    const shown = cellValue(text)
    return O.some(
      Wrong.Replace({
        kind: "Cost",
        reason: /^-\s*\$?[\d.,]+$/.test(shown)
          ? RowReason.cases.NegativeCost.make({ cell: shown })
          : /^\$?\d+\.\d{5,}$/.test(shown)
            ? RowReason.cases.CostPrecision.make({ cell: shown })
            : RowReason.cases.InvalidCost.make({ cell: shown }),
        ask: "Type the unit cost"
      })
    )
  }
  const countFault = (): O.Option<Wrong> => {
    if (O.isSome(readCount(text))) return O.none()
    const shown = cellValue(text)
    return O.some(
      Wrong.Replace({
        kind: "Number",
        reason: /^\d+\.\d+$/.test(shown)
          ? RowReason.cases.FractionalCount.make({ field, cell: shown })
          : /^-\d/.test(shown)
            ? RowReason.cases.NegativeCount.make({ field, cell: shown })
            : RowReason.cases.InvalidCount.make({ field, cell: shown }),
        ask: `Type the ${asked}`
      })
    )
  }
  const booleanFault = (): O.Option<Wrong> =>
    text === "true" || text === "false"
      ? O.none()
      : O.some(
          Wrong.Pick({
            kind: "Boolean",
            reason: RowReason.cases.InvalidBoolean.make({ field, cell: cellValue(text) }),
            ask: "Choose true or false",
            choices: ["true", "false"]
          })
        )
  // A cell of separators only ("|") holds no tag: it is empty, not badly written.
  const tagsFault = (): O.Option<Wrong> =>
    canonicalTags(text) === text || Str.isEmpty(canonicalTags(text))
      ? O.none()
      : O.some(
          Wrong.Replace({
            kind: "Tags",
            reason: RowReason.cases.InvalidTags.make({ cell: text }),
            ask: "Type the tags"
          })
        )
  const dateFault = (): O.Option<Wrong> =>
    O.isSome(readDate(text))
      ? O.none()
      : O.some(
          Wrong.Replace({
            kind: "Date",
            reason: /^\d{4}-\d{2}-\d{2}$/.test(cellValue(text))
              ? RowReason.cases.ImpossibleDay.make({ field, cell: cellValue(text) })
              : twoDigitYear(text)
                ? RowReason.cases.ShortYear.make({ field, raw: cellValue(text) })
                : RowReason.cases.InvalidDay.make({ field, cell: cellValue(text) }),
            ask: "Type the date"
          })
        )
  const dimensionsFault = (): O.Option<Wrong> => {
    const read = readDimensions(text)
    return wasRead(read)
      ? O.none()
      : O.some(
          Wrong.Replace({
            kind: "Dimensions",
            reason: read.reason,
            ask: "Correct the dimensions, or clear them"
          })
        )
  }
  const vendorsFault = (): O.Option<Wrong> => {
    const read = readVendors(text)
    if (!wasRead(read)) {
      return O.some(
        Wrong.Replace({
          kind: "Vendors",
          reason: read.reason,
          ask: "Correct the vendors, or clear them"
        })
      )
    }
    const preferred = preferredOf(read.value)
    return A.isReadonlyArrayNonEmpty(preferred) && preferred.length > 1
      ? O.some(
          Wrong.Replace({
            kind: "Vendors",
            reason: RowReason.cases.PreferredVendors.make({
              names: A.map(preferred, (vendor) => vendor.vendorName)
            }),
            ask: "Choose the preferred vendor"
          })
        )
      : O.none()
  }
  const noFault = (): O.Option<Wrong> => O.none()
  return Field.match(field, {
    sku: skuFault,
    name: nameFault,
    description: noFault,
    category: categoryFault,
    uom: uomFault,
    unitCost: costFault,
    quantityOnHand: countFault,
    reorderPoint: countFault,
    isActive: booleanFault,
    lotTracked: booleanFault,
    tags: tagsFault,
    firstReceivedOn: dateFault,
    discontinuedOn: dateFault,
    dimensions: dimensionsFault,
    vendors: vendorsFault
  })
})
