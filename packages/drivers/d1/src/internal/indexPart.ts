/**
 * One part of an index's key read from its text, as `D1Test.storedShape` and `declaredShape` both read it: a column of
 * the table, with its collation and order, or an expression in its written form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { IndexPart } from "../StoredTable.schema.ts"
import { sqlText } from "./sqlText.ts"

/**
 * An index part's text, and the names of its table's columns.
 *
 * @category models
 */
export interface PartIn {
  readonly text: string
  readonly columns: ReadonlyArray<string>
}

const orderAtEnd = / (ASC|DESC)$/iu
const descendingWord = /^DESC$/iu
const collationAtEnd = / COLLATE (\w+)$/iu
const bareName = /^[A-Za-z_][A-Za-z0-9_]*$/u

/**
 * One index part read from its text: a trailing `ASC` or `DESC` is its order; then a column of the table, with a
 * trailing `COLLATE <name>` as its collation (left out when none), or else an expression in its written form.
 *
 * @category converting
 */
export const partOf = ({ text, columns }: PartIn): IndexPart => {
  const written = sqlText(text, columns)
  const order = O.fromNullishOr(orderAtEnd.exec(written))
  const descending = O.exists(order, (found) =>
    O.exists(O.fromNullishOr(found[1]), (word) => descendingWord.test(word))
  )
  const unordered = O.match(order, { onNone: () => written, onSome: (found) => Str.takeLeft(written, found.index) })
  const collated = O.fromNullishOr(collationAtEnd.exec(unordered))
  const target = O.match(collated, { onNone: () => unordered, onSome: (found) => Str.takeLeft(unordered, found.index) })
  const column = bareName.test(target) && A.contains(columns, target)
  return column
    ? IndexPart.cases.Column.make({
        name: target,
        ...R.getSomes({ collation: O.flatMap(collated, (found) => O.fromNullishOr(found[1])) }),
        descending
      })
    : IndexPart.cases.Expression.make({ sql: unordered, descending })
}
