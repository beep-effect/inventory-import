/**
 * A departure stays closed through a retry, until the final cleanup transaction.
 *
 * @packageDocumentation
 */

import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { checksForRow } from "@beep/d1/ViolationRules"

import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"

import { organization } from "./Organization.table.ts"

const checks = checksForRow({ table: "organizationDeparture", row: DepartureRequest })

/**
 * The operator's confirmation, kept until the organization is deleted.
 *
 * @category models
 */
export const organizationDeparture = sqliteTable(
  "organizationDeparture",
  {
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    slug: text("slug").notNull()
  },
  (t) => [...checks(t), primaryKey({ columns: [t.organizationId] })]
)
