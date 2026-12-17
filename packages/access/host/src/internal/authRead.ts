/**
 * Shared read helpers use the {@link AuthModels} decoders to read Better Auth's `member`, `user`,
 * `organization`, `team`, `teamMember` and `organizationRole` rows through the {@link BetterAuthReadAdapter}
 * exposed by `BetterAuth.adapter`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { BetterAuthReadAdapter, BetterAuthWhere } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import { DefinedRoleName, PluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import type { Instant } from "@inventory/kernel/Text"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "./identity.ts"

const AdapterInstant = S.Union([S.DateTimeUtcFromDate, S.DateTimeUtcFromString])

class AdapterMember extends S.Opaque<AdapterMember, { readonly brand: unique symbol }>()(
  S.Struct({
    id: MemberId.pipe(S.annotateKey({ description: "The member identifier" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the member belongs to" })),
    userId: UserId.pipe(
      S.annotateKey({ description: "The linked user identifier, when present" }),
      S.OptionFromOptionalNullOr
    ),
    name: S.String.pipe(
      S.annotateKey({ description: "The member display name stored on the row" }),
      S.OptionFromOptionalNullOr
    ),
    role: Role.pipe(S.annotateKey({ description: "The member's built-in role" })),
    createdAt: AdapterInstant.pipe(
      S.annotateKey({ description: "When the membership was created" }),
      S.OptionFromOptionalNullOr
    ),
    removedAt: S.String.pipe(
      S.annotateKey({ description: "When the member was unlinked, when removed" }),
      S.OptionFromOptionalNullOr
    ),
    definedRole: DefinedRoleName.pipe(
      S.annotateKey({ description: "The optional defined role held by the member" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe($I.annotate("AdapterMember", { description: "A member record read through Better Auth's adapter" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly decodeManyEffect = S.decodeUnknownEffect(S.Array(this))
}

class AdapterUser extends S.Opaque<AdapterUser, { readonly brand: unique symbol }>()(
  S.Struct({
    id: UserId.pipe(S.annotateKey({ description: "The user identifier" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The user's display name" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The user's sign-in email" }))
  }).pipe($I.annotate("AdapterUser", { description: "A user record read through Better Auth's adapter" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly decodeManyEffect = S.decodeUnknownEffect(S.Array(this))
}

/**
 * Whether an account email is verified, as PostgreSQL boolean or SQLite integer bit
 *
 * **Details**
 *
 * Better Auth's Drizzle adapter answers `user.emailVerified` as stored, 0 or 1 on D1, where Kysely gives `false` or
 * `true`: both read as one boolean here.
 *
 * @see {@link VerifiedFlag.Encoded} for the stored forms it reads
 * @category models
 */
