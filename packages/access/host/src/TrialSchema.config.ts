/**
 * Drizzle declarations for the dedicated PostgreSQL authentication trial. Access keeps product membership and
 * historical member IDs in D1.
 *
 * @packageDocumentation
 */

import { defineRelationsPart, sql } from "drizzle-orm"
import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core"

import { Shipped } from "@beep/locale/LocaleTag"

import { operatorActivityFields } from "./internal/operatorActivityColumns.ts"

/**
 * One existing sign-in account and its verification state.
 *
 * @category constants
 */
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  username: text("username").unique(),
  twoFactorEnabled: boolean("twoFactorEnabled").default(false),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("createdAt").notNull(),
  updatedAt: timestamp("updatedAt")
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
  language: text("language", { enum: Shipped.literals }),
  timeZone: text("timeZone"),
  role: text("role"),
  banned: boolean("banned").default(false),
  banReason: text("banReason"),
  banExpires: timestamp("banExpires"),
  stripeCustomerId: text("stripeCustomerId")
})

/**
 * Immutable account-level evidence for an operator's authenticator reset.
 *
 * @category constants
 */
export const accountRecovery = pgTable(
  "accountRecovery",
  {
    id: text("id").primaryKey(),
    memberId: text("memberId").notNull(),
    operatorId: text("operatorId").notNull(),
    operatorName: text("operatorName").notNull(),
    createdAt: timestamp("createdAt", { withTimezone: true }).notNull()
  },
  (table) => [index("accountRecovery_member_created_idx").on(table.memberId, table.createdAt)]
)

/**
 * An account action by a named operator, naming the operator and the person.
 *
 * @category constants
 */
export const operatorActivity = pgTable(
  "operatorActivity",
  operatorActivityFields({ text: (name) => text(name), createdAt: timestamp("createdAt").notNull() }),
  (table) => [index("operatorActivity_member_created_idx").on(table.memberId, table.createdAt)]
)

/**
 * Columns shared by the session table and the directory's updatable session view.
 *
 * @category constructors
 */
export const sessionColumns = () => ({
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("createdAt").notNull(),
  updatedAt: timestamp("updatedAt")
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  activeOrganizationId: text("activeOrganizationId"),
  activeTeamId: text("activeTeamId"),
  impersonatedBy: text("impersonatedBy"),
  impersonatorName: text("impersonatorName")
})

/**
 * A browser session and the organization selected for that session.
 *
 * @category constants
 */
export const session = pgTable("session", sessionColumns(), (table) => [index("session_userId_idx").on(table.userId)])

/**
 * The credential or provider link used to authenticate an account.
 *
 * @category constants
 */
export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("accountId").notNull(),
    providerId: text("providerId").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
    refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt")
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
      .notNull()
  },
  (table) => [index("account_userId_idx").on(table.userId)]
)

/**
 * A member’s encrypted authenticator secret, recovery codes and verification state.
 *
 * @category constants
 */
export const twoFactor = pgTable(
  "twoFactor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backupCodes").notNull(),
    userId: text("userId")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failedVerificationCount").default(0),
    lockedUntil: timestamp("lockedUntil")
  },
  (table) => [index("twoFactor_secret_idx").on(table.secret)]
)

/**
 * A WebAuthn credential registered by a member for this Inventory host.
 *
 * @category constants
 */
export const passkey = pgTable(
  "passkey",
  {
    id: text("id").primaryKey(),
    name: text("name"),
    publicKey: text("publicKey").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    credentialID: text("credentialID").notNull().unique(),
    counter: bigint("counter", { mode: "number" }).notNull(),
    deviceType: text("deviceType").notNull(),
    backedUp: boolean("backedUp").notNull(),
    transports: text("transports"),
    createdAt: timestamp("createdAt"),
    aaguid: text("aaguid")
  },
  (table) => [index("passkey_userId_idx").on(table.userId)]
)

/**
 * An expiring verification record used when redeeming a sign-in code.
 *
 * @category constants
 */
