/**
 * Better Auth's `oauthRefreshToken` table for MCP.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { oauthClient } from "./OauthClient.table.ts"
import { session } from "./Session.table.ts"
import { user } from "./User.table.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthRefreshToken`.
 *
 * @category models
 */
export const oauthRefreshToken = sqliteTable(
  "oauthRefreshToken",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("sessionId").references(() => session.id, { onDelete: "set null" }),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("referenceId"),
    authorizationCodeId: text("authorizationCodeId"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requestedUserInfoClaims"),
    expiresAt: date("expiresAt").notNull(),
    createdAt: date("createdAt").notNull(),
    revoked: date("revoked"),
    rotatedAt: date("rotatedAt"),
    rotationReplayResponse: text("rotationReplayResponse"),
    rotationReplayExpiresAt: date("rotationReplayExpiresAt"),
    authTime: date("authTime"),
    confirmation: text("confirmation"),
    scopes: text("scopes").notNull()
  },
  (t) => [
    ...oauthChecks({ table: "oauthRefreshToken", columns: t }),
    index("oauthRefreshToken_clientId_idx").on(t.clientId),
    index("oauthRefreshToken_sessionId_idx").on(t.sessionId),
    index("oauthRefreshToken_userId_idx").on(t.userId),
    index("oauthRefreshToken_authorizationCodeId_idx").on(t.authorizationCodeId)
  ]
)
