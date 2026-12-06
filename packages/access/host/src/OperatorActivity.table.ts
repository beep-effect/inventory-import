/**
 * Account actions by a named operator, as the migrations store them: who did it, who it was about, and when.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { authChecks } from "./internal/authChecks.ts"
import { operatorActivityFields } from "./internal/operatorActivityColumns.ts"

/**
 * `operatorActivity`: one named operator's action on an account.
 *
 * @category models
 */
export const operatorActivity = sqliteTable(
  "operatorActivity",
  operatorActivityFields({ text: (name) => text(name), createdAt: date("createdAt").notNull() }),
  (t) => [
    ...authChecks({ table: "operatorActivity", columns: t }),
    index("operatorActivity_member_created_idx").on(t.memberId, t.createdAt)
  ]
)