export const VerifiedFlag = S.Union([S.Boolean, S.BooleanFromBit]).pipe(
  $I.annotate("VerifiedFlag", {
    description: "Whether an account email is verified, as PostgreSQL boolean or SQLite integer bit"
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type VerifiedFlag = typeof VerifiedFlag.Type

export declare namespace VerifiedFlag {
  /**
   * The stored forms of the flag: a boolean, or the integer bit 0 or 1.
   *
   * @see {@link VerifiedFlag} for the boolean it reads as
   * @category models
   */
  export type Encoded = boolean | 0 | 1
}

class AdapterVerifiedUser extends S.Opaque<AdapterVerifiedUser, { readonly brand: unique symbol }>()(
  S.Struct({
    emailVerified: VerifiedFlag.pipe(S.annotateKey({ description: "Whether the user's sign-in email is verified" }))
  }).pipe(
    $I.annotate("AdapterVerifiedUser", {
      description: "Whether a user's email is verified, read through Better Auth's adapter"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class AdapterOrganization extends S.Opaque<AdapterOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    id: OrganizationId.pipe(S.annotateKey({ description: "The organization identifier" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The organization's display name" }))
  }).pipe($I.annotate("AdapterOrganization", { description: "An organization read through Better Auth's adapter" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly decodeManyEffect = S.decodeUnknownEffect(S.Array(this))
}

class AdapterTeam extends S.Opaque<AdapterTeam, { readonly brand: unique symbol }>()(
  S.Struct({
    id: TeamId.pipe(S.annotateKey({ description: "The team identifier" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The team's display name" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The team's organization identifier" }))
  }).pipe($I.annotate("AdapterTeam", { description: "A team record read through Better Auth's adapter" }))
) {
  static readonly decodeManyEffect = S.decodeUnknownEffect(S.Array(this))
}

class AdapterTeamMember extends S.Opaque<AdapterTeamMember, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The team membership identifier" })),
    teamId: TeamId.pipe(S.annotateKey({ description: "The team identifier" })),
    userId: UserId.pipe(S.annotateKey({ description: "The user identifier in the team" }))
  }).pipe($I.annotate("AdapterTeamMember", { description: "A team member link read through Better Auth's adapter" }))
) {
  static readonly decodeManyEffect = S.decodeUnknownEffect(S.Array(this))
}

class AdapterOrganizationRole extends S.Opaque<AdapterOrganizationRole, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The organization role identifier" })),
    role: DefinedRoleName.pipe(S.annotateKey({ description: "The defined role name" })),
    base: Role.pipe(S.annotateKey({ description: "The built-in base role narrowed by this role" })),
    permission: S.Union([PluginPermissions.FromJson, PluginPermissions]).pipe(
      S.annotateKey({ description: "The plugin permissions granted by this role" })
    )
  }).pipe(
    $I.annotate("AdapterOrganizationRole", {
      description: "An organization role record read through Better Auth's adapter"
    })
  )
) {
  static readonly decodeManyEffect = S.decodeUnknownEffect(S.Array(this))
}

/**
 * Fields decoded from one Better Auth `member` row by the `member` entry in {@link AuthModels}.
 *
 * @category models
 */
export interface StoredMember {
  readonly id: MemberId
  readonly organizationId: OrganizationId
  readonly userId: O.Option<UserId>
  readonly name: O.Option<string>
  readonly role: Role
  readonly createdAt: O.Option<Instant>
  readonly removedAt: O.Option<string>
  readonly definedRole: O.Option<DefinedRoleName>
}

/**
 * Fields decoded from one Better Auth `user` row by the `user` entry in {@link AuthModels}.
 *
 * @category models
 */
export interface StoredUser {
  readonly id: UserId
  readonly name: DisplayName
  readonly email: AccountEmail
}

/**
 * The `verification` entry in {@link AuthModels} uses {@link VerifiedFlag} to read whether a user's email is
 * verified.
 *
 * @category models
 */
export interface StoredVerification {
  readonly emailVerified: boolean
}

/**
 * Fields decoded from one Better Auth `organization` row by the `organization` entry in {@link AuthModels}.
 *
 * @category models
 */
export interface StoredOrganization {
  readonly id: OrganizationId
  readonly name: DisplayName
}

/**
 * Fields decoded from one Better Auth `team` row by the `team` entry in {@link AuthModels}.
 *
 * @category models
 */
export interface StoredTeam {
  readonly id: TeamId
  readonly name: DisplayName
  readonly organizationId: OrganizationId
}

/**
 * Fields decoded from one Better Auth `teamMember` row by the `teamMember` entry in {@link AuthModels}.
 *
 * @category models
 */
export interface StoredTeamMember {
  readonly id: string
  readonly teamId: TeamId
  readonly userId: UserId
}

/**
 * The `organizationRole` decoder in {@link AuthModels} reads a role's {@link PluginPermissions} from JSON text
 * or an object.
 *
 * @category models
 */
export interface StoredOrganizationRole {
  readonly id: string
  readonly role: DefinedRoleName
  readonly base: Role
  readonly permission: PluginPermissions
}

/**
 * Decoders for Better Auth models read through `BetterAuth.adapter`. Pass an entry with `one` to
 * {@link findAuthRow} or an entry with `many` to {@link findAuthRows} as the `spec`.
 *
 * @category constants
 */
export const AuthModels: {
  readonly member: {
    readonly model: string
    readonly one: (input: unknown) => Effect.Effect<StoredMember, S.SchemaError>
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<StoredMember>, S.SchemaError>
  }
  readonly user: {
    readonly model: string
    readonly one: (input: unknown) => Effect.Effect<StoredUser, S.SchemaError>
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<StoredUser>, S.SchemaError>
  }
  readonly verification: {
    readonly model: string
    readonly one: (input: unknown) => Effect.Effect<StoredVerification, S.SchemaError>
  }
  readonly organization: {
    readonly model: string
    readonly one: (input: unknown) => Effect.Effect<StoredOrganization, S.SchemaError>
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<StoredOrganization>, S.SchemaError>
  }
  readonly team: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<StoredTeam>, S.SchemaError>
  }
  readonly teamMember: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<StoredTeamMember>, S.SchemaError>
  }
  readonly organizationRole: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<StoredOrganizationRole>, S.SchemaError>
  }
} = {
  member: { model: "member", one: AdapterMember.decodeUnknownEffect, many: AdapterMember.decodeManyEffect },
  user: { model: "user", one: AdapterUser.decodeUnknownEffect, many: AdapterUser.decodeManyEffect },
  verification: { model: "user", one: AdapterVerifiedUser.decodeUnknownEffect },
  organization: {
    model: "organization",
    one: AdapterOrganization.decodeUnknownEffect,
    many: AdapterOrganization.decodeManyEffect
  },
  team: { model: "team", many: AdapterTeam.decodeManyEffect },
  teamMember: { model: "teamMember", many: AdapterTeamMember.decodeManyEffect },
  organizationRole: { model: "organizationRole", many: AdapterOrganizationRole.decodeManyEffect }
}

const pageLimit = 1000
const idChunkSize = 50

/**
 * Finds one row matching `where` through a {@link BetterAuthReadAdapter} and decodes it with the supplied
 * {@link AuthModels} entry.
 *
 * @category programs
 */
export const findAuthRow = Effect.fnUntraced(function* <A>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly spec: {
    readonly model: string
    readonly one: (input: unknown) => Effect.Effect<A, S.SchemaError>
  }
  readonly where: ReadonlyArray<BetterAuthWhere>
}): Effect.fn.Return<O.Option<A>, BetterAuthError | S.SchemaError> {
  const raw = yield* options.adapter.findOne({ model: options.spec.model, where: options.where })
  if (O.isNone(raw)) return O.none()
  const decoded = yield* options.spec.one(raw.value)
  return O.some(decoded)
})

/**
 * Reads all rows matching `where` through a {@link BetterAuthReadAdapter} using keyset pagination by ascending
 * `id`. The supplied {@link AuthModels} entry decodes each page.
 *
 * @category programs
 */
export const findAuthRows = Effect.fnUntraced(function* <A extends { readonly id: string }>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly spec: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<A>, S.SchemaError>
  }
  readonly where: ReadonlyArray<BetterAuthWhere>
}): Effect.fn.Return<ReadonlyArray<A>, BetterAuthError | S.SchemaError> {
  let collected: ReadonlyArray<A> = []
  let cursor: O.Option<string> = O.none()
  for (;;) {
    const where: ReadonlyArray<BetterAuthWhere> = O.isSome(cursor)
      ? A.append(options.where, { field: "id", operator: "gt", value: cursor.value })
      : options.where
    const page = yield* options.adapter.findMany({
      model: options.spec.model,
      where,
      sortBy: { field: "id", direction: "asc" },
      limit: pageLimit
    })
    const decoded = yield* options.spec.many(page)
    collected = A.appendAll(collected, decoded)
    if (page.length < pageLimit) return collected
    const last = A.last(decoded)
    if (O.isNone(last)) return collected
    cursor = O.some(last.value.id)
  }
})

