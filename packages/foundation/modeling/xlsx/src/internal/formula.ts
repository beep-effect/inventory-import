/**
 * A shared formula is written once, on its first cell; the cells that share it say only which one. Each of them
 * gets the first cell's text with its relative references moved by the distance between the two cells, as Excel
 * shows it. A reference is moved wherever one stands in the text, as the reader this package replaced did.
 *
 * @packageDocumentation
 */

import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { XlsxColumn, XlsxRowNumber, columnFromLetters, columnLetters } from "../XlsxAddress.schema.ts"

const isColumn = S.is(XlsxColumn)
const isRow = S.is(XlsxRowNumber)
const reference = /(^|[^._A-Z0-9])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![_.(A-Za-z0-9])/g

/** A formula's text with every relative reference moved by a number of columns and rows.
 *
 * @category formatting
 */
export const shifted = (input: {
  readonly formula: string
  readonly columns: number
  readonly rows: number
}): string => {
  if (input.columns === 0 && input.rows === 0) return input.formula
  const { out, at } = Iterable.reduce(Str.matchAll(reference)(input.formula), { out: "", at: 0 }, (state, found) => {
    const index = found.index ?? 0
    const [whole, before = "", fixedColumn = "", letters = "", fixedRow = "", digits = ""] = found
    const column = columnFromLetters(letters)
    if (O.isNone(column)) return state
    const movedColumn = fixedColumn === "$" ? column.value : column.value + input.columns
    const movedRow = fixedRow === "$" ? Number(digits) : Number(digits) + input.rows
    if (!isColumn(movedColumn) || !isRow(movedRow)) return state
    return {
      out: `${state.out}${Str.slice(state.at, index)(input.formula)}${before}${fixedColumn}${columnLetters(movedColumn)}${fixedRow}${movedRow}`,
      at: index + whole.length
    }
  })
  return out + Str.slice(at)(input.formula)
}
