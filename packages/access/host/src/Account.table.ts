/**
 * Better Auth's `account` table, as the migrations store it: how a user signs in (a password, here), deleted with
 * its {@link user} row.
 *
 * @packageDocumentation
 */

import { index, sqliteTable } from "drizzle-orm/sqlite-core"

import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"
import { accountFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"

/**
 * `account`: one way a {@link user} signs in.
 *
 * @category models
 */
export const account = sqliteTable("account", accountFields({ kinds: d1ColumnKinds, user }), (t) => [
  ...authChecks({ table: "account", columns: t }),
  index("account_userId_idx").on(t.userId)
])
