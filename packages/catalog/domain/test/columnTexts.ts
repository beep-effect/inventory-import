/**
 * The columns' texts the stories and the Api's tests send, each written by the one encoder (`ColumnsText`) from the
 * matches of a small file, so no test holds a text no screen could send. The file: column A is headed "Name", B
 * "Cost", C "SKU", D "Unit", E "Tags", and F to J are headed by nothing the app knows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import {
  matchedByHeading,
  matchedByPerson,
  notMatched
} from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { Columns } from "@inventory/catalog-domain/Import/values/Columns.value"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"

const pick = (index: number): ColumnPick => ColumnPick.make({ index, header: `Column ${index}`, examples: [] })
const byItsHeading: {
  (index: number): (field: Field) => ColumnMatch
  (field: Field, index: number): ColumnMatch
} = dual(2, (field: Field, index: number): ColumnMatch => matchedByHeading({ field, column: pick(index) }))
const byHand: {
  (index: number): (field: Field) => ColumnMatch
  (field: Field, index: number): ColumnMatch
} = dual(2, (field: Field, index: number): ColumnMatch => matchedByPerson({ field, column: O.some(pick(index)) }))

/** What the file's headings give: five fields a column each, the other ten none found. */
const headings: ReadonlyArray<ColumnMatch> = [
  ...A.map(fields, (field) => notMatched({ field })),
  byItsHeading("name", 0),
  byItsHeading("unitCost", 1),
  byItsHeading("sku", 2),
  byItsHeading("uom", 3),
  byItsHeading("tags", 4)
]

/** The headings' matches with the given ones after them: a field's last match is the one read. */
const textOf = (...matches: ReadonlyArray<ColumnMatch>): Columns =>
  O.getOrThrow(S.encodeOption(ColumnsText)(fieldColumnsOf([...headings, ...matches])))

/** Every field as the file's headings give it. */
export const columnsByHeading = textOf()
/** The same columns, each picked by hand: the same text. */
export const columnsByHand = textOf(
  byHand("name", 0),
  byHand("unitCost", 1),
  byHand("sku", 2),
  byHand("uom", 3),
  byHand("tags", 4)
)
/** The SKU read from column A. */
export const skuInA = textOf(byHand("sku", 0))
/** The SKU read from column B. */
export const skuInB = textOf(byHand("sku", 1))
/** Tags filled by no column, on purpose. */
export const tagsNone = textOf(matchedByPerson({ field: "tags", column: O.none() }))
/** The unit cost read from a column headed "List price". */
export const unitCostListPrice = textOf(byHand("unitCost", 5))
/** The unit of measure read from a column headed "Unit". */
export const uomUnit = textOf(byHand("uom", 6))
/** The unit of measure read from a column headed "UoM". */
export const uomUoM = textOf(byHand("uom", 7))
/** The unit of measure read from a column headed "Unit of measure". */
export const uomUnitOfMeasure = textOf(byHand("uom", 8))
/** The unit of measure read from column G, and tags filled by no column, on purpose. */
export const uomUnitTagsNone = textOf(byHand("uom", 6), matchedByPerson({ field: "tags", column: O.none() }))
