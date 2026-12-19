/**
 * How D1 writes each kind of Better Auth column, for the shared column builders in `authColumns.ts`. The one thing not
 * to break: each kind is its own builder chain, so the tables keep the exact column types their migrations store.
 *
 * @packageDocumentation
 */

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { integer, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

/** A reference to another D1 table's column, by the column's name on this one. */
interface Link {
  readonly name: string
  readonly target: () => AnySQLiteColumn
}

/**
 * Better Auth's column kinds on D1: JSON is stored as text, a flag as an integer, and an instant as ISO text
 * through {@link date}.
 *
 * **Details**
 *
 * D1 refreshes no `updatedAt` itself, so `stamped` is a required instant that Better Auth writes on each update.
 *
 * **Gotchas**
 *
 * The Relations v2 Drizzle adapter hands a list or an object to the column as it is, on every provider. A `json`
 * column therefore encodes it to JSON text itself (Drizzle's `mode: "json"`); D1 refuses an array bound as a value.
 *
 * @category constants
 */
export const d1ColumnKinds = {
  id: (name: string) => text(name).primaryKey(),
  text: (name: string) => text(name),
  required: (name: string) => text(name).notNull(),
  unique: (name: string) => text(name).unique(),
  requiredUnique: (name: string) => text(name).notNull().unique(),
  int: (name: string) => integer(name),
  count: (name: string) => integer(name).notNull().default(0),
  flag: (name: string) => integer(name),
  json: (name: string) => text(name, { mode: "json" }),
  requiredJson: (name: string) => text(name, { mode: "json" }).notNull(),
  instant: (name: string) => date(name),
  requiredInstant: (name: string) => date(name).notNull(),
  stamped: (name: string) => date(name).notNull(),
  ownedBy: (link: Link) => text(link.name).notNull().references(link.target, { onDelete: "cascade" }),
  optionallyOwnedBy: (link: Link) => text(link.name).references(link.target, { onDelete: "cascade" }),
  clearedWith: (link: Link) => text(link.name).references(link.target, { onDelete: "set null" })
}
