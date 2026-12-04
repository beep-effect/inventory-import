/**
 * The one in-memory state the twins of the three ports share, so a person added through the people store can sign in
 * through the directory and their audit line reads back from the audit trail, as on D1. Public because
 * `Access.memory.ts` and the three ports' memory layers name its types; the one thing not to break is that the three
 * twins share this one state.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Activity } from "@inventory/kernel/Activity"
import { UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { AdminCandidate } from "./People/LastAdmin.rules.ts"
import { Account } from "./People/values/Account.value.ts"
import { $I } from "./internal/identity.ts"

const accountFields = { userId: UserId, name: DisplayName, email: AccountEmail }
const memoryAccountFields = { ...accountFields, emailKey: EmailToFind.pipe(S.toType) }

type SeedFields = S.Struct.Type<typeof accountFields>

const accountFromSeed = SchemaGetter.transform((account: SeedFields) => ({ ...account, emailKey: account.email }))
const accountToSeed = SchemaGetter.transform(({ userId, name, email }: SeedFields) => ({
  userId,
  name,
  email
}))

/**
 * A sign-in account and its normalized lookup key
 *
 * **Details**
 *
 * A sign-in account, including the email key normalized when the twin is seeded.
 *
 * @category models
 */
export class MemoryAccount extends S.Opaque<MemoryAccount, { readonly brand: unique symbol }>()(
  S.Struct(memoryAccountFields).pipe(
    (row) =>
      row.pipe(
        S.decodeTo(
          S.declare(S.is(row), {
            toCodecArbitrary: (): SchemaAST.Link =>
              S.link<ReturnType<typeof row.make>>()(SeedAccount.from, {
                decode: accountFromSeed,
                encode: accountToSeed
              })
          }).check(
            S.makeFilter(({ email, emailKey }) => Eq.equals(email, emailKey), {
              title: "Matching email lookup key",
              description: "The lookup key is the normalized form of the account's own email",
              expected: "an email key normalized from this account's email"
            })
          ),
          SchemaTransformation.passthrough()
        )
      ),
    $I.annotate("MemoryAccount", { description: "A sign-in account and its normalized lookup key" })
  )
) {
  /** The fields that make up a memory account. */
  static readonly fields = memoryAccountFields

  /** The account as the people store answers it: who, and their name. */
  static readonly toAccount = (account: MemoryAccount): Account =>
    Account.make({ userId: account.userId, name: account.name })
}
/** The encoded value of `MemoryAccount`, written out: the account row as a seed gives it. */
export declare namespace MemoryAccount {
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly name: DisplayName.Encoded
    readonly email: AccountEmail.Encoded
    readonly emailKey: EmailToFind
  }
}

/**
 * A seeded account, preserving its email and deriving its normalized lookup key
 *
 * @category models
 */
export const SeedAccount = MemoryAccount.pipe(
  S.toType,
  S.encodeTo(
    S.Struct(accountFields),
    // Proved: the account goes on to `MemoryAccount`'s own checks, its email key's match among them.
    SchemaTransformation.makeTransformation({
      decode: SchemaGetter.map(accountFromSeed, (account) => MemoryAccount.make(account, { disableChecks: true })),
      encode: accountToSeed
    })
  ),
  $I.annotate("SeedAccount", {
    description: "A seeded account, preserving its email and deriving its normalized lookup key"
  })
)

/** A decoded seed account with its derived lookup key. */
export type SeedAccount = typeof SeedAccount.Type
/** The encoded seed account fields supplied to the twin. */
export declare namespace SeedAccount {
  export type Encoded = Pick<MemoryAccount.Encoded, "userId" | "name" | "email">
}

/**
 * How a membership row stands to a sign-in account
 *
 * **Details**
 *
 * How a membership row stands to a sign-in account: linked to one, not linked to any yet (a seeded member before they
 * sign up), or removed, its link ended and the row kept for the audit trail.
 *
 * @category models
 */
export const MembershipLink = LiteralKit(["Linked", "Unlinked", "Removed"])
  .toTaggedUnion("state")({
    Linked: { userId: UserId.pipe(S.annotateKey({ description: "The account the membership signs in as" })) },
    Unlinked: {},
    Removed: {}
  })
  .pipe($I.annotate("MembershipLink", { description: "How a membership row stands to a sign-in account" }))

/** How a membership row stands to a sign-in account. */
export type MembershipLink = typeof MembershipLink.Type

/** A membership row's link, written out. */
export declare namespace MembershipLink {
  export type Encoded =
    | { readonly state: "Linked"; readonly userId: UserId.Encoded }
    | { readonly state: "Unlinked" }
    | { readonly state: "Removed" }
}

/**
 * A membership row in the access twin
 *
 * **Details**
 *
 * A membership row, including its account link and joining time when known.
 *
 * @category models
 */
