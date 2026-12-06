/**
 * What the line under the toolbar says after a step of a cell's editor. The line says what happened last: a refused
 * value or a conflict it says of a cell goes once the person leaves that cell's editor with Escape or takes the stored
 * value, since nothing happened then that the line could name. A value on the line reads as its cell prints it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { CellAt, EditValue } from "@beep/table-schema/Edit"

import { heldOf } from "./EditReading.rules.ts"
import type { ReaderSettings } from "./Formatted.rules.ts"
import { printFormatted, rowContext } from "./Formatted.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import type { EditLine } from "./values/EditLine.value.ts"
import { Message } from "./values/Message.value.ts"
import { RecordTitle } from "./values/RecordTitle.value.ts"

const sameCell = S.toEquivalence(CellAt)

/**
 * The line after a cell's editor took a message: none where the line says a refusal or a conflict of that cell and the
 * message abandons the editor or takes the stored value; else the line as it was.
 *
 * @category combinators
 */
export const lineAfterStep: {
  /**
   * Data-last: the cell and the message first, for a pipe from the line.
   *
   * **Example** (Typing keeps the line)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { CellAt, RecordKey } from "@beep/table-schema/Edit"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { lineAfterStep } from "@inventory/data-table/EditLine.rules"
   * import { EditLine } from "@inventory/data-table/values/EditLine.value"
   * import { Message } from "@inventory/data-table/values/Message.value"
   *
   * const cell = CellAt.make({ row: RecordKey.make("A-1"), property: PropertyApiName.make("quantity") })
   * const line = O.some(EditLine.make({ lead: "Quantity is not a whole number.", undo: false, about: O.some(cell) }))
   * pipe(line, lineAfterStep(cell, Message.cases.Typed.make({ text: "8" }))) // => line
   * ```
   */
  (cell: CellAt, message: Message): (line: O.Option<EditLine>) => O.Option<EditLine>
  /**
   * Data-first: the line, the cell and the message.
   *
   * **Example** (Leaving the editor clears what the line said of it)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { CellAt, RecordKey } from "@beep/table-schema/Edit"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { lineAfterStep } from "@inventory/data-table/EditLine.rules"
   * import { EditLine } from "@inventory/data-table/values/EditLine.value"
   * import { Message } from "@inventory/data-table/values/Message.value"
   *
   * const cell = CellAt.make({ row: RecordKey.make("A-1"), property: PropertyApiName.make("quantity") })
   * const line = O.some(EditLine.make({ lead: "Quantity is not a whole number.", undo: false, about: O.some(cell) }))
   * lineAfterStep(line, cell, Message.cases.Abandoned.make({})) // => O.none()
   * ```
   */
  (line: O.Option<EditLine>, cell: CellAt, message: Message): O.Option<EditLine>
} = dual(3, (line: O.Option<EditLine>, cell: CellAt, message: Message): O.Option<EditLine> =>
  (Message.guards.Abandoned(message) || Message.guards.TookStored(message)) &&
  O.exists(line, (said) => O.exists(said.about, (about) => sameCell(about, cell)))
    ? O.none()
    : line
)

/**
 * A value as the row's cell would print it for a reader at a moment, by the rule the column's cell writes with and the
 * row's siblings: a cost with its symbol ("$1.005"), a count with the unit its cell shows ("1,680 BX"). None for a
 * blank, a value not of the column's own, a column whose cell prints by no rule (it draws itself), or a value the rule
 * refuses: the line then says it as the box writes it.
 *
 * @category formatting
 */
export const cellSentence: {
  /**
   * Data-last: the row, the value and the reader's settings first, for saying it in a column.
   *
   * **Example** (A blank has no sentence)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { cellSentence } from "@inventory/data-table/EditLine.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { readerSettings } from "@inventory/data-table/Formatted.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * const row: { readonly quantity: O.Option<number> } = { quantity: O.none() }
   * cellSentence(row, EditValue.cases.Blank.make({}), reading)(column) // => O.none()
   * ```
   */
  <Row>(row: Row, value: EditValue, reading: ReaderSettings): (column: ResolvedColumn<Row>) => O.Option<string>
  /**
   * Data-first: the column, the row, the value and the reader's settings.
   *
   * **Example** (A count as its cell prints it)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { cellSentence } from "@inventory/data-table/EditLine.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { readerSettings } from "@inventory/data-table/Formatted.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * cellSentence(column, { quantity: O.some(1680) }, EditValue.cases.Integer.make({ value: 1680 }), reading) // => O.some("1,680")
   * ```
   */
  <Row>(column: ResolvedColumn<Row>, row: Row, value: EditValue, reading: ReaderSettings): O.Option<string>
} = dual(4, <Row>(column: ResolvedColumn<Row>, row: Row, value: EditValue, reading: ReaderSettings): O.Option<string> =>
  O.flatMap(O.all({ rule: column.writes, held: heldOf(value) }), ({ rule, held }) =>
    Result.getSuccess(
      printFormatted({ tag: column.property.definition.dataType.type, value: held }, rule, rowContext(row, reading))
    )
  )
)

/**
 * The name a save's line gives its record: the name saved when its editor opened, the name the rows hold now, or its
 * key where no name is known.
 *
 * @category formatting
 */
export const nameOfRecord: (title: RecordTitle) => string = RecordTitle.match({
  Saved: ({ name }) => name,
  Current: ({ name }) => name,
  KeyOnly: ({ key }) => key
})
