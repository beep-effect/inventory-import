/**
 * The rows of access's sign-in tables as D1 stores them, each decoded by its schema: `organization`, `member` and
 * Better Auth's six. Each is the source its table file sits beside (`Organization.table.ts` and the rest): the
 * table's columns are this schema's encoded fields, under the same names. A moment is ISO text (`D1Instant`), a flag
 * 0 or 1, an empty column NULL; each schema reads every row the migrations and Better Auth write, and no stricter.
 * A token, a password's hash, a value waiting to be proved and an email decode to a `Redacted`, so a decoded row
 * prints none of them; the encoded side, and so the column, stays the stored text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { D1Instant } from "@beep/d1/D1Instant"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "./identity.ts"

/** A text column that may be NULL, read as an Option. */
const optionalText = (description: string) => S.String.pipe(S.annotateKey({ description }), S.OptionFromNullOr)

/** A text column that holds a secret or an email, read as a `Redacted`. */
const secretText = (description: string) => S.RedactedFromValue(S.String).pipe(S.annotateKey({ description }))

/** A secret text column that may be NULL, read as an Option of a `Redacted`. */
const optionalSecret = (description: string) =>
  S.RedactedFromValue(S.String).pipe(S.annotateKey({ description }), S.OptionFromNullOr)

/** A moment column that may be NULL, read as an Option. */
const optionalMoment = (description: string) => D1Instant.pipe(S.annotateKey({ description }), S.OptionFromNullOr)

/** A 0/1 flag that may be NULL, read as an Option. */
const optionalBit = (description: string) => S.BooleanFromBit.pipe(S.annotateKey({ description }), S.OptionFromNullOr)

/** A count stored as a whole number, never below zero. */
const Count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * One organization row as D1 stores it
 *
 * **Details**
 *
 * One `organization` row: a tenant.
 *
 * @category models
 */
export class OrganizationRow extends S.Opaque<OrganizationRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: OrganizationId.pipe(S.annotateKey({ description: "The organization's id" })),
    name: S.String.pipe(S.annotateKey({ description: "The organization's name" })),
    slug: S.String.pipe(S.annotateKey({ description: "The plugin's slug, unique across organizations" })),
    logo: optionalText("The plugin's logo address, or none"),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the organization was made" })),
    metadata: optionalText("The plugin's metadata as JSON text, or none"),
    defaultLanguage: optionalText("The language its people read in when they have chosen none, or none"),
    stripeCustomerId: optionalText("The organization's Stripe customer, or none")
  }).pipe($I.annotate("OrganizationRow", { description: "One organization row as D1 stores it" }))
) {}

