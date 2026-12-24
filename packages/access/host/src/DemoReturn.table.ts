/**
 * The account-only sign-in entitlement retained when a review workspace closes.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { user } from "./User.table.ts"
import { demoReturnChecks } from "./internal/demoInvitationRows.ts"

/**
 * Keep the address and cooldown. Only a fresh request can populate the short-lived proof columns.
 *
 * @category models
 */
export const demoReturn = sqliteTable(
  "demoReturn",
  {
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    origin: text("origin").notNull(),
    email: text("email").notNull(),
    digest: text("digest").unique(),
    expiresAt: date("expiresAt"),
    resendAt: date("resendAt")
  },
  (t) => [
    ...demoReturnChecks(t),
    primaryKey({ columns: [t.userId] }),
    uniqueIndex("demoReturn_origin_email").on(t.origin, t.email),
    check("demoReturn_expiresAt_pair", sql`(${t.digest} IS NULL) = (${t.expiresAt} IS NULL)`)
  ]
)
