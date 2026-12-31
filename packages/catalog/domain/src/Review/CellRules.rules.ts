/**
 * THE TEXT A FILE CELL GIVES: what the review, the match's examples, the suggester and the download of the rows not
 * imported read from a cell of the file. A cell's spaces are the person's to keep or take off (a trim is a proposal
 * shown as before and after), so the clean-ups here are a reader's, never a decode. This file is on the defaults law's
 * `exemptions` for clean-ups only; an absence or a fallback here counts as anywhere else.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { shownText } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { Field, fieldLabels, fields } from "@inventory/catalog-contract/values/Field.value"
import { Invariant } from "@inventory/kernel/Invariant"

import {
  DateReadings,
  booleanWord,
  canonicalTags,
  categoryKey,
  dateReadings,
  emptyText,
  isCategory,
  isUom,
  readDate,
  readDecimal,
  twoDigitYear
} from "./CellReading.rules.ts"
import { DateField } from "./values/DateField.value.ts"
import type { CellMarker, ReviewCell, RowToReview } from "./values/ReviewTable.value.ts"
import { CellMarker as Marker } from "./values/ReviewTable.value.ts"

/**
 * Whether the text can be stored as an SKU.
 *
 * @category predicates
 */
export const isSku = ItemFields.isSku

/**
 * The cell at a column of a row, when the row reaches that column.
 *
 * **Example** (Read no cell past the end of a short row)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { cellAt } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * const row = StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "BLT-0042", shown: O.none() })] })
 * cellAt(row, 3) // => O.none()
 * ```
 *
 * @category getters
 */
export const cellAt: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read no cell past the end of a row)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { cellAt } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * cellAt(3)(StagedRow.make({ rowNumber: 2, cells: [] }))
   * // => O.none()
   * ```
   */
  (index: number): (row: StagedRow) => O.Option<StagedCell>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read no cell past the end of a row)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { cellAt } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * cellAt(StagedRow.make({ rowNumber: 2, cells: [] }), 3)
   * // => O.none()
   * ```
   */
  (row: StagedRow, index: number): O.Option<StagedCell>
} = dual(2, (row: StagedRow, index: number): O.Option<StagedCell> => A.get(row.cells, index))

/**
 * What a cell shows, as the person reads it in the file: what Excel displays, else its text; empty for a cell the row
 * ends before.
 *
 * @category getters
 */
export const shownAt: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Preserve the displayed leading zeros)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { shownAt } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * shownAt(0)(StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "123", shown: O.some("00123") })] }))
   * // => "00123"
   * ```
   */
  (index: number): (row: StagedRow) => string
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read an empty string for an absent cell)
   *
   * ```ts
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { shownAt } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * shownAt(StagedRow.make({ rowNumber: 2, cells: [] }), 0)
   * // => ""
   * ```
   */
  (row: StagedRow, index: number): string
} = dual(2, (row: StagedRow, index: number): string =>
  O.match(cellAt(row, index), { onNone: () => emptyText, onSome: shownText })
)

/**
 * What a cell shows with the spaces round it taken off, when that is anything.
 *
 * @category getters
 */
export const filledText = (cell: StagedCell): O.Option<string> =>
  O.liftPredicate(Str.trim(shownText(cell)), Str.isNonEmpty)

/**
 * What a cell shows with the spaces round it taken off, when that is anything: none for a cell the row ends before,
 * an empty one, or one holding only spaces. For counting filled cells and for showing a few values of a column.
 *
 * **Example** (Trim a filled cell when counting what the column holds)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { filledAt } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * const row = StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "  EA ", shown: O.none() })] })
 * filledAt(row, 0) // => O.some("EA")
 * ```
 *
 * @category getters
 */
export const filledAt: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Trim a filled cell)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { filledAt } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * filledAt(0)(StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "  EA ", shown: O.none() })] }))
   * // => O.some("EA")
   * ```
   */
  (index: number): (row: StagedRow) => O.Option<string>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep an absent cell unfilled)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
   * import { filledAt } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * filledAt(StagedRow.make({ rowNumber: 2, cells: [] }), 0)
   * // => O.none()
   * ```
   */
  (row: StagedRow, index: number): O.Option<string>
} = dual(2, (row: StagedRow, index: number): O.Option<string> => O.flatMap(cellAt(row, index), filledText))

