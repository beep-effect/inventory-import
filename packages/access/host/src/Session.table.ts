/**
 * Better Auth's `session` table, as the migrations store it: one signed-in browser, deleted with its account in
 * {@link user}.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"
import { sessionFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"

/**
 * `session`: one signed-in browser, and the organization it acts in. {@link sessionFields} defines the shared
 * columns, including the reference to the owning {@link user}.
 *
 * @category models
 */
export const session = sqliteTable(
  "session",
  {
    ...sessionFields({ kinds: d1ColumnKinds, user }),
    impersonatedBy: text("impersonatedBy"),
    impersonatorName: text("impersonatorName"),
    activeTeamId: text("activeTeamId")
  },
  (t) => [...authChecks({ table: "session", columns: t }), index("session_userId_idx").on(t.userId)]
)
