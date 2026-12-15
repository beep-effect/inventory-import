/**
 * What the harness works out, pure: the value it saves in a cell as someone else would. A day the calendar picks is
 * read and written by the date filter's own rules (`dateOfDay`, and `formatFilterDate` of `@inventory/ui`'s data table).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { EditValue } from "@beep/table-schema/Edit"

import { harnessWords } from "./EditWords.data.ts"

/**
 * The value the harness saves in a cell as someone else would, from the value stored: a whole number one more, a yes
 * or no turned over, the next of a list of values (round to the first), a text with "(theirs)" after it. None for a
 * value it has no rule for (a blank, a decimal, a day, a value not of the column's own).
 *
 * @category constructors
 */
export const theirValue: {
  /**
   * Data-last: the column's listed values first, for a pipe from the stored value.
   *
   * **Example** (A yes or no turned over)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { theirValue } from "@inventory/data-table/CellEditor.rules"
   *
   * pipe(EditValue.cases.Boolean.make({ value: true }), theirValue(O.none())) // => O.some(EditValue.cases.Boolean.make({ value: false }))
   * ```
   */
  (options: O.Option<ReadonlyArray<string>>): (stored: EditValue) => O.Option<EditValue>
  /**
   * Data-first: the stored value and the column's listed values.
   *
   * **Example** (A whole number one more)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { EditValue } from "@beep/table-schema/Edit"
   * import { theirValue } from "@inventory/data-table/CellEditor.rules"
   *
   * theirValue(EditValue.cases.Integer.make({ value: 8 }), O.none()) // => O.some(EditValue.cases.Integer.make({ value: 9 }))
   * ```
   */
  (stored: EditValue, options: O.Option<ReadonlyArray<string>>): O.Option<EditValue>
} = dual(2, (stored: EditValue, options: O.Option<ReadonlyArray<string>>): O.Option<EditValue> =>
  EditValue.match(stored, {
    Blank: () => O.none(),
    NotOwn: () => O.none(),
    Decimal: () => O.none(),
    Date: () => O.none(),
    Integer: ({ value }) => O.some(EditValue.cases.Integer.make({ value: value + 1 })),
    Boolean: ({ value }) => O.some(EditValue.cases.Boolean.make({ value: !value })),
    String: ({ value }) =>
      O.some(
        EditValue.cases.String.make({
          value: O.match(options, {
            onNone: () => `${value} ${harnessWords.theirs}`,
            onSome: (listed) =>
              // The option after the cell's own, round to the first; a value the list does not hold stays.
              O.match(
                A.findFirstIndex(listed, (option) => option === value),
                {
                  onNone: () => value,
                  onSome: (index) => A.getUnsafe(listed, (index + 1) % listed.length)
                }
              )
          })
        })
      )
  })
)