/**
 * Whether only a marker is left of a cell of a `ReviewTable`: its text was not kept, since no review reads it.
 *
 * @category predicates
 */
export const isBlanked = (cell: ReviewCell): cell is CellMarker => P.isString(cell)

/**
 * Whether a cell shows anything but spaces, for a cell that kept its text and one that left a marker alike. A cell the
 * row ends before shows nothing.
 *
 * **Example** (Count a marker as the cell it stands for)
 *
 * ```ts
 * import { isFilledAt } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * const row = { rowNumber: 2, cells: ["Filled", "Empty"] } as const
 * isFilledAt({ row, index: 0 }) // => true
 * isFilledAt({ row, index: 1 }) // => false
 * isFilledAt({ row, index: 2 }) // => false
 * ```
 *
 * @category predicates
 */
export const isFilledAt = (input: { readonly row: RowToReview; readonly index: number }): boolean =>
  O.exists(A.get(input.row.cells, input.index), (cell) =>
    isBlanked(cell) ? Marker.is.Filled(cell) : !isBlank(shownText(cell))
  )

/**
 * The cell a field is read from, when the row reaches that column.
 *
 * **Gotchas**
 *
 * A marker here is a defect. Its text was left out because no matching the table was made with gives the column to a
 * field, so whoever made the table did not know of the matching the review is under. The defect names the column and
 * the field, never what the file holds.
 *
 * **Example** (Read no cell past the end of a short row)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { keptCellAt } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * keptCellAt({ row: { rowNumber: 2, cells: [] }, index: 0, field: "sku" }) // => O.none()
 * ```
 *
 * @category getters
 */
export const keptCellAt = (input: {
  readonly row: RowToReview
  readonly index: number
  readonly field: Field
}): O.Option<StagedCell> =>
  O.map(A.get(input.row.cells, input.index), (cell) =>
    Result.getOrThrowWith(isBlanked(cell) ? Result.failVoid : Result.succeed(cell), () =>
      Invariant.make({
        message: `the text of column ${input.index + 1} was not kept, and a review reads ${fieldLabels[input.field]} from it`
      })
    )
  )

/**
 * Whether a cell says only that its row adds the file up: "Total", "Totals", "Grand total", with a colon or not.
 *
 * **Example** (Recognizing a grand total with spaces and punctuation)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { isTotalCell } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * isTotalCell(StagedCell.make({ text: " Grand Total: ", shown: O.none() }))
 * // => true
 * ```
 *
 * @category predicates
 */
export const isTotalCell = (cell: StagedCell): boolean => /^(grand\s+)?totals?:?$/i.test(Str.trim(shownText(cell)))

/**
 * Whether a text is blank: empty, or only spaces.
 *
 * @category predicates
 */
export const isBlank = (text: string): boolean => Str.isEmpty(Str.trim(text))

/** Fields read from a cell's stored text, not from what Excel shows: a cost from the digits, a date cell as ISO. */
const storedTextFields: ReadonlyArray<Field> = ["unitCost", "firstReceivedOn", "discontinuedOn"]

/**
 * The text of a cell as the review reads it for a field. A cost is read from the stored digits, so a cost Excel shows
 * as "$3.65" but stores as 3.6549 is held, not rounded, and a date cell from its stored date (ISO), whatever format
 * Excel shows it in. Everything else is what the person sees: a SKU stored as 123 with a five-digit format is
 * "00123". Spaces round a value are kept: trimming them is a proposal. A cell holding only spaces reads as empty, so
 * the screen says "Empty" instead of showing nothing.
 *
 * **Example** (Keep the displayed leading zeros of a SKU)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { reviewText } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * const cell = StagedCell.make({ text: "123", shown: O.some("00123") })
 * reviewText(O.some(cell), "sku") // => "00123"
 * ```
 *
 * @category converting
 */
