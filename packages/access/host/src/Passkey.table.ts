/**
 * Public WebAuthn credentials on the website's D1 store.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { user } from "./User.table.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth's passkey model. A credential belongs to exactly one account.
 *
 * @category models
 */
export const passkey = sqliteTable(
  "passkey",
  {
    id: text("id").primaryKey(),
    name: text("name"),
    publicKey: text("publicKey").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    credentialID: text("credentialID").notNull(),
    counter: integer("counter").notNull(),
    deviceType: text("deviceType").notNull(),
    backedUp: integer("backedUp", { mode: "boolean" }).notNull(),
    transports: text("transports"),
    createdAt: date("createdAt"),
    aaguid: text("aaguid")
  },
  (table) => [
    ...oauthChecks({ table: "passkey", columns: table }),
    uniqueIndex("passkey_credentialID_uidx").on(table.credentialID),
    index("passkey_userId_idx").on(table.userId)
  ]
)
