/**
 * The columns of Better Auth's session, account, organization and MCP tables, written once for D1 and for the
 * PostgreSQL trial. Each database passes its own column kinds (`d1ColumnKinds`, and the trial's own), so a column
 * keeps the exact type its database's builder gives it: a store or a relation that reads `organizationId` still sees
 * it. The one thing not to break: a builder here takes each kind as its own type parameter, never one type for two
 * kinds, or the columns' types are erased and the two schemas stop being typed from their own builders.
 *
 * @packageDocumentation
 */

/** A column made from its name alone. */
type Named<Column> = (name: string) => Column

/** A column that refers to another table's column, given as the database's `references` takes it. */
type Linking<Target, Column> = (link: { readonly name: string; readonly target: () => Target }) => Column

/** A table whose `id` other tables refer to. */
interface WithId<Target> {
  readonly id: NoInfer<Target>
}

/**
 * A passkey belongs to the same account on both stores. Each store supplies its own counter, backup flag and
 * uniqueness declaration for the browser's credential ID.
 *
 * @category constructors
 */
export const passkeyFields = <Id, Text, Required, Instant, Target, Owned, Credential, Counter, Flag>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly required: Named<Required>
    readonly instant: Named<Instant>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly user: WithId<Target>
  readonly credentialID: Credential
  readonly counter: Counter
  readonly backedUp: Flag
}) => ({
  id: input.kinds.id("id"),
  name: input.kinds.text("name"),
  publicKey: input.kinds.required("publicKey"),
  userId: input.kinds.ownedBy({ name: "userId", target: () => input.user.id }),
  credentialID: input.credentialID,
  counter: input.counter,
  deviceType: input.kinds.required("deviceType"),
  backedUp: input.backedUp,
  transports: input.kinds.text("transports"),
  createdAt: input.kinds.instant("createdAt"),
  aaguid: input.kinds.text("aaguid")
})

/** `oauthClient`, which the MCP tables refer to by its `clientId`. */
interface WithClientId<Target> {
  readonly clientId: NoInfer<Target>
}

/**
 * The columns `session` keeps on both databases, up to the organization it acts in.
 *
 * **Gotchas**
 *
 * Each database adds the impersonation and team columns after these in its own order, which its migrations fixed.
 *
 * @category constructors
 */
export const sessionFields = <Id, Text, RequiredUnique, RequiredInstant, Stamped, Target, Owned>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly requiredUnique: Named<RequiredUnique>
    readonly requiredInstant: Named<RequiredInstant>
    readonly stamped: Named<Stamped>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly user: WithId<Target>
}) => ({
  id: input.kinds.id("id"),
  expiresAt: input.kinds.requiredInstant("expiresAt"),
  token: input.kinds.requiredUnique("token"),
  createdAt: input.kinds.requiredInstant("createdAt"),
  updatedAt: input.kinds.stamped("updatedAt"),
  ipAddress: input.kinds.text("ipAddress"),
  userAgent: input.kinds.text("userAgent"),
  userId: input.kinds.ownedBy({ name: "userId", target: () => input.user.id }),
  activeOrganizationId: input.kinds.text("activeOrganizationId")
})

/**
 * The columns of `account`: one way a user signs in, deleted with its user.
 *
 * @category constructors
 */
export const accountFields = <Id, Text, Required, Instant, RequiredInstant, Stamped, Target, Owned>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly required: Named<Required>
    readonly instant: Named<Instant>
    readonly requiredInstant: Named<RequiredInstant>
    readonly stamped: Named<Stamped>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly user: WithId<Target>
}) => ({
  id: input.kinds.id("id"),
  accountId: input.kinds.required("accountId"),
  providerId: input.kinds.required("providerId"),
  userId: input.kinds.ownedBy({ name: "userId", target: () => input.user.id }),
  accessToken: input.kinds.text("accessToken"),
  refreshToken: input.kinds.text("refreshToken"),
  idToken: input.kinds.text("idToken"),
  accessTokenExpiresAt: input.kinds.instant("accessTokenExpiresAt"),
  refreshTokenExpiresAt: input.kinds.instant("refreshTokenExpiresAt"),
  scope: input.kinds.text("scope"),
  password: input.kinds.text("password"),
  createdAt: input.kinds.requiredInstant("createdAt"),
  updatedAt: input.kinds.stamped("updatedAt")
})