export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt")
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
      .notNull()
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
)

/**
 * An organization's OIDC or SAML provider. Sign-in uses it only after `domainVerified` is set.
 *
 * @category constants
 */
export const ssoProvider = pgTable("ssoProvider", {
  id: text("id").primaryKey(),
  issuer: text("issuer").notNull(),
  oidcConfig: text("oidcConfig"),
  samlConfig: text("samlConfig"),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  providerId: text("providerId").notNull().unique(),
  organizationId: text("organizationId"),
  domain: text("domain").notNull(),
  domainVerified: boolean("domainVerified")
})

/**
 * The organization model expected by the pinned auth adapter. The trial reads its product roster from D1.
 *
 * @category constants
 */
export const organization = pgTable(
  "organization",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    logo: text("logo"),
    createdAt: timestamp("createdAt").notNull(),
    metadata: text("metadata"),
    defaultLanguage: text("defaultLanguage", { enum: Shipped.literals }),
    stripeCustomerId: text("stripeCustomerId")
  },
  (table) => [uniqueIndex("organization_slug_uidx").on(table.slug)]
)

/**
 * The organization's subscription, recorded from Stripe's webhook.
 *
 * @category constants
 */
export const subscription = pgTable("subscription", {
  id: text("id").primaryKey(),
  plan: text("plan").notNull(),
  referenceId: text("referenceId").notNull(),
  stripeCustomerId: text("stripeCustomerId"),
  stripeSubscriptionId: text("stripeSubscriptionId"),
  status: text("status").notNull().default("incomplete"),
  periodStart: timestamp("periodStart"),
  periodEnd: timestamp("periodEnd"),
  trialStart: timestamp("trialStart"),
  trialEnd: timestamp("trialEnd"),
  cancelAtPeriodEnd: boolean("cancelAtPeriodEnd").notNull().default(false),
  cancelAt: timestamp("cancelAt"),
  canceledAt: timestamp("canceledAt"),
  endedAt: timestamp("endedAt"),
  seats: integer("seats"),
  billingInterval: text("billingInterval"),
  stripeScheduleId: text("stripeScheduleId"),
  createdAt: timestamp("createdAt"),
  updatedAt: timestamp("updatedAt")
})

/**
 * The membership model expected by the pinned auth adapter. D1 owns product grants.
 *
 * @category constants
 */
export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").default("member").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    name: text("name"),
    definedRole: text("definedRole")
  },
  (table) => [index("member_organizationId_idx").on(table.organizationId), index("member_userId_idx").on(table.userId)]
)

/**
 * Invitations described by the organization plugin in its generated schema.
 *
 * @category constants
 */
export const invitation = pgTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").default("pending").notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    inviterId: text("inviterId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    teamId: text("teamId")
  },
  (table) => [
    index("invitation_organizationId_idx").on(table.organizationId),
    index("invitation_email_idx").on(table.email)
  ]
)

/**
 * A named group of one organization's members. It grants nothing on items or imports.
 *
 * @category constants
 */
export const team = pgTable(
  "team",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    memberCount: integer("memberCount").notNull().default(0),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt")
  },
  (table) => [index("team_organizationId_idx").on(table.organizationId)]
)

/**
 * One sign-in account in one team.
 *
 * @category constants
 */
export const teamMember = pgTable(
  "teamMember",
  {
    id: text("id").primaryKey(),
    teamId: text("teamId")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    membershipKey: text("membershipKey").unique(),
    createdAt: timestamp("createdAt").notNull()
  },
  (table) => [index("teamMember_teamId_idx").on(table.teamId), index("teamMember_userId_idx").on(table.userId)]
)

/**
 * An admin-defined role. `base` is admin, editor or viewer. `permission` is the plugin permissions it keeps.
 *
 * @category constants
 */
