/**
 * Five test accounts share six memberships in two organizations. Local development imports credentials
 * from `db accounts`, then a separate fixture links the reserved ids. Rehearsals link them through the
 * signed-in seed. Each person signs in through Better Auth.
 *
 * **Details**
 *
 * The page offers only accounts with linked memberships, and only when TEST_ACCOUNTS is on and the
 * stage has no test password. The roster can reserve ids under either test setting.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "./internal/identity.ts"

/**
 * The one password of every test account. Written in README.md; it opens nothing outside a local database.
 *
 * @category constants
 */
export const testAccountPassword = "local-test-password"

const membershipKeys = {
  memberId: MemberId.pipe(S.annotateKey({ description: "The member to link or create" })),
  organizationId: OrganizationId.pipe(S.annotateKey({ description: "The member's organization" }))
}

/**
 * Link a seeded member or create one with a role
 *
 * **Details**
 *
 * The two ways the seed gives an account a membership.
 *
 * @see {@link MembershipAction.Encoded} for the tagged operation before decoding
 * @category models
 */
export const MembershipAction = S.TaggedUnion({
  LinkExisting: membershipKeys,
  CreateMembership: {
    ...membershipKeys,
    role: Role.pipe(S.annotateKey({ description: "The new member's role" }))
  }
}).pipe($I.annotate("MembershipAction", { description: "Link a seeded member or create one with a role" }))

export type MembershipAction = typeof MembershipAction.Type

export declare namespace MembershipAction {
  /**
   * Link the local test account to a membership that is already seeded.
   *
   * @category models
   */
  export type LinkExisting = Extract<MembershipAction, { readonly _tag: "LinkExisting" }>
  /**
   * The encoded members of a link-existing action.
   *
   * @category models
   */
  export namespace LinkExisting {
    /**
     * The identifiers used to attach the test account to an existing membership.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LinkExisting"
      readonly memberId: MemberId.Encoded
      readonly organizationId: OrganizationId.Encoded
    }
  }
  /**
   * Create a membership for the local test account with the supplied role.
   *
   * @category models
   */
  export type CreateMembership = Extract<MembershipAction, { readonly _tag: "CreateMembership" }>
  /**
   * The encoded members of a create-membership action.
   *
   * @category models
   */
  export namespace CreateMembership {
    /**
     * The identifiers and role for the new test-account membership.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CreateMembership"
      readonly memberId: MemberId.Encoded
      readonly organizationId: OrganizationId.Encoded
      readonly role: Role.Encoded
    }
  }
  /**
   * The member and organization IDs tagged with the operation.
   * Only {@link MembershipAction.CreateMembership.Encoded} carries a role.
   *
   * @see {@link MembershipAction} for the schema that decodes the tagged operation
   * @category models
   */
  export type Encoded = LinkExisting.Encoded | CreateMembership.Encoded
}

/**
 * The CLI's nullable-role membership row
 *
 * **Details**
 *
 * A CLI membership row with an optional role.
 *
 * @see {@link SeededMembershipRow.Encoded} for the row with a role or null
 * @category models
 */
export class SeededMembershipRow extends S.Opaque<SeededMembershipRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...membershipKeys,
    role: Role.pipe(
      S.annotateKey({ description: "The new member's role, or null to link an existing member" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("SeededMembershipRow", { description: "The CLI's nullable-role membership row" }))
) {}

export declare namespace SeededMembershipRow {
  /**
   * The seed row's membership and organization identifiers, with a nullable role.
   *
   * @see {@link SeededMembershipRow} for the schema that decodes the role to an option
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly role: Role.Encoded | null
  }
}

/**
 * A membership reserved for a test account
 *
 * **Details**
 *
 * Decodes the original {@link SeededMembershipRow} format. Both kinds of id are now reserved in organizations.sql.
 * The credential generator leaves all membership writes to the local fixture or the signed-in seed.
 *
 * @see {@link SeededMembership.Encoded} for the CLI row written for each operation
 * @category models
 */
export const SeededMembership = SeededMembershipRow.pipe(
  S.decodeTo(
    MembershipAction.pipe(S.toType),
    SchemaTransformation.transform({
      decode: ({ role, ...membership }) =>
        O.match(role, {
          onNone: () => MembershipAction.cases.LinkExisting.make(membership),
          onSome: (role) => MembershipAction.cases.CreateMembership.make({ ...membership, role })
        }),
      encode: MembershipAction.match({
        LinkExisting: ({ memberId, organizationId }) =>
          SeededMembershipRow.make({ memberId, organizationId, role: O.none() }),
        CreateMembership: ({ memberId, organizationId, role }) =>
          SeededMembershipRow.make({ memberId, organizationId, role: O.some(role) })
      })
    })
  ),
  $I.annotate("SeededMembership", { description: "A membership reserved for a test account" })
)

export type SeededMembership = typeof SeededMembership.Type

export declare namespace SeededMembership {
  /**
   * The CLI row ({@link SeededMembershipRow.Encoded}) written for a seeded membership operation.
   *
   * @see {@link SeededMembership} for the schema that decodes the row to a seed operation
   * @category models
   */
  export type Encoded = SeededMembershipRow.Encoded
}

/**
 * A seeded sign-in account and its memberships
 *
 * **Details**
 *
 * An account in the local seed and its {@link SeededMembership} entries.
 *
 * @see {@link SeededAccount.Encoded} for the account row the CLI seed reads
 * @category models
 */
export class SeededAccount extends S.Opaque<SeededAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "The user the seed creates" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The account holder's display name" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The email the account signs in with" })),
    memberships: S.Array(SeededMembership).pipe(S.annotateKey({ description: "The organizations the account joins" }))
  }).pipe($I.annotate("SeededAccount", { description: "A seeded sign-in account and its memberships" }))
) {}

export declare namespace SeededAccount {
  /**
   * The test account and its membership rows for the CLI seed.
   *
   * @see {@link SeededAccount} for the schema that decodes the account and its memberships
   * @category models
   */
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly name: DisplayName.Encoded
    readonly email: AccountEmail.Encoded
    readonly memberships: ReadonlyArray<SeededMembership.Encoded>
  }
}

