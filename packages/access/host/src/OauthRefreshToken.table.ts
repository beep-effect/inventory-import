/**
 * Better Auth's `oauthRefreshToken` table for MCP.
 *
 * @packageDocumentation
 */

import { index, sqliteTable } from "drizzle-orm/sqlite-core"

import { oauthClient } from "./OauthClient.table.ts"
import { session } from "./Session.table.ts"
import { user } from "./User.table.ts"
import { oauthRefreshTokenFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * An `oauthRefreshToken` belongs to an {@link oauthClient} and a {@link user}. Ending the issuing
 * {@link session} clears the reference and keeps the token.
 *
 * @category models
 */
export const oauthRefreshToken = sqliteTable(
  "oauthRefreshToken",
  oauthRefreshTokenFields({ kinds: d1ColumnKinds, oauthClient, session, user }),
  (t) => [
    ...oauthChecks({ table: "oauthRefreshToken", columns: t }),
    index("oauthRefreshToken_clientId_idx").on(t.clientId),
    index("oauthRefreshToken_sessionId_idx").on(t.sessionId),
    index("oauthRefreshToken_userId_idx").on(t.userId),
    index("oauthRefreshToken_authorizationCodeId_idx").on(t.authorizationCodeId)
  ]
)