export const organizationRole = pgTable(
  "organizationRole",
  {
    id: text("id").primaryKey(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    permission: text("permission").notNull(),
    base: text("base").notNull(),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    updatedAt: timestamp("updatedAt")
  },
  (table) => [
    index("organizationRole_organizationId_idx").on(table.organizationId),
    index("organizationRole_role_idx").on(table.role)
  ]
)

/**
 * The provisioning domain bound to a directory connection.
 *
 * @category constants
 */
export const scimConnectionBinding = pgTable(
  "scimConnectionBinding",
  {
    id: text("id").primaryKey(),
    connectionId: text("connectionId").notNull(),
    connectionKey: text("connectionKey").notNull().unique(),
    provisioningDomainId: text("provisioningDomainId").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    decommissionedAt: timestamp("decommissionedAt"),
    decommissionStatus: text("decommissionStatus").default("active").notNull(),
    decommissionCursorUserId: text("decommissionCursorUserId"),
    decommissionReconciledUserCount: integer("decommissionReconciledUserCount").default(0).notNull(),
    decommissionBatchCount: integer("decommissionBatchCount").default(0).notNull(),
    decommissionRevision: integer("decommissionRevision").default(0).notNull(),
    decommissionCompletedAt: timestamp("decommissionCompletedAt"),
    decommissionLeaseId: text("decommissionLeaseId"),
    decommissionLeaseExpiresAt: timestamp("decommissionLeaseExpiresAt")
  },
  (table) => [index("scimConnectionBinding_connectionId_idx").on(table.connectionId)]
)

/**
 * The retained identity of a removed directory resource.
 *
 * @category constants
 */
export const scimIdentityTombstone = pgTable(
  "scimIdentityTombstone",
  {
    id: text("id").primaryKey(),
    connectionId: text("connectionId").notNull(),
    provisioningDomainId: text("provisioningDomainId").notNull(),
    externalId: text("externalId").notNull(),
    externalIdKey: text("externalIdKey").notNull().unique(),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    profile: text("profile").notNull(),
    deletedAt: timestamp("deletedAt").notNull()
  },
  (table) => [
    index("scimIdentityTombstone_connectionId_idx").on(table.connectionId),
    index("scimIdentityTombstone_provisioningDomainId_idx").on(table.provisioningDomainId),
    index("scimIdentityTombstone_userId_idx").on(table.userId)
  ]
)

/**
 * The subject that joins a directory resource to a sign-in account.
 *
 * @category constants
 */
export const scimSubject = pgTable(
  "scimSubject",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    profileSourceId: text("profileSourceId"),
    revision: integer("revision").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt").notNull()
  },
  (table) => [index("scimSubject_profileSourceId_idx").on(table.profileSourceId)]
)

/**
 * The user resource and its current state at a particular directory.
 *
 * @category constants
 */
export const scimUser = pgTable(
  "scimUser",
  {
    id: text("id").primaryKey(),
    connectionId: text("connectionId").notNull(),
    provisioningDomainId: text("provisioningDomainId").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    connectionUserKey: text("connectionUserKey").notNull().unique(),
    userName: text("userName").notNull(),
    userNameKey: text("userNameKey").notNull().unique(),
    primaryEmail: text("primaryEmail").notNull(),
    workEmailValueIndex: text("workEmailValueIndex").notNull(),
    emailValueIndex: text("emailValueIndex").notNull(),
    displayName: text("displayName").notNull(),
    formattedName: text("formattedName").notNull(),
    givenName: text("givenName"),
    familyName: text("familyName"),
    serializedEmails: text("serializedEmails").notNull(),
    serializedAttributes: text("serializedAttributes"),
    externalId: text("externalId"),
    externalIdKey: text("externalIdKey").unique(),
    active: boolean("active").notNull(),
    orderKey: text("orderKey").notNull().unique(),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt").notNull()
  },
  (table) => [
    index("scimUser_connectionId_idx").on(table.connectionId),
    index("scimUser_provisioningDomainId_idx").on(table.provisioningDomainId),
    index("scimUser_userId_idx").on(table.userId)
  ]
)

/**
 * The effective grant projected from a directory assignment.
 *
 * @category constants
 */
