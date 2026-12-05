/**
 * The JWT key set and the OAuth provider tables Better Auth 1.7.29 adds for MCP. Both stores hold them. Dates are the
 * same ISO text columns as the other auth tables.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { session } from "./Session.table.ts"
import { user } from "./User.table.ts"

/** Better Auth model `jwks`. */
export const jwks = sqliteTable("jwks", {
  id: text("id").primaryKey(),
  publicKey: text("publicKey").notNull(),
  privateKey: text("privateKey").notNull(),
  createdAt: date("createdAt").notNull(),
  expiresAt: date("expiresAt"),
  alg: text("alg"),
  crv: text("crv")
})

/** Better Auth model `oauthClient`. */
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
    scopes: text("scopes"),
    clientCredentialsScopes: text("clientCredentialsScopes"),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    createdAt: date("createdAt"),
    updatedAt: date("updatedAt"),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: text("contacts"),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("softwareId"),
    softwareVersion: text("softwareVersion"),
    softwareStatement: text("softwareStatement"),
    redirectUris: text("redirectUris").notNull(),
    postLogoutRedirectUris: text("postLogoutRedirectUris"),
    backchannelLogoutUri: text("backchannelLogoutUri"),
    backchannelLogoutSessionRequired: integer("backchannelLogoutSessionRequired"),
    tokenEndpointAuthMethod: text("tokenEndpointAuthMethod"),
    applicationType: text("applicationType"),
    jwks: text("jwks"),
    jwksUri: text("jwksUri"),
    grantTypes: text("grantTypes"),
    responseTypes: text("responseTypes"),
    requirePKCE: integer("requirePKCE"),
    dpopBoundAccessTokens: integer("dpopBoundAccessTokens"),
    referenceId: text("referenceId"),
    metadata: text("metadata")
  },
  (t) => [index("oauthClient_userId_idx").on(t.userId)]
)

/** Better Auth model `oauthResource`. */
export const oauthResource = sqliteTable("oauthResource", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull().unique(),
  name: text("name").notNull(),
  accessTokenTtl: integer("accessTokenTtl"),
  refreshTokenTtl: integer("refreshTokenTtl"),
  signingAlgorithm: text("signingAlgorithm"),
  signingKeyId: text("signingKeyId"),
  allowedScopes: text("allowedScopes"),
  customClaims: text("customClaims"),
  dpopBoundAccessTokensRequired: integer("dpopBoundAccessTokensRequired"),
  disabled: integer("disabled"),
  createdAt: date("createdAt"),
  updatedAt: date("updatedAt"),
  policyVersion: integer("policyVersion"),
  metadata: text("metadata")
})

/** Better Auth model `oauthClientResource`. */
export const oauthClientResource = sqliteTable(
  "oauthClientResource",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resourceId")
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: text("metadata"),
    createdAt: date("createdAt")
  },
  (t) => [
    index("oauthClientResource_clientId_idx").on(t.clientId),
    index("oauthClientResource_resourceId_idx").on(t.resourceId),
    uniqueIndex("oauthClientResource_clientId_resourceId_uidx").on(t.clientId, t.resourceId)
  ]
)

/** Better Auth model `oauthRefreshToken`. */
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
    index("oauthRefreshToken_clientId_idx").on(t.clientId),
    index("oauthRefreshToken_sessionId_idx").on(t.sessionId),
    index("oauthRefreshToken_userId_idx").on(t.userId),
    index("oauthRefreshToken_authorizationCodeId_idx").on(t.authorizationCodeId)
  ]
)

/** Better Auth model `oauthAccessToken`. */
export const oauthAccessToken = sqliteTable(
  "oauthAccessToken",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("sessionId").references(() => session.id, { onDelete: "set null" }),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("referenceId"),
    authorizationCodeId: text("authorizationCodeId"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requestedUserInfoClaims"),
    refreshId: text("refreshId").references(() => oauthRefreshToken.id, { onDelete: "cascade" }),
    expiresAt: date("expiresAt").notNull(),
    createdAt: date("createdAt").notNull(),
    revoked: date("revoked"),
    confirmation: text("confirmation"),
    scopes: text("scopes").notNull()
  },
  (t) => [
    index("oauthAccessToken_clientId_idx").on(t.clientId),
    index("oauthAccessToken_sessionId_idx").on(t.sessionId),
    index("oauthAccessToken_userId_idx").on(t.userId),
    index("oauthAccessToken_authorizationCodeId_idx").on(t.authorizationCodeId),
    index("oauthAccessToken_refreshId_idx").on(t.refreshId)
  ]
)

/** Better Auth model `oauthConsent`. */
export const oauthConsent = sqliteTable(
  "oauthConsent",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("referenceId"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requestedUserInfoClaims"),
    scopes: text("scopes").notNull(),
    createdAt: date("createdAt").notNull(),
    updatedAt: date("updatedAt").notNull()
  },
  (t) => [index("oauthConsent_clientId_idx").on(t.clientId), index("oauthConsent_userId_idx").on(t.userId)]
)

/** Better Auth model `oauthClientAssertion`. */
export const oauthClientAssertion = sqliteTable("oauthClientAssertion", {
  id: text("id").primaryKey(),
  expiresAt: date("expiresAt").notNull()
})

/**
 * Better Auth model `deviceCode`. The OAuth device grant adds `oauthClientId` and `resources` beside the code, the
 * user code and the poll clock.
 */
export const deviceCode = sqliteTable(
  "deviceCode",
  {
    id: text("id").primaryKey(),
    deviceCode: text("deviceCode").notNull(),
    userCode: text("userCode").notNull(),
    userId: text("userId"),
    expiresAt: date("expiresAt").notNull(),
    status: text("status").notNull(),
    lastPolledAt: date("lastPolledAt"),
    pollingInterval: integer("pollingInterval"),
    clientId: text("clientId"),
    scope: text("scope"),
    oauthClientId: text("oauthClientId"),
    resources: text("resources")
  },
  (t) => [
    uniqueIndex("deviceCode_deviceCode_uidx").on(t.deviceCode),
    uniqueIndex("deviceCode_userCode_uidx").on(t.userCode)
  ]
)

/** The plugin tables, keyed by the model name Better Auth addresses. */
export const oauthTables = {
  jwks,
  oauthClient,
  oauthResource,
  oauthClientResource,
  oauthRefreshToken,
  oauthAccessToken,
  oauthConsent,
  oauthClientAssertion,
  deviceCode
}