export class MemoryMembership extends S.Opaque<MemoryMembership, { readonly brand: unique symbol }>()(
  S.Struct({
    member: Member,
    link: MembershipLink,
    joinedAt: S.Option(S.DateTimeUtc)
  }).pipe($I.annotate("MemoryMembership", { description: "A membership row in the access twin" }))
) {
  /** Retains the historical row while ending the account's access. */
  static readonly retire = (row: MemoryMembership): MemoryMembership =>
    MemoryMembership.make({ ...row, link: MembershipLink.cases.Removed.make({}) })

  /** The account the membership signs in as, if it is linked to one. */
  static readonly userOf = (row: MemoryMembership): O.Option<UserId> =>
    MembershipLink.match(row.link, {
      Linked: ({ userId }) => O.some(userId),
      Unlinked: () => O.none(),
      Removed: () => O.none()
    })

  /** The person the membership is, with the account's current name where it has one, its own name where not. */
  static readonly toPerson: {
    (row: MemoryMembership, account: O.Option<MemoryAccount>): Person
    (account: O.Option<MemoryAccount>): (row: MemoryMembership) => Person
  } = dual(2, (row: MemoryMembership, account: O.Option<MemoryAccount>): Person =>
    Person.make({
      memberId: row.member.id,
      name: O.match(account, { onNone: () => row.member.name, onSome: (a) => a.name }),
      email: O.map(account, (a) => a.email),
      role: row.member.role,
      joinedAt: row.joinedAt
    })
  )

  /** The membership as the last-admin rule weighs it: its role, and whether anyone signs in as it. */
  static readonly toAdminCandidate = (row: MemoryMembership): AdminCandidate =>
    AdminCandidate.make({
      memberId: row.member.id,
      role: row.member.role,
      linked: MembershipLink.guards.Linked(row.link)
    })

  /** Updates the role while keeping the membership and its account link. */
  static readonly withRole: {
    (row: MemoryMembership, role: Role): MemoryMembership
    (role: Role): (row: MemoryMembership) => MemoryMembership
  } = dual(2, (row: MemoryMembership, role: Role): MemoryMembership =>
    MemoryMembership.make({ ...row, member: Member.make({ ...row.member, role }) })
  )

  /** Whether the membership has a link to this account. */
  static readonly isLinkedTo: {
    (row: MemoryMembership, userId: UserId): boolean
    (userId: UserId): (row: MemoryMembership) => boolean
  } = dual(2, (row: MemoryMembership, userId: UserId): boolean => O.contains(MemoryMembership.userOf(row), userId))

  /** Whether the membership is current in the given organization. */
  static readonly isCurrentIn: {
    (row: MemoryMembership, organization: Member["organizationId"]): boolean
    (organization: Member["organizationId"]): (row: MemoryMembership) => boolean
  } = dual(
    2,
    (row: MemoryMembership, organization: Member["organizationId"]): boolean =>
      !MembershipLink.guards.Removed(row.link) && row.member.organizationId === organization
  )
}
/** The encoded value of `MemoryMembership`, written out: the membership row as a seed gives it. */
export declare namespace MemoryMembership {
  export interface Encoded {
    readonly member: Member.Encoded
    readonly link: MembershipLink.Encoded
    readonly joinedAt: O.Option<DateTime.Utc>
  }
}

/** An internal table starts empty when constructed or left out of a seed. */
export const emptyTable = <Schema extends S.Constraint>(row: Schema) =>
  S.Array(row).pipe(S.withConstructorDefault(Effect.succeed([])), S.withDecodingDefaultTypeKey(Effect.succeed([])))

/**
 * The access tables in memory, initially empty
 *
 * **Details**
 *
 * Everything the access tables hold, in memory. Memberships are in creation order, and fresh tables are empty.
 *
 * @category models
 */
export class AccessMemoryState extends S.Opaque<AccessMemoryState, { readonly brand: unique symbol }>()(
  S.Struct({
    accounts: emptyTable(MemoryAccount),
    memberships: emptyTable(MemoryMembership),
    lines: emptyTable(Activity.pipe(S.toType))
  }).pipe($I.annotate("AccessMemoryState", { description: "The access tables in memory, initially empty" }))
) {}
/** The encoded value of `AccessMemoryState`, written out: the tables as a seed gives them, a table left out empty. */
export declare namespace AccessMemoryState {
  export interface Encoded {
    readonly accounts?: ReadonlyArray<MemoryAccount.Encoded>
    readonly memberships?: ReadonlyArray<MemoryMembership.Encoded>
    readonly lines?: ReadonlyArray<Activity>
  }
}

/**
 * What the twins share: one reference to the access tables.
 *
 * @category services
 */
export interface AccessMemoryRefShape extends Ref.Ref<AccessMemoryState> {}

/**
 * The shared state of the in-memory twins.
 *
 * @category services
 */
export class AccessMemoryRef extends Context.Service<AccessMemoryRef, AccessMemoryRefShape>()(
  $I.id("AccessMemoryRef")
) {
  /** A fresh state holding `seed`. */
  static readonly layer = (seed: AccessMemoryState) => Layer.effect(AccessMemoryRef, Ref.make(seed))
}