export const reviewText: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read the displayed code as the SKU)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
   * import { reviewText } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * reviewText("sku")(O.some(StagedCell.make({ text: "123", shown: O.some("00123") })))
   * // => "00123"
   * ```
   */
  (field: Field): (cell: O.Option<StagedCell>) => string
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read a missing SKU as empty text)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { reviewText } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * reviewText(O.none(), "sku")
   * // => ""
   * ```
   */
  (cell: O.Option<StagedCell>, field: Field): string
} = dual(2, (cell: O.Option<StagedCell>, field: Field): string =>
  cell.pipe(
    O.map((found) => (A.contains(storedTextFields, field) ? found.text : shownText(found))),
    O.filter((text) => !isBlank(text)),
    O.match({ onNone: () => emptyText, onSome: identity })
  )
)

/**
 * Whether a field holds a date.
 *
 * @category predicates
 */
export const isDateField = DateField.is
/**
 * Whether a field holds a whole count: a quantity on hand or a reorder point.
 *
 * @category predicates
 */
export const isCountField = Field.pick(["quantityOnHand", "reorderPoint"]).is
/**
 * Whether a field holds true or false.
 *
 * @category predicates
 */
export const isBooleanField = Field.pick(["isActive", "lotTracked"]).is

/**
 * The value a cell holds without the spaces round it: what a check of the value reads, what its message quotes, and
 * what a trim proposes. The cell itself keeps its spaces until the person takes the proposal.
 *
 * **Example** (Trimming spaces around a SKU)
 *
 * ```ts
 * import { cellValue } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * cellValue(" BLT-0042 ")
 * // => "BLT-0042"
 * ```
 *
 * @category converting
 */
export const cellValue = (text: string): string => Str.trim(text)

/**
 * Whether a value has spaces round it: a SKU or a name with them is the same value written another way.
 *
 * **Example** (Detecting a leading space on a SKU)
 *
 * ```ts
 * import { hasSpacesRound } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * hasSpacesRound(" BLT-0042")
 * // => true
 * ```
 *
 * @category predicates
 */
export const hasSpacesRound = (text: string): boolean => text !== Str.trim(text)

/**
 * A SKU or a unit in capitals, the form the list and the pattern hold: what a cell in other capitals is compared as,
 * and what is proposed for it.
 *
 * **Example** (Capitalizing a SKU)
 *
 * ```ts
 * import { inCapitals } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * inCapitals("blt-0042")
 * // => "BLT-0042"
 * ```
 *
 * @category converting
 */
export const inCapitals = (text: string): string => Str.toUpperCase(text)

/**
 * The words of a name or a description, in lower case: how two cells are told to say the same thing, whatever their
 * capitals and punctuation.
 *
 * **Example** (Splitting a description into lowercase search words)
 *
 * ```ts
 * import { wordsIn } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * wordsIn("Nylon Coil, 50 m")
 * // => ["nylon", "coil", "50", "m"]
 * ```
 *
 * @category converting
 */
export const wordsIn = (text: string): ReadonlyArray<string> =>
  A.filter(Str.split(/[^a-z0-9/]+/)(Str.toLowerCase(text)), Str.isNonEmpty)

/**
 * A name read from a description by rule: its words before " for ", a comma, a full stop, a semicolon or a colon, each starting with a
 * capital. None when that leaves nothing or more than a name holds.
 *
 * **Example** (Taking a short item name from a description)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nameFromDescription } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * nameFromDescription("Nylon coil for general use.")
 * // => O.some("Nylon Coil")
 * ```
 *
 * @category converting
 */
export const nameFromDescription = (description: string): O.Option<string> => {
  const lead = Str.trim(A.headNonEmpty(Str.split(/\s+for\s+|[,.;:](?:\s|$)/i)(Str.trim(description))))
  const name = A.join(
    A.map(
      A.filter(Str.split(/\s+/)(lead), Str.isNonEmpty),
      (word) => `${Str.toUpperCase(Str.slice(0, 1)(word))}${Str.slice(1)(word)}`
    ),
    " "
  )
  return O.liftPredicate(ItemFields.isName)(name)
}

/**
 * What a typed value is stored as. A person who types "bx" means BX and one who types "yes" means true, so their own
 * typing is read through the same word lists; a value from the file is changed only through a proposal that says so.
 *
 * **Example** (Compare a unit without its casing or surrounding spaces)
 *
 * ```ts
 * import { canonical } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * canonical("uom", " bx ") // => "BX"
 * ```
 *
 * @category converting
 */
