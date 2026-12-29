/**
 * The items of each build of the copy and the marker of the published one, in PostgreSQL.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { bigint, check, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core"

import { comparisonFormat } from "@inventory/catalog-contract/Comparison/values/ComparisonRecord.value"

/**
 * The key of the row that holds a build's coverage marker. An item's key is its SKU, which is never empty.
 *
 * @category constants
 */
export const markerKey = ""

/**
 * One row for each item of a build, and one for its marker. They share a table because a browser is sent one table,
 * and must receive the marker in the order it was committed with the items.
 *
 * **Details**
 *
 * `body` is the JSON text of the item or the marker. It is `text` because `jsonb` refuses the escapes of a NUL and an
 * unpaired surrogate, which an item's name may hold.
 *
 * @category constants
 */
export const comparisonRow = pgTable(
  "comparisonRow",
  {
    organizationId: text().notNull(),
    generation: uuid().notNull(),
    key: text().notNull(),
    position: bigint({ mode: "number" }).notNull(),
    format: integer().notNull().default(comparisonFormat),
    body: text().notNull()
  },
  (t) => [
    primaryKey({ name: "comparisonRow_pk", columns: [t.organizationId, t.generation, t.key] }),
    check("comparisonRow_position_natural", sql`${t.position} >= 0`),
    check("comparisonRow_format_known", sql`${t.format} = 1`)
  ]
)
