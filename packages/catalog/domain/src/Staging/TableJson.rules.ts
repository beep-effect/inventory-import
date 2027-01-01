/**
 * A staged file as the JSON `StagedTable` writes, in pieces of UTF-8, so that a file is answered without its whole table
 * in memory. The one thing not to break: the pieces put end to end are that JSON, character for character.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { maxStoredRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

const { notes, ...beforeRows } = StagedHead.fields
const encodeFront = S.encodeEffect(S.fromJsonString(S.Struct(beforeRows)))
const encodeBack = S.encodeEffect(S.fromJsonString(S.Struct({ notes })))
/** The bound `StagedTable` puts on its rows, for a file whose rows are counted and not held. */
const checkCount = S.decodeEffect(S.Int.check(S.isLessThanOrEqualTo(maxStoredRows)))

const encoder = new TextEncoder()
const utf8 = (text: string): Uint8Array => encoder.encode(text)

/**
 * What is kept of one range of a file's rows: how many there are, and their JSON in UTF-8 without the brackets.
 *
 * @category models
 */
export interface RowsJson {
  readonly count: number
  readonly json: Uint8Array
}

/**
 * Writes one range of rows as the JSON they have inside a staged table.
 *
 * **When to use**
 *
 * Use on each range as it is read, so that its rows can be dropped before the next is read. `tableJsonOf` puts the
 * ranges together.
 *
 * **Example** (One row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { rowsJsonOf } from "@inventory/catalog-domain/Staging/TableJson.rules"
 *
 * const row = StagedRow.make({ rowNumber: 2, cells: [StagedCell.make({ text: "5 €", shown: O.none() })] })
 * const { json } = Effect.runSync(rowsJsonOf([row]))
 *
 * new TextDecoder().decode(json) // => `{"rowNumber":2,"cells":[{"text":"5 €"}]}`
 * ```
 *
 * @category getters
 */
export const rowsJsonOf = Effect.fnUntraced(function* (
  rows: ReadonlyArray<StagedRow>
): Effect.fn.Return<RowsJson, S.SchemaError> {
  const json = yield* StagedRow.Collection.FromJson.encodeEffect(rows)
  return { count: rows.length, json: utf8(Str.slice(1, -1)(json)) }
})

/**
 * Puts a file's head and its ranges of rows together as the JSON of the staged table, in pieces to send one after
 * another.
 *
 * **Details**
 *
 * It fails where `StagedTable` would refuse the file for its number of rows. The bytes of a range are handed on as they
 * are, never copied into one text.
 *
 * **Example** (A file with no row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { tableJsonOf } from "@inventory/catalog-domain/Staging/TableJson.rules"
 *
 * const head = StagedHead.make({
 *   fileName: "items.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })]
 * })
 * const pieces = Effect.runSync(tableJsonOf({ head, ranges: [] }))
 *
 * pieces.length // => 2
 * ```
 *
 * @see {@link rowsJsonOf} for the ranges
 * @category getters
 */
export const tableJsonOf = Effect.fnUntraced(function* ({
  head,
  ranges
}: {
  readonly head: StagedHead
  readonly ranges: ReadonlyArray<RowsJson>
}): Effect.fn.Return<ReadonlyArray<Uint8Array>, S.SchemaError> {
  yield* checkCount(Num.sumAll(A.map(ranges, ({ count }) => count)))
  const front = yield* encodeFront(head)
  const back = yield* encodeBack(head)
  const filled = A.filter(ranges, ({ count }) => count > 0)
  return [
    utf8(`${Str.slice(0, -1)(front)},"rows":[`),
    ...A.flatMap(filled, ({ json }, index) => (index === 0 ? [json] : [utf8(","), json])),
    utf8(`],${Str.slice(1)(back)}`)
  ]
})
