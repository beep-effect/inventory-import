/**
 * Public WebAuthn credentials on the website's D1 store.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { user } from "./User.table.ts"
import { passkeyFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth's passkey model. A credential belongs to exactly one account ({@link user}).
 *
 * @category models
 */
export const passkey = sqliteTable(
  "passkey",
  passkeyFields({
    kinds: d1ColumnKinds,
    user,
    credentialID: text("credentialID").notNull(),
    counter: integer("counter").notNull(),
    backedUp: integer("backedUp", { mode: "boolean" }).notNull()
  }),
  (table) => [
    ...oauthChecks({ table: "passkey", columns: table }),
    uniqueIndex("passkey_credentialID_uidx").on(table.credentialID),
    index("passkey_userId_idx").on(table.userId)
  ]
)