export declare namespace OrganizationRow {
  /**
   * The organization columns as read from D1.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: OrganizationId.Encoded
    readonly name: string
    readonly slug: string
    readonly logo: string | null
    readonly createdAt: D1Instant.Encoded
    readonly metadata: string | null
    readonly defaultLanguage: string | null
    readonly stripeCustomerId: string | null
  }
}

/**
 * One member row as D1 stores it
 *
 * **Details**
 *
 * One `member` row: a person in one organization.
 *
 * @category models
 */
export class MemberRow extends S.Opaque<MemberRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: MemberId.pipe(S.annotateKey({ description: "The member's id" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the member is in" })),
    userId: UserId.pipe(
      S.annotateKey({ description: "The member's sign-in account. None: nobody signed in as them, or removed" }),
      S.OptionFromNullOr
    ),
    name: S.String.pipe(S.annotateKey({ description: "The member's name, for one with no account" })),
    role: Role.pipe(S.annotateKey({ description: "What the member may do" })),
    definedRole: optionalText(
      "The admin-defined role this member holds, or none. The stored role stays one of the three"
    ),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the member joined" })),
    removedAt: optionalMoment("When the member was removed. None: still in the organization")
  }).pipe($I.annotate("MemberRow", { description: "One member row as D1 stores it" }))
) {}

export declare namespace MemberRow {
  /**
   * The stored membership identifiers and role before decoding.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: MemberId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly userId: UserId.Encoded | null
    readonly name: string
    readonly role: Role.Encoded
    readonly definedRole: string | null
    readonly createdAt: D1Instant.Encoded
    readonly removedAt: D1Instant.Encoded | null
  }
}

/**
 * One user row as D1 stores it
 *
 * **Details**
 *
 * One `user` row: a sign-in account.
 *
 * @category models
 */
export class UserRow extends S.Opaque<UserRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: UserId.pipe(S.annotateKey({ description: "The account's id" })),
    name: S.String.pipe(S.annotateKey({ description: "The account holder's name" })),
    username: optionalSecret("The optional lowercase sign-in username"),
    email: secretText("The email the account signs in with"),
    emailVerified: S.BooleanFromBit.pipe(S.annotateKey({ description: "Whether the email was verified, 1 or 0" })),
    image: optionalText("The account's picture address, or none"),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the account was made" })),
    updatedAt: D1Instant.pipe(S.annotateKey({ description: "When the account last changed" })),
    language: optionalText("The language the person chose to read in, or none"),
    timeZone: optionalText("The named time zone the person's dates are shown in, or none"),
    role: optionalText("Better Auth's account role. None: an ordinary account. An organization role never fills it"),
    banned: optionalBit("Whether a named operator has banned the account. None: not banned"),
    banReason: optionalText("Why the account was banned, or none"),
    banExpires: optionalMoment("When a ban ends. None: the ban does not expire, or the account is not banned"),
    stripeCustomerId: optionalText("A Stripe customer on the account, or none. The organization is the customer")
  }).pipe($I.annotate("UserRow", { description: "One user row as D1 stores it" }))
) {}

export declare namespace UserRow {
  /**
   * The sign-in account row as D1 returns it.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: UserId.Encoded
    readonly name: string
    readonly username: string | null
    readonly email: string
    readonly emailVerified: 0 | 1
    readonly image: string | null
    readonly createdAt: D1Instant.Encoded
    readonly updatedAt: D1Instant.Encoded
    readonly language: string | null
    readonly timeZone: string | null
    readonly role: string | null
    readonly banned: 0 | 1 | null
    readonly banReason: string | null
    readonly banExpires: D1Instant.Encoded | null
    readonly stripeCustomerId: string | null
  }
}

/**
 * One session row as D1 stores it
 *
 * **Details**
 *
 * One `session` row: a signed-in browser.
 *
 * @category models
 */
export class SessionRow extends S.Opaque<SessionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The session's id" })),
    expiresAt: D1Instant.pipe(S.annotateKey({ description: "When the session ends unless it is renewed" })),
    token: secretText("The session's token, unique"),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the session began" })),
    updatedAt: D1Instant.pipe(S.annotateKey({ description: "When the session was last renewed" })),
    ipAddress: optionalText("The address it signed in from, or none"),
    userAgent: optionalText("The browser it signed in from, or none"),
    userId: UserId.pipe(S.annotateKey({ description: "Whose session it is" })),
    activeOrganizationId: OrganizationId.pipe(
      S.annotateKey({ description: "The organization it acts in. None: none chosen yet" }),
      S.OptionFromNullOr
    ),
    activeTeamId: optionalText("The team this session has selected, or none. A team grants nothing by itself"),
    impersonatedBy: optionalText("The operator signed in as this person. None: the person signed in themselves"),
    impersonatorName: optionalText("The operator's name on a marked session. None: the person signed in themselves")
  }).pipe($I.annotate("SessionRow", { description: "One session row as D1 stores it" }))
) {}

