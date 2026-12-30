/**
 * The items of each build of the copy and the marker of the published one, in PostgreSQL.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { bigint, check, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core"

import { comparisonFormat } from "@inventory/catalog-contract/Comparison/values/ComparisonRecord.value"

/**
 * The name an item is stored under. A marker is stored under the organization's id alone, so the two never meet.
 *
 * @category converting
 */
export const itemName = ({ organizationId, sku }: { readonly organizationId: string; readonly sku: string }): string =>
  `${organizationId}/${sku}`

/**
 * One row for each item of a build, and one for its marker. They share a table because a browser is sent one table,
 * and must receive the marker in the order it was committed with the items.
 *
 * **Details**
 *
 * A browser reads `kind`, `item`, `generation` and `body` as they stand here, so their names and what they hold are
 * the feed's own form.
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
    kind: text({ enum: ["Item", "Coverage"] }).notNull(),
    item: text().notNull(),
    position: bigint({ mode: "number" }).notNull(),
    format: integer().notNull().default(comparisonFormat),
    body: text().notNull()
  },
  (t) => [
    primaryKey({ name: "comparisonRow_pk", columns: [t.organizationId, t.generation, t.item] }),
    check("comparisonRow_kind_known", sql`${t.kind} in ('Item', 'Coverage')`),
    check("comparisonRow_position_natural", sql`${t.position} >= 0`),
    check("comparisonRow_format_known", sql`${t.format} = 1`)
  ]
)
