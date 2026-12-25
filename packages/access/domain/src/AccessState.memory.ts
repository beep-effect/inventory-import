/**
 * The four ports' memory layers share one {@link AccessMemoryState}, so a person added through the people store can
 * sign in through the directory and their audit line reads back from the audit trail, as on D1. A test seeds that
 * state once with {@link AccessMemoryRef.seeded} and adds the memory layers of the ports it uses; the one thing not
 * to break is that they share this one state.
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
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Activity } from "@inventory/kernel/Activity"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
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
 * {@link SeedAccount} derives the normalized lookup key from the supplied email address.
 *
 * @see {@link MemoryAccount.Encoded} for the stored account fields including the lookup key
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

  /** The {@link Account} returned by the people store, with the user's ID and name. */
  static readonly toAccount = (account: MemoryAccount): Account =>
    Account.make({ userId: account.userId, name: account.name })

  static readonly is = S.is(this)
}
export declare namespace MemoryAccount {
  /**
   * The account row as a seed supplies it to an in-memory service.
   *
   * @see {@link MemoryAccount} for the schema that checks an account and its lookup key
   * @category models
   */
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
 * **Details**
 *
 * Decoding yields a {@link MemoryAccount}, which checks that the lookup key matches the email address.
 *
 * @see {@link SeedAccount.Encoded} for the fields to supply when seeding an account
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

export type SeedAccount = typeof SeedAccount.Type
export declare namespace SeedAccount {
  /**
   * The supplied account fields before its email lookup key is derived.
   *
   * @see {@link SeedAccount} for the schema that derives the email lookup key
   * @category models
   */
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
 * @see {@link MembershipLink.Encoded} for the fields each account link state carries
 * @category models
 */
export const MembershipLink = LiteralKit(["Linked", "Unlinked", "Removed"])
  .toTaggedUnion("state")({
    Linked: { userId: UserId.pipe(S.annotateKey({ description: "The account the membership signs in as" })) },
    Unlinked: {},
    Removed: {}
  })
  .pipe($I.annotate("MembershipLink", { description: "How a membership row stands to a sign-in account" }))

export type MembershipLink = typeof MembershipLink.Type

export declare namespace MembershipLink {
  /**
   * The account link, no link, or retained history after a membership is removed.
   *
   * @see {@link MembershipLink} for the schema that distinguishes a removed link from an unlinked member
   * @category models
   */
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
 * A membership row, including its {@link MembershipLink} to a sign-in account and joining time when known.
 *
 * @see {@link MemoryMembership.Encoded} for the member, account link and joining time in a seed row
 * @category models
 */
export class MemoryMembership extends S.Opaque<MemoryMembership, { readonly brand: unique symbol }>()(
  S.Struct({
    member: Member,
    link: MembershipLink,
    joinedAt: S.Option(S.DateTimeUtc)
  }).pipe($I.annotate("MemoryMembership", { description: "A membership row in the access twin" }))
) {
  /** Sets the {@link MembershipLink} to Removed, ending access while keeping the historical row. */
  static readonly retire = (row: MemoryMembership): MemoryMembership =>
    MemoryMembership.make(Struct.assign(row, { link: MembershipLink.cases.Removed.make({}) }))

  /** The sign-in account when the {@link MembershipLink} is Linked, or none when Unlinked or Removed. */
  static readonly userOf = (row: MemoryMembership): O.Option<UserId> =>
    MembershipLink.match(row.link, {
      Linked: ({ userId }) => O.some(userId),
      Unlinked: () => O.none(),
      Removed: () => O.none()
    })

  /** The {@link Person} uses the account's current name when supplied and the membership's own name otherwise. */
  static readonly toPerson: {
    /**
     * Data-first. Read a membership with the account it resolved.
     *
     * **Example** (Keep the membership name when the account was not read)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * MemoryMembership.toPerson(row, O.none()).name
     * // => "Dana"
     * ```
     */
    (row: MemoryMembership, account: O.Option<MemoryAccount>): Person
    /**
     * Data-last. Apply one optional account to a membership.
     *
     * **Example** (Read a page's member without inventing an email)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * const withoutAccount = MemoryMembership.toPerson(O.none())
     *
     * O.isNone(withoutAccount(row).email)
     * // => true
     * ```
     */
    (account: O.Option<MemoryAccount>): (row: MemoryMembership) => Person
  } = dual(2, (row: MemoryMembership, account: O.Option<MemoryAccount>): Person =>
    Person.make({
      memberId: row.member.id,
      userId: MemoryMembership.userOf(row),
      name: O.match(account, { onNone: () => row.member.name, onSome: (a) => a.name }),
      email: O.map(account, (a) => a.email),
      role: row.member.role,
      joinedAt: row.joinedAt
    })
  )

  /** The {@link AdminCandidate} the last-admin rule checks for role and sign-in eligibility. */
  static readonly toAdminCandidate = (row: MemoryMembership): AdminCandidate =>
    AdminCandidate.make({
      memberId: row.member.id,
      role: row.member.role,
      linked: MembershipLink.guards.Linked(row.link)
    })

  /** Updates the role while keeping the membership and its account link. */
  static readonly withRole: {
    /**
     * Data-first. Supply the membership and the new role.
     *
     * **Example** (Make a new member value with the editor role)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * const changed = MemoryMembership.withRole(row, "editor")
     *
     * changed.member.role
     * // => "editor"
     * row.member.role
     * // => "viewer"
     * ```
     */
    (row: MemoryMembership, role: Role): MemoryMembership
    /**
     * Data-last. Capture the role before it is applied.
     *
     * **Example** (Keep the account link when changing a role)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * const promote = MemoryMembership.withRole("editor")
     *
     * MemoryMembership.isLinkedTo(promote(row), userId)
     * // => true
     * ```
     */
    (role: Role): (row: MemoryMembership) => MemoryMembership
  } = dual(2, (row: MemoryMembership, role: Role): MemoryMembership =>
    MemoryMembership.make(Struct.assign(row, { member: Member.make(Struct.assign(row.member, { role })) }))
  )

  /** Whether the membership's {@link MembershipLink} is Linked to this account. Unlinked and Removed return false. */
  static readonly isLinkedTo: {
    /**
     * Data-first. Check a membership against a particular account.
     *
     * **Example** (Distinguish two sign-in accounts)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * MemoryMembership.isLinkedTo(row, UserId.make("usr_other"))
     * // => false
     * ```
     */
    (row: MemoryMembership, userId: UserId): boolean
    /**
     * Data-last. Prepare a check for one account.
     *
     * **Example** (Exclude a retired membership from an account's current links)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * const linksAccount = MemoryMembership.isLinkedTo(userId)
     *
     * linksAccount(row)
     * // => true
     * linksAccount(MemoryMembership.retire(row))
     * // => false
     * ```
     */
    (userId: UserId): (row: MemoryMembership) => boolean
  } = dual(2, (row: MemoryMembership, userId: UserId): boolean => O.contains(MemoryMembership.userOf(row), userId))

  /** Whether the membership belongs to the given organization and its {@link MembershipLink} is not Removed. */
  static readonly isCurrentIn: {
    /**
     * Data-first. Check a membership against its organization.
     *
     * **Example** (Distinguish memberships in different organizations)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * MemoryMembership.isCurrentIn(row, OrganizationId.make("org_valley"))
     * // => false
     * ```
     */
    (row: MemoryMembership, organization: Member["organizationId"]): boolean
    /**
     * Data-last. Capture the organization before filtering memberships.
     *
     * **Example** (Exclude a retired membership from the organization)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
     * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
     * import { Member } from "@inventory/kernel/Member"
     *
     * const organizationId = OrganizationId.make("org_prairie")
     * const userId = UserId.make("usr_dana")
     * const row = MemoryMembership.make({
     *   member: Member.make({
     *     id: MemberId.make("mem_dana"),
     *     name: "Dana",
     *     role: "viewer",
     *     organizationId,
     *     organizationName: "Prairie"
     *   }),
     *   link: MembershipLink.cases.Linked.make({ userId }),
     *   joinedAt: O.none()
     * })
     *
     *
     * const currentInPrairie = MemoryMembership.isCurrentIn(organizationId)
     *
     * currentInPrairie(row)
     * // => true
     * currentInPrairie(MemoryMembership.retire(row))
     * // => false
     * ```
     */
    (organization: Member["organizationId"]): (row: MemoryMembership) => boolean
  } = dual(
    2,
    (row: MemoryMembership, organization: Member["organizationId"]): boolean =>
      !MembershipLink.guards.Removed(row.link) && row.member.organizationId === organization
  )

  static readonly is = S.is(this)

  static readonly Collection = this.pipe(
    S.Array,
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}
export declare namespace MemoryMembership {
  /**
   * The seed row for a membership with its account link and optional joining time.
   *
   * @see {@link MemoryMembership} for the schema and operations on an in-memory membership
   * @category models
   */
  export interface Encoded {
    readonly member: Member.Encoded
    readonly link: MembershipLink.Encoded
    readonly joinedAt: O.Option<DateTime.Utc>
  }
}

/**
 * A table in {@link AccessMemoryState} starts empty when constructed or left out of a seed.
 *
 * @category combinators
 */
export const emptyTable = <Schema extends S.Constraint>(row: Schema) =>
  S.Array(row).pipe(S.withConstructorDefault(Effect.succeed([])), S.withDecodingDefaultTypeKey(Effect.succeed([])))

/**
 * The access tables in memory, initially empty
 *
 * **Details**
 *
 * Everything the access tables hold, in memory. Memberships are in creation order, and fresh tables are empty.
 * `memberRowsWritten` holds each organization whose people rows the access model's `MemberRows` has written, as D1
 * holds its markers.
 *
 * @see {@link AccessMemoryState.Encoded} for the optional tables in a state snapshot
 * @category models
 */
export class AccessMemoryState extends S.Opaque<AccessMemoryState, { readonly brand: unique symbol }>()(
  S.Struct({
    accounts: emptyTable(MemoryAccount),
    memberships: emptyTable(MemoryMembership),
    lines: emptyTable(Activity.pipe(S.toType)),
    memberRowsWritten: emptyTable(OrganizationId)
  }).pipe($I.annotate("AccessMemoryState", { description: "The access tables in memory, initially empty" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace AccessMemoryState {
  /**
   * The seed tables as supplied. An omitted table starts empty.
   *
   * @see {@link AccessMemoryState} for the schema that starts omitted tables empty
   * @category models
   */
  export interface Encoded {
    readonly accounts?: ReadonlyArray<MemoryAccount.Encoded>
    readonly memberships?: ReadonlyArray<MemoryMembership.Encoded>
    readonly lines?: ReadonlyArray<Activity>
    readonly memberRowsWritten?: ReadonlyArray<OrganizationId.Encoded>
  }
}

/**
 * The twin seed boundary, normalizing account keys and filling absent tables
 *
 * **Details**
 *
 * The access twin starts with the tables defined by {@link AccessMemoryState}. For each account supplied,
 * {@link SeedAccount} derives the normalized lookup key from the email address. Missing tables start empty.
 *
 * @see {@link AccessSeedInput.Encoded} for the tables a test can supply to the access services
 * @category models
 */
export class AccessSeedInput extends S.Opaque<AccessSeedInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...AccessMemoryState.fields,
    accounts: emptyTable(SeedAccount)
  }).pipe(
    $I.annotate("AccessSeedInput", {
      description: "The twin seed boundary, normalizing account keys and filling absent tables"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace AccessSeedInput {
  /**
   * The optional seed tables supplied to the in-memory services. Email lookup keys are derived during decoding.
   *
   * @see {@link AccessSeedInput} for how missing tables and account keys are filled in
   * @category models
   */
  export interface Encoded {
    readonly accounts?: ReadonlyArray<SeedAccount.Encoded>
    readonly memberships?: ReadonlyArray<MemoryMembership.Encoded>
    readonly lines?: ReadonlyArray<Activity>
    readonly memberRowsWritten?: ReadonlyArray<OrganizationId.Encoded>
  }
}

/**
 * One shared reference to the tables in {@link AccessMemoryState}.
 *
 * @category services
 */
export interface AccessMemoryRefShape extends Ref.Ref<AccessMemoryState> {}

/**
 * The reference through which the in-memory twins share one {@link AccessMemoryState}.
 *
 * @category services
 */
export class AccessMemoryRef extends Context.Service<AccessMemoryRef, AccessMemoryRefShape>()(
  $I.id("AccessMemoryRef")
) {
  /** A fresh state holding `seed`. */
  static readonly layer = (seed: AccessMemoryState) => Layer.effect(AccessMemoryRef, Ref.make(seed))

  /** A fresh state starting from {@link AccessSeedInput}, empty without a seed, for the memory layers of the ports. */
  static readonly seeded = (seed?: AccessSeedInput.Encoded): Layer.Layer<AccessMemoryRef> =>
    AccessSeedInput.decodeEffect({ ...seed }).pipe(
      Effect.catchTag("SchemaError", () => Effect.die(Invariant.make({ message: "Invalid access memory seed" }))),
      Effect.map((state) => AccessMemoryRef.layer(AccessMemoryState.make(state))),
      Layer.unwrap
    )
}