/**
 * The local test accounts in sign-in order
 *
 * **Details**
 *
 * The local seed as {@link SeededAccount} entries in sign-in order.
 *
 * @see {@link SeedList.Encoded} for the account rows before decoding
 * @category models
 */
export const SeedList = S.Array(SeededAccount).pipe(
  $I.annotate("SeedList", { description: "The local test accounts in sign-in order" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema),
    encodeResult: S.encodeResult(schema)
  }))
)

export type SeedList = typeof SeedList.Type

export declare namespace SeedList {
  /**
   * The local test account rows in sign-in order.
   *
   * @see {@link SeedList} for the schema that decodes the rows
   * @category models
   */
  export type Encoded = ReadonlyArray<SeededAccount.Encoded>
}

/**
 * The site's test accounts eligible to claim a reserved member id. Without a stage setting no id is reserved.
 *
 * @category services
 */
export const ReservedTestAccounts = Context.Reference<SeedList>($I.id("ReservedTestAccounts"), {
  defaultValue: () => []
})

const prairieAdminId = "mem_dana"
const northlineAdminId = "mem_elena"

/**
 * Find the first admin's account and member id together in the enabled seed list.
 * A later change of role cannot turn another reserved person into the original admin.
 *
 * @category getters
 */
export const reservedFirstAdmin = ({
  accounts,
  organization
}: {
  readonly accounts: SeedList
  readonly organization: OrganizationId
}) =>
  A.findFirst(accounts, (account) =>
    A.findFirst(
      account.memberships,
      (row) =>
        row.organizationId === organization && (row.memberId === prairieAdminId || row.memberId === northlineAdminId)
    ).pipe(O.map(({ memberId }) => ({ memberId, userId: account.userId, email: account.email })))
  )

/**
 * The local test accounts decoded by {@link SeedList} in sign-in order, with each membership decoded to a
 * {@link MembershipAction}.
 *
 * @category constants
 */
export const decodedSeededAccounts = SeedList.decodeResult([
  {
    userId: "usr_dana",
    name: "Dana Whitfield",
    email: "dana@example-works.test",
    memberships: [
      { memberId: prairieAdminId, organizationId: "org_prairie", role: null },
      { memberId: "mem_dana_northline", organizationId: "org_northline", role: "viewer" }
    ]
  },
  {
    userId: "usr_marcus",
    name: "Marcus Oyelaran",
    email: "marcus@example-works.test",
    memberships: [{ memberId: "mem_marcus", organizationId: "org_prairie", role: null }]
  },
  {
    userId: "usr_priya",
    name: "Priya Raman",
    email: "priya@example-works.test",
    memberships: [{ memberId: "mem_priya", organizationId: "org_prairie", role: null }]
  },
  {
    userId: "usr_elena",
    name: "Elena Sokolova",
    email: "elena@sample-supply.test",
    memberships: [{ memberId: northlineAdminId, organizationId: "org_northline", role: null }]
  },
  {
    userId: "usr_tom",
    name: "Tom Becker",
    email: "tom@sample-supply.test",
    memberships: [{ memberId: "mem_tom", organizationId: "org_northline", role: null }]
  }
]).pipe(Result.getOrThrowWith(() => Invariant.make({ message: "The local test account seed is invalid." })))

/**
 * The seeded people and their nullable-role membership rows, in sign-in order, for the app CLI. The CLI receives
 * {@link decodedSeededAccounts} encoded as {@link SeedList.Encoded}.
 *
 * @category constants
 */
export const seededAccounts = SeedList.encodeResult(decodedSeededAccounts).pipe(
  Result.getOrThrowWith(() => Invariant.make({ message: "The local test account seed is invalid." }))
)