export const scimProjectionGrant = pgTable(
  "scimProjectionGrant",
  {
    id: text("id").primaryKey(),
    connectionId: text("connectionId").notNull(),
    provisioningDomainId: text("provisioningDomainId").notNull(),
    scimUserId: text("scimUserId")
      .notNull()
      .references(() => scimUser.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceKind: text("sourceKind").notNull(),
    sourceId: text("sourceId").notNull(),
    sourceValue: text("sourceValue"),
    role: text("role").notNull(),
    grantKey: text("grantKey").notNull().unique(),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt").notNull()
  },
  (table) => [
    index("scimProjectionGrant_connectionId_idx").on(table.connectionId),
    index("scimProjectionGrant_provisioningDomainId_idx").on(table.provisioningDomainId),
    index("scimProjectionGrant_scimUserId_idx").on(table.scimUserId),
    index("scimProjectionGrant_userId_idx").on(table.userId)
  ]
)

/**
 * A group supplied by the directory connection.
 *
 * @category constants
 */
export const scimGroup = pgTable(
  "scimGroup",
  {
    id: text("id").primaryKey(),
    connectionId: text("connectionId").notNull(),
    provisioningDomainId: text("provisioningDomainId").notNull(),
    revision: integer("revision").default(0).notNull(),
    displayName: text("displayName").notNull(),
    displayNameKey: text("displayNameKey").notNull().unique(),
    externalId: text("externalId"),
    externalIdKey: text("externalIdKey").unique(),
    orderKey: text("orderKey").notNull().unique(),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt").notNull()
  },
  (table) => [
    index("scimGroup_connectionId_idx").on(table.connectionId),
    index("scimGroup_provisioningDomainId_idx").on(table.provisioningDomainId)
  ]
)

/**
 * Membership of a directory subject in a provisioned group.
 *
 * @category constants
 */
export const scimGroupMember = pgTable(
  "scimGroupMember",
  {
    id: text("id").primaryKey(),
    connectionId: text("connectionId").notNull(),
    groupId: text("groupId")
      .notNull()
      .references(() => scimGroup.id, { onDelete: "cascade" }),
    scimUserId: text("scimUserId")
      .notNull()
      .references(() => scimUser.id, { onDelete: "cascade" }),
    membershipKey: text("membershipKey").notNull().unique(),
    createdAt: timestamp("createdAt").notNull()
  },
  (table) => [
    index("scimGroupMember_connectionId_idx").on(table.connectionId),
    index("scimGroupMember_groupId_idx").on(table.groupId),
    index("scimGroupMember_scimUserId_idx").on(table.scimUserId)
  ]
)

/**
 * Request counts for Better Auth’s rate limits.
 *
 * @category constants
 */
export const rateLimit = pgTable("rateLimit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("lastRequest", { mode: "number" }).notNull()
})

/**
 * Better Auth model `apikey`: one organization key, stored hashed.
 *
 * @category constants
 */
export const apikey = pgTable(
  "apikey",
  {
    id: text("id").primaryKey(),
    configId: text("configId").notNull(),
    name: text("name"),
    start: text("start"),
    referenceId: text("referenceId").notNull(),
    prefix: text("prefix"),
    key: text("key").notNull(),
    refillInterval: integer("refillInterval"),
    refillAmount: integer("refillAmount"),
    lastRefillAt: timestamp("lastRefillAt"),
    enabled: boolean("enabled"),
    rateLimitEnabled: boolean("rateLimitEnabled"),
    rateLimitTimeWindow: integer("rateLimitTimeWindow"),
    rateLimitMax: integer("rateLimitMax"),
    requestCount: integer("requestCount"),
    remaining: integer("remaining"),
    lastRequest: timestamp("lastRequest"),
    expiresAt: timestamp("expiresAt"),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt").notNull(),
    permissions: text("permissions"),
    metadata: text("metadata")
  },
  (table) => [
    index("apikey_configId_idx").on(table.configId),
    index("apikey_referenceId_idx").on(table.referenceId),
    index("apikey_key_idx").on(table.key)
  ]
)

