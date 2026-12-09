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
 * @category rules
 */
export const theirValue: {
  (options: O.Option<ReadonlyArray<string>>): (stored: EditValue) => O.Option<EditValue>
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
            // The option after the stored one, round to the first; a value not among the options stays.
            onSome: (listed) =>
              A.match(listed, {
                onEmpty: () => value,
                onNonEmpty: (some) =>
                  O.match(
                    A.findFirstIndex(some, (option) => option === value),
                    {
                      onNone: () => value,
                      onSome: (index) => A.headNonEmpty(A.rotate(some, -(index + 1)))
                    }
                  )
              })
          })
        })
      )
  })
)
