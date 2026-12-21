/**
 * Better Auth's `oauthClient` table for MCP.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { user } from "./User.table.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthClient`. Its lists and its metadata are {@link d1ColumnKinds} `json` columns, which write
 * JSON text.
 *
 * @category models
 */
export const oauthClient = sqliteTable(
  "oauthClient",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId").notNull().unique(),
    clientSecret: text("clientSecret"),
    clientDiscoveryId: text("clientDiscoveryId"),
    disabled: integer("disabled"),
    skipConsent: integer("skipConsent"),
    enableEndSession: integer("enableEndSession"),
    subjectType: text("subjectType"),
    scopes: d1ColumnKinds.json("scopes"),
    clientCredentialsScopes: d1ColumnKinds.json("clientCredentialsScopes"),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    createdAt: date("createdAt"),
    updatedAt: date("updatedAt"),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: d1ColumnKinds.json("contacts"),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("softwareId"),
    softwareVersion: text("softwareVersion"),
    softwareStatement: text("softwareStatement"),
    redirectUris: d1ColumnKinds.requiredJson("redirectUris"),
    postLogoutRedirectUris: d1ColumnKinds.json("postLogoutRedirectUris"),
    backchannelLogoutUri: text("backchannelLogoutUri"),
    backchannelLogoutSessionRequired: integer("backchannelLogoutSessionRequired"),
    tokenEndpointAuthMethod: text("tokenEndpointAuthMethod"),
    applicationType: text("applicationType"),
    jwks: text("jwks"),
    jwksUri: text("jwksUri"),
    grantTypes: d1ColumnKinds.json("grantTypes"),
    responseTypes: d1ColumnKinds.json("responseTypes"),
    requirePKCE: integer("requirePKCE"),
    dpopBoundAccessTokens: integer("dpopBoundAccessTokens"),
    referenceId: text("referenceId"),
    metadata: d1ColumnKinds.json("metadata")
  },
  (t) => [...oauthChecks({ table: "oauthClient", columns: t }), index("oauthClient_userId_idx").on(t.userId)]
)
