/**
 * Account actions by a named operator, as the migrations store them: who did it, who it was about, and when.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { authChecks } from "./internal/authChecks.ts"

/**
 * `operatorActivity`: one named operator's action on an account.
 *
 * @category models
 */
export const operatorActivity = sqliteTable(
  "operatorActivity",
  {
    id: text("id").primaryKey(),
    operatorId: text("operatorId").notNull(),
    operatorName: text("operatorName").notNull(),
    memberId: text("memberId").notNull(),
    memberName: text("memberName").notNull(),
    action: text("action").notNull(),
    createdAt: date("createdAt").notNull()
  },
  (t) => [
    ...authChecks({ table: "operatorActivity", columns: t }),
    index("operatorActivity_member_created_idx").on(t.memberId, t.createdAt)
  ]
)