/**
 * Better Auth model `jwks`.
 *
 * @category constants
 */
export const jwks = pgTable("jwks", {
  id: text("id").primaryKey(),
  publicKey: text("publicKey").notNull(),
  privateKey: text("privateKey").notNull(),
  createdAt: timestamp("createdAt").notNull(),
  expiresAt: timestamp("expiresAt"),
  alg: text("alg"),
  crv: text("crv")
})

/**
 * Better Auth model `oauthClient`.
 *
 * @category constants
 */
export const oauthClient = pgTable(
  "oauthClient",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId").notNull().unique(),
    clientSecret: text("clientSecret"),
    clientDiscoveryId: text("clientDiscoveryId"),
    disabled: boolean("disabled"),
    skipConsent: boolean("skipConsent"),
    enableEndSession: boolean("enableEndSession"),
    subjectType: text("subjectType"),
    scopes: jsonb("scopes"),
    clientCredentialsScopes: jsonb("clientCredentialsScopes"),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt"),
    updatedAt: timestamp("updatedAt"),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: jsonb("contacts"),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("softwareId"),
    softwareVersion: text("softwareVersion"),
    softwareStatement: text("softwareStatement"),
    redirectUris: jsonb("redirectUris").notNull(),
    postLogoutRedirectUris: jsonb("postLogoutRedirectUris"),
    backchannelLogoutUri: text("backchannelLogoutUri"),
    backchannelLogoutSessionRequired: boolean("backchannelLogoutSessionRequired"),
    tokenEndpointAuthMethod: text("tokenEndpointAuthMethod"),
    applicationType: text("applicationType"),
    jwks: text("jwks"),
    jwksUri: text("jwksUri"),
    grantTypes: jsonb("grantTypes"),
    responseTypes: jsonb("responseTypes"),
    requirePKCE: boolean("requirePKCE"),
    dpopBoundAccessTokens: boolean("dpopBoundAccessTokens"),
    referenceId: text("referenceId"),
    metadata: jsonb("metadata")
  },
  (table) => [index("oauthClient_userId_idx").on(table.userId)]
)

/**
 * Better Auth model `oauthResource`.
 *
 * @category constants
 */
export const oauthResource = pgTable("oauthResource", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull().unique(),
  name: text("name").notNull(),
  accessTokenTtl: integer("accessTokenTtl"),
  refreshTokenTtl: integer("refreshTokenTtl"),
  signingAlgorithm: text("signingAlgorithm"),
  signingKeyId: text("signingKeyId"),
  allowedScopes: jsonb("allowedScopes"),
  customClaims: jsonb("customClaims"),
  dpopBoundAccessTokensRequired: boolean("dpopBoundAccessTokensRequired"),
  disabled: boolean("disabled"),
  createdAt: timestamp("createdAt"),
  updatedAt: timestamp("updatedAt"),
  policyVersion: integer("policyVersion"),
  metadata: jsonb("metadata")
})

/**
 * Better Auth model `oauthClientResource`.
 *
 * @category constants
 */
export const oauthClientResource = pgTable(
  "oauthClientResource",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resourceId")
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("createdAt")
  },
  (table) => [
    index("oauthClientResource_clientId_idx").on(table.clientId),
    index("oauthClientResource_resourceId_idx").on(table.resourceId),
    uniqueIndex("oauthClientResource_clientId_resourceId_uidx").on(table.clientId, table.resourceId)
  ]
)

/**
 * Better Auth model `oauthRefreshToken`.
 *
 * @category constants
 */
export const oauthRefreshToken = pgTable(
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
    resources: jsonb("resources"),
    requestedUserInfoClaims: jsonb("requestedUserInfoClaims"),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    revoked: timestamp("revoked"),
    rotatedAt: timestamp("rotatedAt"),
    rotationReplayResponse: text("rotationReplayResponse"),
    rotationReplayExpiresAt: timestamp("rotationReplayExpiresAt"),
    authTime: timestamp("authTime"),
    confirmation: jsonb("confirmation"),
    scopes: jsonb("scopes").notNull()
  },
  (table) => [
    index("oauthRefreshToken_clientId_idx").on(table.clientId),
    index("oauthRefreshToken_sessionId_idx").on(table.sessionId),
    index("oauthRefreshToken_userId_idx").on(table.userId),
    index("oauthRefreshToken_authorizationCodeId_idx").on(table.authorizationCodeId)
  ]
)