export declare namespace SessionRow {
  /**
   * The persisted session and active organization before decoding.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly expiresAt: D1Instant.Encoded
    readonly token: string
    readonly createdAt: D1Instant.Encoded
    readonly updatedAt: D1Instant.Encoded
    readonly ipAddress: string | null
    readonly userAgent: string | null
    readonly userId: UserId.Encoded
    readonly activeOrganizationId: OrganizationId.Encoded | null
    readonly activeTeamId: string | null
    readonly impersonatedBy: string | null
    readonly impersonatorName: string | null
  }
}

/**
 * One account row as D1 stores it
 *
 * **Details**
 *
 * One `account` row: one way a user signs in.
 *
 * @category models
 */
export class AuthAccountRow extends S.Opaque<AuthAccountRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The row's id" })),
    accountId: S.String.pipe(S.annotateKey({ description: "The account's id at its provider" })),
    providerId: S.String.pipe(S.annotateKey({ description: "The provider: credential, for a password" })),
    userId: UserId.pipe(S.annotateKey({ description: "The user who signs in this way" })),
    accessToken: optionalSecret("The provider's access token, or none"),
    refreshToken: optionalSecret("The provider's refresh token, or none"),
    idToken: optionalSecret("The provider's id token, or none"),
    accessTokenExpiresAt: optionalMoment("When the access token ends, or none"),
    refreshTokenExpiresAt: optionalMoment("When the refresh token ends, or none"),
    scope: optionalText("What the provider granted, or none"),
    password: optionalSecret("The password's hash, for a credential account"),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the account was linked" })),
    updatedAt: D1Instant.pipe(S.annotateKey({ description: "When it last changed" }))
  }).pipe($I.annotate("AuthAccountRow", { description: "One account row as D1 stores it" }))
) {}

export declare namespace AuthAccountRow {
  /**
   * The authentication account fields as stored by D1.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly accountId: string
    readonly providerId: string
    readonly userId: UserId.Encoded
    readonly accessToken: string | null
    readonly refreshToken: string | null
    readonly idToken: string | null
    readonly accessTokenExpiresAt: D1Instant.Encoded | null
    readonly refreshTokenExpiresAt: D1Instant.Encoded | null
    readonly scope: string | null
    readonly password: string | null
    readonly createdAt: D1Instant.Encoded
    readonly updatedAt: D1Instant.Encoded
  }
}

/**
 * One verification row as D1 stores it
 *
 * **Details**
 *
 * One `verification` row: a value waiting to be proved.
 *
 * @category models
 */
export class VerificationRow extends S.Opaque<VerificationRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The row's id" })),
    identifier: secretText("What the value proves; a reset or a link holds its token here"),
    value: secretText("The value to prove"),
    expiresAt: D1Instant.pipe(S.annotateKey({ description: "When the value stops being accepted" })),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When it was made" })),
    updatedAt: D1Instant.pipe(S.annotateKey({ description: "When it last changed" }))
  }).pipe($I.annotate("VerificationRow", { description: "One verification row as D1 stores it" }))
) {}

export declare namespace VerificationRow {
  /**
   * The verification record as stored by D1.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly identifier: string
    readonly value: string
    readonly expiresAt: D1Instant.Encoded
    readonly createdAt: D1Instant.Encoded
    readonly updatedAt: D1Instant.Encoded
  }
}

/**
 * One invitation row as D1 stores it
 *
 * **Details**
 *
 * One `invitation` row: an email asked to join an organization.
 *
 * @category models
 */
export class InvitationRow extends S.Opaque<InvitationRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The invitation's id" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization asked to join" })),
    email: secretText("The email invited"),
    role: optionalText("The role offered, or none"),
    status: S.String.pipe(S.annotateKey({ description: "Where the invitation stands, as the plugin writes it" })),
    expiresAt: D1Instant.pipe(S.annotateKey({ description: "When the invitation ends" })),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When it was sent" })),
    inviterId: UserId.pipe(S.annotateKey({ description: "Who sent it" })),
    teamId: optionalText("The team an invitation would join, or none. This app sends no invitations")
  }).pipe($I.annotate("InvitationRow", { description: "One invitation row as D1 stores it" }))
) {}