/**
 * The columns of `invitation`: one person asked into an organization, deleted with it or with whoever asked.
 *
 * **Details**
 *
 * `status` is the caller's: the trial's starts at `pending`, D1's has no default.
 *
 * @category constructors
 */
export const invitationFields = <Id, Text, Required, Status, RequiredInstant, Target, Owned>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly required: Named<Required>
    readonly requiredInstant: Named<RequiredInstant>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly status: Status
  readonly organization: WithId<Target>
  readonly user: WithId<Target>
}) => ({
  id: input.kinds.id("id"),
  organizationId: input.kinds.ownedBy({ name: "organizationId", target: () => input.organization.id }),
  email: input.kinds.required("email"),
  role: input.kinds.text("role"),
  status: input.status,
  expiresAt: input.kinds.requiredInstant("expiresAt"),
  createdAt: input.kinds.requiredInstant("createdAt"),
  inviterId: input.kinds.ownedBy({ name: "inviterId", target: () => input.user.id }),
  teamId: input.kinds.text("teamId")
})

/**
 * The columns of `team`: one named group in an organization, deleted with it.
 *
 * @category constructors
 */
export const teamFields = <Id, Required, Count, Instant, RequiredInstant, Target, Owned>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly required: Named<Required>
    readonly count: Named<Count>
    readonly instant: Named<Instant>
    readonly requiredInstant: Named<RequiredInstant>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly organization: WithId<Target>
}) => ({
  id: input.kinds.id("id"),
  name: input.kinds.required("name"),
  memberCount: input.kinds.count("memberCount"),
  organizationId: input.kinds.ownedBy({ name: "organizationId", target: () => input.organization.id }),
  createdAt: input.kinds.requiredInstant("createdAt"),
  updatedAt: input.kinds.instant("updatedAt")
})

/**
 * The columns of `teamMember` link a user to a team defined by {@link teamFields}. Deleting either removes the
 * membership.
 *
 * @category constructors
 */
export const teamMemberFields = <Id, Unique, RequiredInstant, Target, Owned>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly unique: Named<Unique>
    readonly requiredInstant: Named<RequiredInstant>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly team: WithId<Target>
  readonly user: WithId<Target>
}) => ({
  id: input.kinds.id("id"),
  teamId: input.kinds.ownedBy({ name: "teamId", target: () => input.team.id }),
  userId: input.kinds.ownedBy({ name: "userId", target: () => input.user.id }),
  membershipKey: input.kinds.unique("membershipKey"),
  createdAt: input.kinds.requiredInstant("createdAt")
})

/**
 * The columns of `organizationRole`: an admin-defined role, deleted with its organization.
 *
 * **Details**
 *
 * `createdAt` is the caller's: each database writes its own default instant.
 *
 * @category constructors
 */
export const organizationRoleFields = <Id, Required, Instant, CreatedAt, Target, Owned>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly required: Named<Required>
    readonly instant: Named<Instant>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly createdAt: CreatedAt
  readonly organization: WithId<Target>
}) => ({
  id: input.kinds.id("id"),
  organizationId: input.kinds.ownedBy({ name: "organizationId", target: () => input.organization.id }),
  role: input.kinds.required("role"),
  permission: input.kinds.required("permission"),
  base: input.kinds.required("base"),
  createdAt: input.createdAt,
  updatedAt: input.kinds.instant("updatedAt")
})

/**
 * The columns of `oauthResource`: one protected resource MCP clients may be granted.
 *
 * @category constructors
 */
