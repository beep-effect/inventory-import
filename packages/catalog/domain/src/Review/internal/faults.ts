/**
 * What is wrong with one cell of a row, if anything: the one check behind every kind of problem.
 * Its package's own: `Review.rules.ts` asks `fault` for each field of each row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ItemFields, maxNameLength } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { categories } from "@inventory/catalog-contract/values/Category.value"
import { Field, fieldLabels, fieldWords, requiredFields } from "@inventory/catalog-contract/values/Field.value"

import {
  canonicalTags,
  isCategory,
  isUom,
  named,
  readCount,
  readDate,
  readDecimal,
  readDimensions,
  readVendors,
  said,
  twoDigitYear,
  wasRead
} from "../CellReading.rules.ts"
import { cellValue, discontinuedYetActive, hasSpacesRound, isBlank, isSku } from "../CellRules.rules.ts"
import type { ProblemKindId } from "../values/ProblemKindId.value.ts"
import type { Context } from "./context.ts"
import { preferredOf } from "./context.ts"

/** @category models */
export type Wrong = {
  readonly kind: ProblemKindId
  readonly message: string
  readonly ask: O.Option<string>
  /** The values the field may take, when it is one of a list; empty otherwise. */
  readonly choices: ReadonlyArray<string>
}

const isName: (text: string) => boolean = S.is(ItemFields.fields.name)

/**
 * What is wrong with one value of a row, with no proposal attached yet. None when it reads as an item stores it.
 *
 * @category getters
 */