/**
 * Finds all rows whose `field` matches any value in `ids`. Splits the IDs to respect D1 bind limits and reads
 * each chunk with {@link findAuthRows}.
 *
 * @category programs
 */
export const findAuthRowsByIds = Effect.fnUntraced(function* <A extends { readonly id: string }>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly spec: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<A>, S.SchemaError>
  }
  readonly field: string
  readonly ids: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<A>, BetterAuthError | S.SchemaError> {
  const unique = A.dedupe(options.ids)
  if (!A.isReadonlyArrayNonEmpty(unique)) return []
  const chunks = A.chunksOf(unique, idChunkSize)
  const pages = yield* Effect.forEach(
    chunks,
    (chunk) =>
      findAuthRows({
        adapter: options.adapter,
        spec: options.spec,
        where: [{ field: options.field, operator: "in", value: [...chunk] }]
      }),
    { concurrency: 1 }
  )
  return A.flatten(pages)
})

/**
 * Loads the requested rows with {@link findAuthRowsByIds} and indexes them by `id`.
 *
 * @category programs
 */
export const indexAuthRowsById = <A extends { readonly id: string }>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly spec: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<A>, S.SchemaError>
  }
  readonly ids: ReadonlyArray<string>
}): Effect.Effect<R.ReadonlyRecord<string, A>, BetterAuthError | S.SchemaError> =>
  findAuthRowsByIds({
    adapter: options.adapter,
    spec: options.spec,
    field: "id",
    ids: options.ids
  }).pipe(Effect.map((rows) => R.fromIterableBy(rows, (row) => row.id)))

/**
 * Loads each {@link StoredUser} referenced by the {@link StoredMember} rows and indexes the results by user ID.
 *
 * @category programs
 */