export const oauthResourceFields = <Id, Text, Required, RequiredUnique, Int, Flag, Json, Instant>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly required: Named<Required>
    readonly requiredUnique: Named<RequiredUnique>
    readonly int: Named<Int>
    readonly flag: Named<Flag>
    readonly json: Named<Json>
    readonly instant: Named<Instant>
  }
}) => ({
  id: input.kinds.id("id"),
  identifier: input.kinds.requiredUnique("identifier"),
  name: input.kinds.required("name"),
  accessTokenTtl: input.kinds.int("accessTokenTtl"),
  refreshTokenTtl: input.kinds.int("refreshTokenTtl"),
  signingAlgorithm: input.kinds.text("signingAlgorithm"),
  signingKeyId: input.kinds.text("signingKeyId"),
  allowedScopes: input.kinds.json("allowedScopes"),
  customClaims: input.kinds.json("customClaims"),
  dpopBoundAccessTokensRequired: input.kinds.flag("dpopBoundAccessTokensRequired"),
  disabled: input.kinds.flag("disabled"),
  createdAt: input.kinds.instant("createdAt"),
  updatedAt: input.kinds.instant("updatedAt"),
  policyVersion: input.kinds.int("policyVersion"),
  metadata: input.kinds.json("metadata")
})

/**
 * The columns of `oauthClientResource` link a client to a resource defined by {@link oauthResourceFields}.
 * Deleting either removes the link.
 *
 * @category constructors
 */
export const oauthClientResourceFields = <Id, Json, Instant, Target, Owned>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly json: Named<Json>
    readonly instant: Named<Instant>
    readonly ownedBy: Linking<Target, Owned>
  }
  readonly oauthClient: WithClientId<Target>
  readonly oauthResource: { readonly identifier: NoInfer<Target> }
}) => ({
  id: input.kinds.id("id"),
  clientId: input.kinds.ownedBy({ name: "clientId", target: () => input.oauthClient.clientId }),
  resourceId: input.kinds.ownedBy({ name: "resourceId", target: () => input.oauthResource.identifier }),
  metadata: input.kinds.json("metadata"),
  createdAt: input.kinds.instant("createdAt")
})

/** Column kinds used by both {@link oauthRefreshTokenFields} and {@link oauthAccessTokenFields}. */
interface TokenKinds<Id, Text, RequiredUnique, Json, RequiredJson, Instant, RequiredInstant, Target, Owned, Cleared> {
  readonly id: Named<Id>
  readonly text: Named<Text>
  readonly requiredUnique: Named<RequiredUnique>
  readonly json: Named<Json>
  readonly requiredJson: Named<RequiredJson>
  readonly instant: Named<Instant>
  readonly requiredInstant: Named<RequiredInstant>
  readonly ownedBy: Linking<Target, Owned>
  readonly clearedWith: Linking<Target, Cleared>
}

/**
 * The client, issuing session and user tables referenced by {@link oauthRefreshTokenFields} and
 * {@link oauthAccessTokenFields}.
 */
interface TokenLinks<Target> {
  readonly oauthClient: WithClientId<Target>
  readonly session: WithId<Target>
  readonly user: WithId<Target>
}

/**
 * {@link oauthRefreshTokenFields} and {@link oauthAccessTokenFields} share these grant columns for the token,
 * client, issuing session and user.
 *
 * **Details**
 *
 * `userId` is the caller's: a refresh token always names its user, an access token may not.
 *
 * @category constructors
 */
const oauthGrantFields = <Id, Text, RequiredUnique, Json, Target, Owned, Cleared, UserId>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly requiredUnique: Named<RequiredUnique>
    readonly json: Named<Json>
    readonly ownedBy: Linking<Target, Owned>
    readonly clearedWith: Linking<Target, Cleared>
  }
  readonly oauthClient: WithClientId<Target>
  readonly session: WithId<Target>
  readonly userId: UserId
}) => ({
  id: input.kinds.id("id"),
  token: input.kinds.requiredUnique("token"),
  clientId: input.kinds.ownedBy({ name: "clientId", target: () => input.oauthClient.clientId }),
  sessionId: input.kinds.clearedWith({ name: "sessionId", target: () => input.session.id }),
  userId: input.userId,
  referenceId: input.kinds.text("referenceId"),
  authorizationCodeId: input.kinds.text("authorizationCodeId"),
  resources: input.kinds.json("resources"),
  requestedUserInfoClaims: input.kinds.json("requestedUserInfoClaims")
})

