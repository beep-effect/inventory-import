/**
 * The organization plugin's `invitation` table, as the migrations store it. The app adds people from People and sends
 * no invitation, so the table is kept for the plugin; its indexes are the ones Better Auth's performance guide asks for.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "./Organization.table.ts"
import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"
import { invitationFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"

/**
 * An invitation for an email address to join the referenced {@link organization}.
 *
 * @category models
 */
export const invitation = sqliteTable(
  "invitation",
  invitationFields({ kinds: d1ColumnKinds, status: text("status").notNull(), organization, user }),
  (t) => [
    ...authChecks({ table: "invitation", columns: t }),
    index("invitation_organizationId_idx").on(t.organizationId),
    index("invitation_email_idx").on(t.email)
  ]
)
