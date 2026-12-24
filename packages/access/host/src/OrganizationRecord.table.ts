/**
 * Ownership survives an ordinary removal. A different organization cannot claim a recorded instance.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { sql } from "drizzle-orm"
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { checksForRow } from "@beep/d1/ViolationRules"

import { HistoricalAddress } from "@inventory/kernel/OrganizationRecords"

const checks = checksForRow({
  table: "organizationRecord",
  row: S.Struct({
    ...HistoricalAddress.fields,
    acknowledged: S.Natural.pipe(S.annotateKey({ description: "Last completed deletion pass" }))
  })
})

/**
 * Model addresses retained until each delete rewrite has finished. Founding and its projection can arrive in
 * either order, so the organization anchor is not a foreign key of a model address.
 *
 * @category models
 */
export const organizationRecord = sqliteTable(
  "organizationRecord",
  {
    organizationId: text("organizationId").notNull(),
    aggregate: text("aggregate").notNull(),
    instance: text("instance").notNull(),
    acknowledged: integer("acknowledged").notNull().default(0)
  },
  (t) => [
    ...checks(t),
    index("organizationRecord_pass_idx").on(
      t.organizationId,
      t.acknowledged,
      sql`${t.aggregate} || '/' || ${t.instance}`
    ),
    primaryKey({ columns: [t.organizationId, t.aggregate, t.instance] }),
    uniqueIndex("organizationRecord_instance_uidx").on(t.aggregate, t.instance)
  ]
)