/**
 * The columns of `oauthRefreshToken`: one MCP client's refresh token for a user, deleted with either, kept without
 * its session when the session ends.
 *
 * @category constructors
 */
export const oauthRefreshTokenFields = <
  Id,
  Text,
  RequiredUnique,
  Json,
  RequiredJson,
  Instant,
  RequiredInstant,
  Target,
  Owned,
  Cleared
>(
  input: TokenLinks<Target> & {
    readonly kinds: TokenKinds<
      Id,
      Text,
      RequiredUnique,
      Json,
      RequiredJson,
      Instant,
      RequiredInstant,
      Target,
      Owned,
      Cleared
    >
  }
) => ({
  ...oauthGrantFields({
    ...input,
    userId: input.kinds.ownedBy({ name: "userId", target: () => input.user.id })
  }),
  expiresAt: input.kinds.requiredInstant("expiresAt"),
  createdAt: input.kinds.requiredInstant("createdAt"),
  revoked: input.kinds.instant("revoked"),
  rotatedAt: input.kinds.instant("rotatedAt"),
  rotationReplayResponse: input.kinds.text("rotationReplayResponse"),
  rotationReplayExpiresAt: input.kinds.instant("rotationReplayExpiresAt"),
  authTime: input.kinds.instant("authTime"),
  confirmation: input.kinds.json("confirmation"),
  scopes: input.kinds.requiredJson("scopes")
})

/**
 * The columns of `oauthAccessToken` describe an MCP client's access token. Deleting its client, user or source
 * refresh token (see {@link oauthRefreshTokenFields}) deletes it. Ending its session only clears the session
 * reference.
 *
 * @category constructors
 */
export const oauthAccessTokenFields = <
  Id,
  Text,
  RequiredUnique,
  Json,
  RequiredJson,
  Instant,
  RequiredInstant,
  Target,
  Owned,
  OptionallyOwned,
  Cleared
>(
  input: TokenLinks<Target> & {
    readonly kinds: TokenKinds<
      Id,
      Text,
      RequiredUnique,
      Json,
      RequiredJson,
      Instant,
      RequiredInstant,
      Target,
      Owned,
      Cleared
    > & {
      readonly optionallyOwnedBy: Linking<Target, OptionallyOwned>
    }
    readonly oauthRefreshToken: WithId<Target>
  }
) => ({
  ...oauthGrantFields({
    ...input,
    userId: input.kinds.optionallyOwnedBy({ name: "userId", target: () => input.user.id })
  }),
  refreshId: input.kinds.optionallyOwnedBy({ name: "refreshId", target: () => input.oauthRefreshToken.id }),
  expiresAt: input.kinds.requiredInstant("expiresAt"),
  createdAt: input.kinds.requiredInstant("createdAt"),
  revoked: input.kinds.instant("revoked"),
  confirmation: input.kinds.json("confirmation"),
  scopes: input.kinds.requiredJson("scopes")
})

/**
 * The columns of `oauthConsent`: the scopes a user let one MCP client have, deleted with either.
 *
 * @category constructors
 */
export const oauthConsentFields = <
  Id,
  Text,
  Json,
  RequiredJson,
  RequiredInstant,
  Target,
  Owned,
  OptionallyOwned
