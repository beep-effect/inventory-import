/**
 * One fixed order for the lists of a stored table's shape, so a shape read from a declaration and one read from a
 * database compare equal whatever order each reader met their parts in. Columns keep their stored order: it is part of
 * what is stored.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Order from "effect/Order"

import { StoredTable } from "../StoredTable.schema.ts"

/** The text a list is ordered by: its parts joined. */
const joined = (parts: ReadonlyArray<string>): string => A.join(parts, ",")

const byForeignKey = Order.mapInput(
  Order.String,
  (key: StoredTable["foreignKeys"][number]) =>
    `${joined(key.columns)}>${key.foreignTable}(${joined(key.foreignColumns)})`
)
const byIndex = Order.mapInput(Order.String, (index: StoredTable["indexes"][number]) => index.name)
const byUnique = Order.mapInput(Order.String, (unique: StoredTable["uniques"][number]) => joined(unique.columns))
const byCheck = Order.mapInput(Order.String, (check: StoredTable["checks"][number]) => check.sql)

/**
 * A shape with its foreign keys, indexes, unique constraints and checks each in one fixed order.
 *
 * @category combinators
 */
export const inOrder = (shape: StoredTable): StoredTable => {
  const { table, columns, withoutRowid } = shape
  const foreignKeys = A.sort(shape.foreignKeys, byForeignKey)
  const indexes = A.sort(shape.indexes, byIndex)
  const uniques = A.sort(shape.uniques, byUnique)
  const checks = A.sort(shape.checks, byCheck)
  return StoredTable.make({ table, columns, foreignKeys, indexes, uniques, checks, withoutRowid })
}
