/**
 * Better Auth's `deviceCode` table for the OAuth device grant.
 *
 * @packageDocumentation
 */

import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `deviceCode`. The OAuth device grant adds `oauthClientId` and `resources` beside the code, the
 * user code and the poll clock.
 *
 * @category models
 */
export const deviceCode = sqliteTable(
  "deviceCode",
  {
    id: text("id").primaryKey(),
    deviceCode: text("deviceCode").notNull(),
    userCode: text("userCode").notNull(),
    userId: text("userId"),
    expiresAt: date("expiresAt").notNull(),
    status: text("status").notNull(),
    lastPolledAt: date("lastPolledAt"),
    pollingInterval: integer("pollingInterval"),
    clientId: text("clientId"),
    scope: text("scope"),
    oauthClientId: text("oauthClientId"),
    resources: d1ColumnKinds.json("resources")
  },
  (table) => [
    ...oauthChecks({ table: "deviceCode", columns: table }),
    uniqueIndex("deviceCode_deviceCode_uidx").on(table.deviceCode),
    uniqueIndex("deviceCode_userCode_uidx").on(table.userCode)
  ]
)
