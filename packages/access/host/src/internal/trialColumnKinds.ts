/**
 * How the PostgreSQL authentication trial writes each kind of Better Auth column, for the shared column builders in
 * `authColumns.ts`. The one thing not to break: each kind is its own builder chain, so the trial's tables keep the
 * exact column types its relations read.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"
import { boolean, integer, jsonb, text, timestamp } from "drizzle-orm/pg-core"

/** A reference to another PostgreSQL table's column, by the column's name on this one. */
interface Link {
  readonly name: string
  readonly target: () => AnyPgColumn
}

/**
 * Better Auth's column kinds on PostgreSQL: JSON is `jsonb`, a flag a `boolean`, and an instant a `timestamp`.
 *
 * **Details**
 *
 * `stamped` is a required timestamp the database moves to the current time on each update.
 *
 * @category constants
 */
export const trialColumnKinds = {
  id: (name: string) => text(name).primaryKey(),
  text: (name: string) => text(name),
  required: (name: string) => text(name).notNull(),
  unique: (name: string) => text(name).unique(),
  requiredUnique: (name: string) => text(name).notNull().unique(),
  int: (name: string) => integer(name),
  count: (name: string) => integer(name).notNull().default(0),
  flag: (name: string) => boolean(name),
  json: (name: string) => jsonb(name),
  requiredJson: (name: string) => jsonb(name).notNull(),
  instant: (name: string) => timestamp(name),
  requiredInstant: (name: string) => timestamp(name).notNull(),
  stamped: (name: string) =>
    timestamp(name)
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
      .notNull(),
  ownedBy: (link: Link) => text(link.name).notNull().references(link.target, { onDelete: "cascade" }),
  optionallyOwnedBy: (link: Link) => text(link.name).references(link.target, { onDelete: "cascade" }),
  clearedWith: (link: Link) => text(link.name).references(link.target, { onDelete: "set null" })
}