/**
 * Better Auth model `oauthAccessToken`.
 *
 * @category constants
 */
export const oauthAccessToken = pgTable(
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
    resources: jsonb("resources"),
    requestedUserInfoClaims: jsonb("requestedUserInfoClaims"),
    refreshId: text("refreshId").references(() => oauthRefreshToken.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    revoked: timestamp("revoked"),
    confirmation: jsonb("confirmation"),
    scopes: jsonb("scopes").notNull()
  },
  (table) => [
    index("oauthAccessToken_clientId_idx").on(table.clientId),
    index("oauthAccessToken_sessionId_idx").on(table.sessionId),
    index("oauthAccessToken_userId_idx").on(table.userId),
    index("oauthAccessToken_authorizationCodeId_idx").on(table.authorizationCodeId),
    index("oauthAccessToken_refreshId_idx").on(table.refreshId)
  ]
)

/**
 * Better Auth model `oauthConsent`.
 *
 * @category constants
 */
export const oauthConsent = pgTable(
  "oauthConsent",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("referenceId"),
    resources: jsonb("resources"),
    requestedUserInfoClaims: jsonb("requestedUserInfoClaims"),
    scopes: jsonb("scopes").notNull(),
    createdAt: timestamp("createdAt").notNull(),
    updatedAt: timestamp("updatedAt").notNull()
  },
  (table) => [index("oauthConsent_clientId_idx").on(table.clientId), index("oauthConsent_userId_idx").on(table.userId)]
)

/**
 * Better Auth model `oauthClientAssertion`.
 *
 * @category constants
 */
export const oauthClientAssertion = pgTable("oauthClientAssertion", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull()
})

/**
 * Better Auth model `deviceCode`. The OAuth device grant adds `oauthClientId` and `resources` beside the code, the
 * user code and the poll clock.
 *
 * @category constants
 */
export const deviceCode = pgTable(
  "deviceCode",
  {
    id: text("id").primaryKey(),
    deviceCode: text("deviceCode").notNull(),
    userCode: text("userCode").notNull(),
    userId: text("userId"),
    expiresAt: timestamp("expiresAt").notNull(),
    status: text("status").notNull(),
    lastPolledAt: timestamp("lastPolledAt"),
    pollingInterval: integer("pollingInterval"),
    clientId: text("clientId"),
    scope: text("scope"),
    oauthClientId: text("oauthClientId"),
    resources: jsonb("resources")
  },
  (table) => [
    uniqueIndex("deviceCode_deviceCode_uidx").on(table.deviceCode),
    uniqueIndex("deviceCode_userCode_uidx").on(table.userCode)
  ]
)

/**
 * Relations used by the pinned adapter for PostgreSQL authentication and directory records.
 *
 * @category constants
 */