export const canonical: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Normalize a SKU with surrounding spaces)
   *
   * ```ts
   * import { canonical } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * canonical(" blt-0042 ")("sku")
   * // => "BLT-0042"
   * ```
   */
  (text: string): (field: Field) => string
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Normalize the spelling of a unit)
   *
   * ```ts
   * import { canonical } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * canonical("uom", " bx ")
   * // => "BX"
   * ```
   */
  (field: Field, text: string): string
} = dual(2, (field: Field, text: string): string => {
  const trimmed = Str.trim(text)
  const asTyped = (): string => trimmed
  const asBoolean = (): string => O.match(booleanWord(trimmed), { onNone: () => trimmed, onSome: identity })
  return Field.match(field, {
    sku: () => (isSku(Str.toUpperCase(trimmed)) ? Str.toUpperCase(trimmed) : trimmed),
    name: asTyped,
    description: () => text,
    category: () => (isCategory(categoryKey(trimmed)) ? categoryKey(trimmed) : trimmed),
    uom: () => (isUom(Str.toUpperCase(trimmed)) ? Str.toUpperCase(trimmed) : trimmed),
    unitCost: asTyped,
    quantityOnHand: asTyped,
    reorderPoint: asTyped,
    isActive: asBoolean,
    lotTracked: asBoolean,
    tags: () => canonicalTags(trimmed),
    firstReceivedOn: asTyped,
    discontinuedOn: asTyped,
    dimensions: asTyped,
    vendors: asTyped
  })
})

/**
 * True when the row says it is discontinued and active at once: a date that reads, and Active true or left empty.
 *
 * **Example** (Flag an implicit active value beside a discontinue date)
 *
 * ```ts
 * import { discontinuedYetActive } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * const values = {
 *   sku: "BLT-0008", name: "Steel bolt", category: "Components", uom: "EA", unitCost: "1.25", quantityOnHand: "8",
 *   description: "", reorderPoint: "", isActive: "", lotTracked: "", tags: "", firstReceivedOn: "",
 *   discontinuedOn: "", dimensions: "", vendors: ""
 * }
 * discontinuedYetActive({ ...values, discontinuedOn: "2024-03-01" }) // => true
 * discontinuedYetActive({ ...values, discontinuedOn: "2024-03-01", isActive: "false" }) // => false
 * ```
 *
 * @category predicates
 */
export const discontinuedYetActive = (values: R.ReadonlyRecord<Field, string>): boolean =>
  O.isSome(readDate(values.discontinuedOn)) && (isBlank(values.isActive) || values.isActive === "true")

/**
 * Whether two items of the file say the same in every field, spaces round a value apart: such rows are copies, and
 * rows that share only a SKU clash.
 *
 * **Details**
 *
 * `sameValues(row31.file, row32.file)` gives `true for a row copied with a trailing space`.
 *
 * @category predicates
 */
export const sameValues: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Treat trailing space in a copied SKU as the same value)
   *
   * ```ts
   * import { sameValues } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * const blank = {
   *   sku: "", name: "", description: "", category: "", uom: "", unitCost: "", quantityOnHand: "",
   *   reorderPoint: "", isActive: "", lotTracked: "", tags: "", firstReceivedOn: "",
   *   discontinuedOn: "", dimensions: "", vendors: ""
   * }
   * const row = { ...blank, sku: "BOLT-8" }
   * const copy = { ...blank, sku: "BOLT-8 " }
   * const after = sameValues(copy)(row)
   *
   * after // => true
   * ```
   */
  (b: R.ReadonlyRecord<Field, string>): (a: R.ReadonlyRecord<Field, string>) => boolean
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Treat trailing space in a copied SKU as the same value)
   *
   * ```ts
   * import { sameValues } from "@inventory/catalog-domain/Review/CellRules.rules"
   *
   * const blank = {
   *   sku: "", name: "", description: "", category: "", uom: "", unitCost: "", quantityOnHand: "",
   *   reorderPoint: "", isActive: "", lotTracked: "", tags: "", firstReceivedOn: "",
   *   discontinuedOn: "", dimensions: "", vendors: ""
   * }
   * const row = { ...blank, sku: "BOLT-8" }
   * const copy = { ...blank, sku: "BOLT-8 " }
   * const after = sameValues(row, copy)
   *
   * after // => true
   * ```
   */
  (a: R.ReadonlyRecord<Field, string>, b: R.ReadonlyRecord<Field, string>): boolean
} = dual(2, (a: R.ReadonlyRecord<Field, string>, b: R.ReadonlyRecord<Field, string>): boolean =>
  A.every(fields, (field) => Str.trim(a[field]) === Str.trim(b[field]))
)

