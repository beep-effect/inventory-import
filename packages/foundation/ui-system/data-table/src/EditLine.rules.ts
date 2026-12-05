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
import { printFormatted, readerSettings, rowContext } from "./Formatted.rules.ts"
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
  (cell: CellAt, message: Message): (line: O.Option<EditLine>) => O.Option<EditLine>
  (line: O.Option<EditLine>, cell: CellAt, message: Message): O.Option<EditLine>
} = dual(3, (line: O.Option<EditLine>, cell: CellAt, message: Message): O.Option<EditLine> =>
  (Message.guards.Abandoned(message) || Message.guards.TookStored(message)) &&
  O.exists(line, (said) => O.exists(said.about, (about) => sameCell(about, cell)))
    ? O.none()
    : line
)

/**
 * A value as the row's cell would print it, by the rule the column's cell writes with and the row's siblings: a cost
 * with its symbol ("$1.005"), a count with the unit its cell shows ("1,680 BX"). None for a blank, a value not of the
 * column's own, a column whose cell prints by no rule (it draws itself), or a value the rule refuses: the line then
 * says it as the box writes it.
 *
 * @category formatting
 */
export const cellSentence: {
  <Row>(row: Row, value: EditValue): (column: ResolvedColumn<Row>) => O.Option<string>
  <Row>(column: ResolvedColumn<Row>, row: Row, value: EditValue): O.Option<string>
} = dual(3, <Row>(column: ResolvedColumn<Row>, row: Row, value: EditValue): O.Option<string> =>
  O.flatMap(O.all({ rule: column.writes, held: heldOf(value) }), ({ rule, held }) =>
    Result.getSuccess(
      printFormatted(
        { tag: column.property.definition.dataType.type, value: held },
        rule,
        rowContext(row, readerSettings())
      )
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
