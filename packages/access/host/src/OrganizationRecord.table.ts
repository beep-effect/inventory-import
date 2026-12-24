/**
 * Ownership survives an ordinary removal. A different organization cannot claim a recorded instance.
 *
 * @packageDocumentation
 */

import { primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { checksForRow } from "@beep/d1/ViolationRules"

import { OrganizationRecordKey } from "@inventory/kernel/OrganizationRecords"

const checks = checksForRow({ table: "organizationRecord", row: OrganizationRecordKey })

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
    instance: text("instance").notNull()
  },
  (t) => [
    ...checks(t),
    primaryKey({ columns: [t.organizationId, t.aggregate, t.instance] }),
    uniqueIndex("organizationRecord_instance_uidx").on(t.aggregate, t.instance)
  ]
)