export const fault: {
  (field: Field, values: Readonly<Record<Field, string>>): (ctx: Context) => O.Option<Wrong>
  (ctx: Context, field: Field, values: Readonly<Record<Field, string>>): O.Option<Wrong>
} = dual(3, (ctx: Context, field: Field, values: Readonly<Record<Field, string>>): O.Option<Wrong> => {
  const text = values[field]
  const label = fieldLabels[field]
  // What the edit button names: "SKU" keeps its capitals.
  const asked = fieldWords[field]
  const hasColumn = A.some(ctx.mapping, (match) => match.field === field && O.isSome(matchedColumn(match)))
  const empty = isBlank(text)
  const required = A.contains(requiredFields, field)
  if (!hasColumn && required && empty) {
    return O.some({
      kind: "Column",
      message: `The file has no column for ${label}.`,
      ask: O.some(`Type the ${asked}`),
      choices: []
    })
  }
  if (empty && required)
    return O.some({ kind: "Missing", message: `${label} is empty.`, ask: O.some(`Type the ${asked}`), choices: [] })
  // One problem for the row, filed on Active: the two cells contradict each other, and that is one question.
  if (Field.is.isActive(field) && (empty || text === "true") && discontinuedYetActive(values)) {
    return O.some({
      kind: "Discontinued",
      message: `Discontinued on ${named(cellValue(values.discontinuedOn))}, yet Active is ${empty ? "empty, which means true" : "true"}. A discontinued item is not active.`,
      ask: O.some("Choose not active"),
      choices: ["true", "false"]
    })
  }
  if (empty) return O.none()
  const skuFault = (): O.Option<Wrong> => {
    if (isSku(text)) return O.none()
    return hasSpacesRound(text) && isSku(cellValue(text))
      ? O.some({ kind: "Spaces", message: `SKU ${said(text)} has spaces around it.`, ask: O.none(), choices: [] })
      : O.some({
          kind: "Sku",
          message: `SKU ${said(cellValue(text))} is not three capital letters, a hyphen and four digits, like BLT-0042.`,
          ask: O.some("Type the SKU"),
          choices: []
        })
  }
  const nameFault = (): O.Option<Wrong> => {
    if (hasSpacesRound(text))
      return O.some({ kind: "Spaces", message: `Name ${said(text)} has spaces around it.`, ask: O.none(), choices: [] })
    return !isName(text)
      ? O.some({
          kind: "Name",
          message: `Name is ${text.length} characters long. A name has at most ${maxNameLength}.`,
          ask: O.some("Shorten the name"),
          choices: []
        })
      : O.none()
  }
  const categoryFault = (): O.Option<Wrong> =>
    isCategory(text)
      ? O.none()
      : O.some({
          kind: "Category",
          message: `Category ${said(text)} is not one of the ${categories.length} categories.`,
          ask: O.some("Pick a category"),
          choices: categories
        })
  const uomFault = (): O.Option<Wrong> =>
    isUom(text)
      ? O.none()
      : O.some({
          kind: "Uom",
          message: `Unit of measure ${said(text)} is not one of ${A.join(uoms, ", ")}.`,
          ask: O.some("Pick a unit"),
          choices: uoms
        })
  const costFault = (): O.Option<Wrong> => {
    if (O.isSome(readDecimal(text))) return O.none()
    const shown = cellValue(text)
    return O.some({
      kind: "Cost",
      message: /^-\s*\$?[\d.,]+$/.test(shown)
        ? `Unit cost ${said(shown)} is below zero. A cost is 0 or more.`
        : /^\$?\d+\.\d{5,}$/.test(shown)
          ? `Unit cost ${said(shown)} has more than 4 decimals.`
          : `Unit cost ${said(shown)} is not an amount in dollars written as digits.`,
      ask: O.some("Type the unit cost"),
      choices: []
    })
  }
  const countFault = (): O.Option<Wrong> => {
    if (O.isSome(readCount(text))) return O.none()
    const shown = cellValue(text)
    return O.some({
      kind: "Number",
      message: /^\d+\.\d+$/.test(shown)
        ? `${label} ${said(shown)} is not a whole number.`
        : /^-\d/.test(shown)
          ? `${label} ${said(shown)} is below zero.`
          : `${label} ${said(shown)} is not a whole number written as digits.`,
      ask: O.some(`Type the ${asked}`),
      choices: []
    })
  }
  const booleanFault = (): O.Option<Wrong> =>
    text === "true" || text === "false"
      ? O.none()
      : O.some({
          kind: "Boolean",
          message: `${label} ${said(cellValue(text))} is not true or false.`,
          ask: O.some("Choose true or false"),
          choices: ["true", "false"]
        })
  // A cell of separators only ("|") holds no tag: it is empty, not badly written.
  const tagsFault = (): O.Option<Wrong> =>
    canonicalTags(text) === text || Str.isEmpty(canonicalTags(text))
      ? O.none()
      : O.some({
          kind: "Tags",
          message: `Tags ${said(text)} are not lower case, each once.`,
          ask: O.some("Type the tags"),
          choices: []
        })
  const dateFault = (): O.Option<Wrong> =>
    O.isSome(readDate(text))
      ? O.none()
      : O.some({
          kind: "Date",
          message: /^\d{4}-\d{2}-\d{2}$/.test(cellValue(text))
            ? `${label} ${said(cellValue(text))} is not a day on the calendar.`
            : twoDigitYear(text)
              ? `${label} “${cellValue(text)}” has a two-digit year; type it as year-month-day.`
              : `${label} ${said(cellValue(text))} is not written as year-month-day.`,
          ask: O.some("Type the date"),
          choices: []
        })
  const dimensionsFault = (): O.Option<Wrong> => {
    const read = readDimensions(text)
    return wasRead(read)
      ? O.none()
      : O.some({
          kind: "Dimensions",
          message: read.message,
          ask: O.some("Correct the dimensions, or clear them"),
          choices: []
        })
  }
  const vendorsFault = (): O.Option<Wrong> => {
    const read = readVendors(text)
    if (!wasRead(read)) {
      return O.some({
        kind: "Vendors",
        message: read.message,
        ask: O.some("Correct the vendors, or clear them"),
        choices: []
      })
    }
    const preferred = preferredOf(read.value)
    return preferred.length > 1
      ? O.some({
          kind: "Vendors",
          message: `${preferred.length} vendors are marked preferred (${A.join(
            A.map(preferred, (vendor) => named(vendor.vendorName)),
            ", "
          )}). An item has at most one.`,
          ask: O.some("Choose the preferred vendor"),
          choices: []
        })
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