export declare namespace InvitationRow {
  /**
   * The invitation row as stored by D1.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly organizationId: OrganizationId.Encoded
    readonly email: string
    readonly role: string | null
    readonly status: string
    readonly expiresAt: D1Instant.Encoded
    readonly createdAt: D1Instant.Encoded
    readonly inviterId: UserId.Encoded
    readonly teamId: string | null
  }
}

/**
 * One rateLimit row as D1 stores it
 *
 * **Details**
 *
 * One `rateLimit` row: the requests counted for one key.
 *
 * @category models
 */
export class RateLimitRow extends S.Opaque<RateLimitRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The row's id" })),
    key: S.String.pipe(S.annotateKey({ description: "The address and path counted, unique" })),
    count: Count.pipe(S.annotateKey({ description: "The requests counted in the window" })),
    lastRequest: S.DateTimeUtcFromMillis.pipe(
      S.annotateKey({ description: "The last request, stored in milliseconds since 1970" })
    )
  }).pipe($I.annotate("RateLimitRow", { description: "One rateLimit row as D1 stores it" }))
) {}

export declare namespace RateLimitRow {
  /**
   * The stored request-limit key, count and time.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly key: string
    readonly count: number
    readonly lastRequest: number
  }
}

/**
 * One team row as D1 stores it.
 *
 * @category models
 */
export class TeamRow extends S.Opaque<TeamRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The team's id" })),
    name: S.String.pipe(S.annotateKey({ description: "The team's name" })),
    memberCount: Count.pipe(
      S.annotateKey({ description: "How many accounts are in the team, as the plugin counts them" })
    ),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the team belongs to" })),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the team was made" })),
    updatedAt: optionalMoment("When the team was last renamed, or none")
  }).pipe($I.annotate("TeamRow", { description: "One team row as D1 stores it" }))
) {}

export declare namespace TeamRow {
  /**
   * A team as D1 stores it.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly name: string
    readonly memberCount: number
    readonly organizationId: OrganizationId.Encoded
    readonly createdAt: D1Instant.Encoded
    readonly updatedAt: D1Instant.Encoded | null
  }
}

/**
 * One team member row as D1 stores it.
 *
 * @category models
 */
export class TeamMemberRow extends S.Opaque<TeamMemberRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The row's id" })),
    teamId: S.String.pipe(S.annotateKey({ description: "The team" })),
    userId: UserId.pipe(S.annotateKey({ description: "The sign-in account in the team" })),
    membershipKey: optionalText("The plugin's unique key for this account in this team, or none"),
    createdAt: optionalMoment("When they were added, or none")
  }).pipe($I.annotate("TeamMemberRow", { description: "One team member row as D1 stores it" }))
) {}

export declare namespace TeamMemberRow {
  /**
   * A team member as D1 stores it.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly teamId: string
    readonly userId: UserId.Encoded
    readonly membershipKey: string | null
    readonly createdAt: D1Instant.Encoded | null
  }
}

/**
 * One defined role row as D1 stores it.
 *
 * @category models
 */
export class OrganizationRoleRow extends S.Opaque<OrganizationRoleRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The row's id" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the role belongs to" })),
    role: S.String.pipe(S.annotateKey({ description: "The role's name" })),
    permission: S.String.pipe(S.annotateKey({ description: "The plugin permissions kept, as JSON text" })),
    base: Role.pipe(S.annotateKey({ description: "The stored role this one sits under" })),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the role was defined" })),
    updatedAt: optionalMoment("When the role was last changed, or none")
  }).pipe($I.annotate("OrganizationRoleRow", { description: "One defined role row as D1 stores it" }))
) {}