export const usersForMembers = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly rows: ReadonlyArray<StoredMember>
}): Effect.Effect<R.ReadonlyRecord<string, StoredUser>, BetterAuthError | S.SchemaError> =>
  indexAuthRowsById({
    adapter: options.adapter,
    spec: AuthModels.user,
    ids: A.getSomes(A.map(options.rows, (row) => row.userId))
  })

/**
 * Uses the linked {@link StoredUser} name, falling back to the {@link StoredMember} name. If both are absent,
 * the lookup dies with an {@link Invariant}.
 *
 * @category getters
 */
export const resolveMemberName = (options: {
  readonly member: StoredMember
  readonly user: O.Option<StoredUser>
}): Effect.Effect<DisplayName> =>
  options.user.pipe(
    O.map((user) => user.name),
    O.orElse(() => options.member.name.pipe(O.flatMap(DisplayName.decodeOption))),
    O.match({
      onNone: () =>
        Effect.die(Invariant.make({ message: "Member row has neither a user name nor a stored member name" })),
      onSome: Effect.succeed
    })
  )

/**
 * Builds the {@link Person} shown on the People page. {@link resolveMemberName} supplies the display name. The
 * linked account supplies the email, if any, and the membership supplies the account ID, role and joining time.
 *
 * @category converting
 */
export const personOfMember = Effect.fnUntraced(function* (options: {
  readonly member: StoredMember
  readonly user: O.Option<StoredUser>
}): Effect.fn.Return<Person> {
  const name = yield* resolveMemberName(options)
  return Person.make({
    memberId: options.member.id,
    userId: options.member.userId,
    name,
    email: O.map(options.user, (found) => found.email),
    role: options.member.role,
    joinedAt: options.member.createdAt
  })
})

const createdTime = (row: StoredMember): number =>
  O.match(row.createdAt, {
    onNone: () => Number.POSITIVE_INFINITY,
    onSome: DateTime.toEpochMillis
  })

const memberCreatedOrder: Order.Order<StoredMember> = Order.combine(
  Order.mapInput(Order.Number, createdTime),
  Order.mapInput(Order.String, (row) => row.id)
)

/**
 * Pairs each {@link StoredMember} with its {@link StoredOrganization}, ordered from earliest membership to
 * latest.
 *
 * @category programs
 */
export const sortedMembersWithOrganizations = Effect.fnUntraced(function* (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly rows: ReadonlyArray<StoredMember>
}): Effect.fn.Return<
  ReadonlyArray<{ readonly row: StoredMember; readonly organization: StoredOrganization }>,
  BetterAuthError | S.SchemaError
> {
  if (!A.isReadonlyArrayNonEmpty(options.rows)) return []
  const sorted = A.sort(options.rows, memberCreatedOrder)
  const orgs = yield* indexAuthRowsById({
    adapter: options.adapter,
    spec: AuthModels.organization,
    ids: A.map(sorted, (row) => row.organizationId)
  })
  return A.filterMap(
    sorted,
    Filter.fromPredicateOption((row) =>
      R.get(orgs, row.organizationId).pipe(O.map((organization) => ({ row, organization })))
    )
  )
})

/**
 * Finds the active membership of a {@link SignedInUser} or takes the earliest one from
 * {@link sortedMembersWithOrganizations}.
 *
 * @category programs
 */
export const activeOrEarliestMembership = Effect.fnUntraced(function* (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly user: SignedInUser
}): Effect.fn.Return<
  O.Option<{ readonly row: StoredMember; readonly organization: StoredOrganization }>,
  BetterAuthError | S.SchemaError
> {
  if (O.isSome(options.user.active)) {
    const row = yield* findAuthRow({
      adapter: options.adapter,
      spec: AuthModels.member,
      where: [
        { field: "userId", value: options.user.userId },
        { field: "organizationId", value: options.user.active.value }
      ]
    })
    if (O.isNone(row)) return O.none()
    const organization = yield* findAuthRow({
      adapter: options.adapter,
      spec: AuthModels.organization,
      where: [{ field: "id", value: row.value.organizationId }]
    })
    return organization.pipe(O.map((found) => ({ row: row.value, organization: found })))
  }
  const rows = yield* findAuthRows({
    adapter: options.adapter,
    spec: AuthModels.member,
    where: [{ field: "userId", value: options.user.userId }]
  })
  const pairs = yield* sortedMembersWithOrganizations({ adapter: options.adapter, rows })
  return A.head(pairs)
})
