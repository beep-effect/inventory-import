/**
 * Better Auth's `oauthConsent` table for MCP.
 *
 * @packageDocumentation
 */

import { index, sqliteTable } from "drizzle-orm/sqlite-core"

import { oauthClient } from "./OauthClient.table.ts"
import { user } from "./User.table.ts"
import { oauthConsentFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthConsent`. Each consent references a client in {@link oauthClient} and optionally an
 * account in {@link user}.
 *
 * @category models
 */
export const oauthConsent = sqliteTable(
  "oauthConsent",
  oauthConsentFields({ kinds: d1ColumnKinds, oauthClient, user }),
  (t) => [
    ...oauthChecks({ table: "oauthConsent", columns: t }),
    index("oauthConsent_clientId_idx").on(t.clientId),
    index("oauthConsent_userId_idx").on(t.userId)
  ]
)
