/**
 * The site's private demo admission ledger on D1.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { user } from "./User.table.ts"
import { demoInvitationChecks } from "./internal/demoInvitationRows.ts"

/**
 * One invitation per origin and mailbox. A completed claim keeps its original identifiers when its proof rotates.
 *
 * @category models
 */
export const demoInvitation = sqliteTable(
  "demoInvitation",
  {
    invitationId: text("invitationId").primaryKey(),
    origin: text("origin").notNull(),
    email: text("email").notNull(),
    issuerId: text("issuerId").notNull(),
    userId: text("userId")
      .unique()
      .references(() => user.id),
    digest: text("digest").unique(),
    expiresAt: date("expiresAt"),
    resendAt: date("resendAt")
  },
  (t) => [
    ...demoInvitationChecks(t),
    uniqueIndex("demoInvitation_origin_email").on(t.origin, t.email),
    check("demoInvitation_expiresAt_pair", sql`(${t.digest} IS NULL) = (${t.expiresAt} IS NULL)`)
  ]
)