export declare namespace OrganizationRoleRow {
  /**
   * A defined role as D1 stores it.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly organizationId: OrganizationId.Encoded
    readonly role: string
    readonly permission: string
    readonly base: Role.Encoded
    readonly createdAt: D1Instant.Encoded
    readonly updatedAt: D1Instant.Encoded | null
  }
}

const SubscriptionStatus = S.Literals([
  "active",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "past_due",
  "paused",
  "trialing",
  "unpaid"
])

const BillingInterval = S.Literals(["day", "week", "month", "year"])

const optionalCount = (description: string) => Count.pipe(S.annotateKey({ description }), S.OptionFromNullOr)

/**
 * One organization subscription row as D1 stores it
 *
 * **Details**
 *
 * One `subscription` row: the plan state Stripe's webhook recorded for an organization.
 *
 * @category models
 */
export class SubscriptionRow extends S.Opaque<SubscriptionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The subscription row's id" })),
    plan: S.String.pipe(S.annotateKey({ description: "The plan name recorded for the organization" })),
    referenceId: OrganizationId.pipe(S.annotateKey({ description: "The organization the subscription belongs to" })),
    stripeCustomerId: optionalText("The organization's Stripe customer, or none"),
    stripeSubscriptionId: optionalText("The Stripe subscription, or none"),
    status: SubscriptionStatus.pipe(S.annotateKey({ description: "The subscription's state" })),
    periodStart: optionalMoment("When the current billing period started, or none"),
    periodEnd: optionalMoment("When the current billing period ends, or none"),
    trialStart: optionalMoment("When a trial started, or none"),
    trialEnd: optionalMoment("When a trial ends, or none"),
    cancelAtPeriodEnd: S.BooleanFromBit.pipe(
      S.annotateKey({ description: "Whether the subscription ends at the period's end, 1 or 0" })
    ),
    cancelAt: optionalMoment("When a scheduled cancellation takes effect, or none"),
    canceledAt: optionalMoment("When the cancellation was requested, or none"),
    endedAt: optionalMoment("When the subscription ended, or none"),
    seats: optionalCount("The number of seats, or none"),
    billingInterval: BillingInterval.pipe(
      S.annotateKey({ description: "How often the subscription is billed, or none" }),
      S.OptionFromNullOr
    ),
    stripeScheduleId: optionalText("A pending Stripe schedule, or none"),
    createdAt: optionalMoment("When the row was recorded, or none"),
    updatedAt: optionalMoment("When the row last changed, or none")
  }).pipe($I.annotate("SubscriptionRow", { description: "One organization subscription row as D1 stores it" }))
) {}

export declare namespace SubscriptionRow {
  /**
   * The subscription columns as read from D1.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly plan: string
    readonly referenceId: OrganizationId.Encoded
    readonly stripeCustomerId: string | null
    readonly stripeSubscriptionId: string | null
    readonly status:
      | "active"
      | "canceled"
      | "incomplete"
      | "incomplete_expired"
      | "past_due"
      | "paused"
      | "trialing"
      | "unpaid"
    readonly periodStart: D1Instant.Encoded | null
    readonly periodEnd: D1Instant.Encoded | null
    readonly trialStart: D1Instant.Encoded | null
    readonly trialEnd: D1Instant.Encoded | null
    readonly cancelAtPeriodEnd: 0 | 1
    readonly cancelAt: D1Instant.Encoded | null
    readonly canceledAt: D1Instant.Encoded | null
    readonly endedAt: D1Instant.Encoded | null
    readonly seats: number | null
    readonly billingInterval: "day" | "week" | "month" | "year" | null
    readonly stripeScheduleId: string | null
    readonly createdAt: D1Instant.Encoded | null
    readonly updatedAt: D1Instant.Encoded | null
  }
}

/**
 * One operator activity row as D1 stores it
 *
 * **Details**
 *
 * One `operatorActivity` row: a named operator's account action, naming the operator and the person.
 *
 * @category models
 */
export class OperatorActionRow extends S.Opaque<OperatorActionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The row's id" })),
    operatorId: S.String.pipe(S.annotateKey({ description: "The named operator who did it" })),
    operatorName: S.String.pipe(S.annotateKey({ description: "The operator's name as it was then" })),
    memberId: S.String.pipe(S.annotateKey({ description: "The person the action was about" })),
    memberName: S.String.pipe(S.annotateKey({ description: "The person's name as it was then" })),
    action: S.String.pipe(S.annotateKey({ description: "What the operator did, in a short name" })),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When it was recorded" }))
  }).pipe($I.annotate("OperatorActionRow", { description: "One operator activity row as D1 stores it" }))
) {}

export declare namespace OperatorActionRow {
  /**
   * The operator and the person named on one account action.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly operatorId: string
    readonly operatorName: string
    readonly memberId: string
    readonly memberName: string
    readonly action: string
    readonly createdAt: D1Instant.Encoded
  }
}