export const authRelations = defineRelationsPart(
  {
    user,
    session,
    account,
    twoFactor,
    passkey,
    verification,
    organization,
    member,
    invitation,
    team,
    teamMember,
    organizationRole,
    scimConnectionBinding,
    scimIdentityTombstone,
    scimSubject,
    scimUser,
    scimProjectionGrant,
    scimGroup,
    scimGroupMember,
    rateLimit,
    apikey,
    jwks,
    oauthClient,
    oauthResource,
    oauthClientResource,
    oauthRefreshToken,
    oauthAccessToken,
    oauthConsent,
    oauthClientAssertion,
    deviceCode
  },
  (r) => ({
    user: {
      sessions: r.many.session({
        from: r.user.id,
        to: r.session.userId
      }),
      passkeys: r.many.passkey({ from: r.user.id, to: r.passkey.userId }),
      twoFactor: r.one.twoFactor({ from: r.user.id, to: r.twoFactor.userId }),
      accounts: r.many.account({
        from: r.user.id,
        to: r.account.userId
      }),
      members: r.many.member({
        from: r.user.id,
        to: r.member.userId
      }),
      invitations: r.many.invitation({
        from: r.user.id,
        to: r.invitation.inviterId
      }),
      scimIdentityTombstones: r.many.scimIdentityTombstone({
        from: r.user.id,
        to: r.scimIdentityTombstone.userId
      }),
      scimSubject: r.one.scimSubject({
        from: r.user.id,
        to: r.scimSubject.userId
      }),
      scimUsers: r.many.scimUser({
        from: r.user.id,
        to: r.scimUser.userId
      }),
      scimProjectionGrants: r.many.scimProjectionGrant({
        from: r.user.id,
        to: r.scimProjectionGrant.userId
      })
    },
    passkey: { user: r.one.user({ from: r.passkey.userId, to: r.user.id }) },
    twoFactor: {
      user: r.one.user({ from: r.twoFactor.userId, to: r.user.id })
    },
    session: {
      user: r.one.user({ from: r.session.userId, to: r.user.id })
    },
    account: {
      user: r.one.user({ from: r.account.userId, to: r.user.id })
    },
    organization: {
      members: r.many.member({ from: r.organization.id, to: r.member.organizationId }),
      invitations: r.many.invitation({ from: r.organization.id, to: r.invitation.organizationId }),
      teams: r.many.team({ from: r.organization.id, to: r.team.organizationId })
    },
    team: {
      organization: r.one.organization({ from: r.team.organizationId, to: r.organization.id }),
      teamMember: r.many.teamMember({ from: r.team.id, to: r.teamMember.teamId })
    },
    teamMember: {
      team: r.one.team({ from: r.teamMember.teamId, to: r.team.id }),
      user: r.one.user({ from: r.teamMember.userId, to: r.user.id })
    },
    organizationRole: {
      organization: r.one.organization({ from: r.organizationRole.organizationId, to: r.organization.id })
    },
    member: {
      organization: r.one.organization({ from: r.member.organizationId, to: r.organization.id }),
      user: r.one.user({ from: r.member.userId, to: r.user.id })
    },
    invitation: {
      organization: r.one.organization({ from: r.invitation.organizationId, to: r.organization.id }),
      user: r.one.user({ from: r.invitation.inviterId, to: r.user.id })
    },
    scimIdentityTombstone: {
      user: r.one.user({
        from: r.scimIdentityTombstone.userId,
        to: r.user.id
      })
    },
    scimSubject: {
      user: r.one.user({
        from: r.scimSubject.userId,
        to: r.user.id
      })
    },
    scimUser: {
      user: r.one.user({
        from: r.scimUser.userId,
        to: r.user.id
      }),
      scimProjectionGrants: r.many.scimProjectionGrant({
        from: r.scimUser.id,
        to: r.scimProjectionGrant.scimUserId
      }),
      scimGroupMembers: r.many.scimGroupMember({
        from: r.scimUser.id,
        to: r.scimGroupMember.scimUserId
      })
    },
    scimProjectionGrant: {
      scimUser: r.one.scimUser({
        from: r.scimProjectionGrant.scimUserId,
        to: r.scimUser.id
      }),
      user: r.one.user({
        from: r.scimProjectionGrant.userId,
        to: r.user.id
      })
    },
    scimGroup: {
      scimGroupMembers: r.many.scimGroupMember({
        from: r.scimGroup.id,
        to: r.scimGroupMember.groupId
      })
    },
    scimGroupMember: {
      scimGroup: r.one.scimGroup({
        from: r.scimGroupMember.groupId,
        to: r.scimGroup.id
      }),
      scimUser: r.one.scimUser({
        from: r.scimGroupMember.scimUserId,
        to: r.scimUser.id
      })
    }
  })
)