>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly json: Named<Json>
    readonly requiredJson: Named<RequiredJson>
    readonly requiredInstant: Named<RequiredInstant>
    readonly ownedBy: Linking<Target, Owned>
    readonly optionallyOwnedBy: Linking<Target, OptionallyOwned>
  }
  readonly oauthClient: WithClientId<Target>
  readonly user: WithId<Target>
}) => ({
  id: input.kinds.id("id"),
  clientId: input.kinds.ownedBy({ name: "clientId", target: () => input.oauthClient.clientId }),
  userId: input.kinds.optionallyOwnedBy({ name: "userId", target: () => input.user.id }),
  referenceId: input.kinds.text("referenceId"),
  resources: input.kinds.json("resources"),
  requestedUserInfoClaims: input.kinds.json("requestedUserInfoClaims"),
  scopes: input.kinds.requiredJson("scopes"),
  createdAt: input.kinds.requiredInstant("createdAt"),
  updatedAt: input.kinds.requiredInstant("updatedAt")
})

/**
 * The columns of `apikey`: one organization or personal key, stored hashed.
 *
 * @category constructors
 */
export const apikeyFields = <Id, Text, Required, Int, Flag, Instant, RequiredInstant>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly required: Named<Required>
    readonly int: Named<Int>
    readonly flag: Named<Flag>
    readonly instant: Named<Instant>
    readonly requiredInstant: Named<RequiredInstant>
  }
}) => ({
  id: input.kinds.id("id"),
  configId: input.kinds.required("configId"),
  name: input.kinds.text("name"),
  start: input.kinds.text("start"),
  referenceId: input.kinds.required("referenceId"),
  prefix: input.kinds.text("prefix"),
  key: input.kinds.required("key"),
  refillInterval: input.kinds.int("refillInterval"),
  refillAmount: input.kinds.int("refillAmount"),
  lastRefillAt: input.kinds.instant("lastRefillAt"),
  enabled: input.kinds.flag("enabled"),
  rateLimitEnabled: input.kinds.flag("rateLimitEnabled"),
  rateLimitTimeWindow: input.kinds.int("rateLimitTimeWindow"),
  rateLimitMax: input.kinds.int("rateLimitMax"),
  requestCount: input.kinds.int("requestCount"),
  remaining: input.kinds.int("remaining"),
  lastRequest: input.kinds.instant("lastRequest"),
  expiresAt: input.kinds.instant("expiresAt"),
  createdAt: input.kinds.requiredInstant("createdAt"),
  updatedAt: input.kinds.requiredInstant("updatedAt"),
  permissions: input.kinds.text("permissions"),
  metadata: input.kinds.text("metadata")
})

/**
 * The columns of `subscription`: one organization's plan state, as Stripe's webhook writes it.
 *
 * **Details**
 *
 * The status and the cancel flag carry defaults each database writes its own way, so the caller builds those two.
 *
 * @category constructors
 */
export const subscriptionFields = <Id, Text, Required, Int, Instant, Status, Cancelling>(input: {
  readonly kinds: {
    readonly id: Named<Id>
    readonly text: Named<Text>
    readonly required: Named<Required>
    readonly int: Named<Int>
    readonly instant: Named<Instant>
  }
  readonly status: Status
  readonly cancelAtPeriodEnd: Cancelling
}) => ({
  id: input.kinds.id("id"),
  plan: input.kinds.required("plan"),
  referenceId: input.kinds.required("referenceId"),
  stripeCustomerId: input.kinds.text("stripeCustomerId"),
  stripeSubscriptionId: input.kinds.text("stripeSubscriptionId"),
  status: input.status,
  periodStart: input.kinds.instant("periodStart"),
  periodEnd: input.kinds.instant("periodEnd"),
  trialStart: input.kinds.instant("trialStart"),
  trialEnd: input.kinds.instant("trialEnd"),
  cancelAtPeriodEnd: input.cancelAtPeriodEnd,
  cancelAt: input.kinds.instant("cancelAt"),
  canceledAt: input.kinds.instant("canceledAt"),
  endedAt: input.kinds.instant("endedAt"),
  seats: input.kinds.int("seats"),
  billingInterval: input.kinds.text("billingInterval"),
  stripeScheduleId: input.kinds.text("stripeScheduleId"),
  createdAt: input.kinds.instant("createdAt"),
  updatedAt: input.kinds.instant("updatedAt")
})
