/**
 * Better Auth's `oauthAccessToken` table for MCP.
 *
 * @packageDocumentation
 */

import { index, sqliteTable } from "drizzle-orm/sqlite-core"

import { oauthClient } from "./OauthClient.table.ts"
import { oauthRefreshToken } from "./OauthRefreshToken.table.ts"
import { session } from "./Session.table.ts"
import { user } from "./User.table.ts"
import { oauthAccessTokenFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthAccessToken`. Each token references an {@link oauthClient} and can also reference a
 * {@link session}, a {@link user} and an {@link oauthRefreshToken}.
 *
 * @category models
 */
export const oauthAccessToken = sqliteTable(
  "oauthAccessToken",
  oauthAccessTokenFields({ kinds: d1ColumnKinds, oauthClient, session, user, oauthRefreshToken }),
  (t) => [
    ...oauthChecks({ table: "oauthAccessToken", columns: t }),
    index("oauthAccessToken_clientId_idx").on(t.clientId),
    index("oauthAccessToken_sessionId_idx").on(t.sessionId),
    index("oauthAccessToken_userId_idx").on(t.userId),
    index("oauthAccessToken_authorizationCodeId_idx").on(t.authorizationCodeId),
    index("oauthAccessToken_refreshId_idx").on(t.refreshId)
  ]
)
