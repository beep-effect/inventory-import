/**
 * Which drawn column is the table's title column: the one a card is headed by, under which a group's button and the
 * totals' row count sit (decided: a group's name and the row count sit under the Name column), wherever a person
 * moved or pinned it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

/**
 * The place of the title column among the drawn columns, each given as the property it shows (none for a column the
 * screen draws, which shows no property): where the title property is drawn, else the first column (0), as before the
 * title column could be moved. A card is headed by the column at that place, a group's button and the totals' row
 * count are drawn in it.
 *
 * @category rules
 */
export const titleAt: {
  (title: string): (drawn: ReadonlyArray<O.Option<string>>) => number
  (drawn: ReadonlyArray<O.Option<string>>, title: string): number
} = dual(2, (drawn: ReadonlyArray<O.Option<string>>, title: string): number => {
  const position = A.findFirstIndex(drawn, (property) => O.exists(property, (name) => name === title))
  return O.isSome(position) ? position.value : 0
})