// A form-only fix of one cell: the value it reads as, and the rule that says so in words.
type FormRule = { readonly to: string; readonly rule: string }

/**
 * The fixed rules' form-only reading of one cell that does not read as written, or none: spaces round a SKU or a
 * name, a listed unit or category in other capitals, a "$" before a cost, a word that can only mean true or false,
 * tags in capitals or repeated, a date written out with one reading. Each says the same thing in the form an item
 * stores, and has no second reading.
 *
 * **Example** (Offer the capitalized unit and explain the fix)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ruleFor } from "@inventory/catalog-domain/Review/CellRules.rules"
 *
 * const fix = ruleFor({ field: "uom", text: "bx" })
 * O.isSome(fix) && [fix.value.to, fix.value.rule] // => ["BX", "the same unit in capitals"]
 * ```
 *
 * @category getters
 */
export const ruleFor = (input: { readonly field: Field; readonly text: string }): O.Option<FormRule> => {
  const { field, text } = input
  const trimmed = Str.trim(text)
  if (Str.isEmpty(trimmed)) return O.none()
  const noRule = (): O.Option<FormRule> => O.none()
  const spacesRound = (fits: (value: string) => boolean) => (): O.Option<FormRule> =>
    text !== trimmed && fits(trimmed) ? O.some({ to: trimmed, rule: "spaces around the value" }) : O.none()
  const booleanForm = (): O.Option<FormRule> =>
    text === "true" || text === "false"
      ? O.none()
      : O.map(booleanWord(text), (to) => ({ to, rule: `a usual way to write ${to}` }))
  // A year written with two digits is a guess at the century: never a form-only fix, and never proposed at all.
  const dateForm = (): O.Option<FormRule> =>
    O.isSome(readDate(text)) || twoDigitYear(text)
      ? O.none()
      : DateReadings.$match(dateReadings(text), {
          None: noRule,
          DayFirst: ({ date }) =>
            O.some({ to: DateTime.formatIsoDateUtc(date), rule: "the same date written year-month-day" }),
          MonthFirst: ({ date }) =>
            O.some({ to: DateTime.formatIsoDateUtc(date), rule: "the same date written year-month-day" }),
          Both: noRule
        })
  return Field.match(field, {
    sku: spacesRound(isSku),
    name: spacesRound(ItemFields.isName),
    description: noRule,
    category: () => {
      const key = categoryKey(text)
      return !isCategory(text) && isCategory(key)
        ? O.some({ to: key, rule: "the same category in the list's own form" })
        : O.none()
    },
    uom: () => {
      const upper = Str.toUpperCase(trimmed)
      return !isUom(text) && isUom(upper) ? O.some({ to: upper, rule: "the same unit in capitals" }) : O.none()
    },
    unitCost: () => {
      const bare = Str.trim(Str.replace(/^\$/, "")(trimmed))
      return Str.startsWith("$")(trimmed) && O.isSome(readDecimal(bare))
        ? O.some({ to: bare, rule: "the same amount without the $" })
        : O.none()
    },
    quantityOnHand: noRule,
    reorderPoint: noRule,
    isActive: booleanForm,
    lotTracked: booleanForm,
    tags: () => {
      const to = canonicalTags(text)
      return to !== text && Str.isNonEmpty(to) ? O.some({ to, rule: "lower case, each tag once" }) : O.none()
    },
    firstReceivedOn: dateForm,
    discontinuedOn: dateForm,
    dimensions: noRule,
    vendors: noRule
  })
}
