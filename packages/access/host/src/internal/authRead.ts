/**
 * Shared read-only helpers and row schemas for reading Better Auth's `member`, `user`, `organization`, `team`,
 * `teamMember` and `organizationRole` models through `BetterAuth.adapter`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { BetterAuthReadAdapter, BetterAuthWhere } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"

import { DefinedRoleName, PluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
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
    name: DisplayName.pipe(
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
    teamId: TeamId.pipe(S.annotateKey({ description: "The team identifier" })),
    userId: UserId.pipe(S.annotateKey({ description: "The user identifier in the team" }))
  }).pipe($I.annotate("AdapterTeamMember", { description: "A team member link read through Better Auth's adapter" }))
) {
  static readonly decodeManyEffect = S.decodeUnknownEffect(S.Array(this))
}

class AdapterOrganizationRole extends S.Opaque<AdapterOrganizationRole, { readonly brand: unique symbol }>()(
  S.Struct({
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
 * Decoded fields of one `member` row returned by Better Auth's database adapter.
 *
 * @category models
 */
export interface StoredMember {
  readonly id: MemberId
  readonly organizationId: OrganizationId
  readonly userId: O.Option<UserId>
  readonly name: O.Option<DisplayName>
  readonly role: Role
  readonly createdAt: O.Option<Instant>
  readonly removedAt: O.Option<string>
  readonly definedRole: O.Option<DefinedRoleName>
}

/**
 * Decoded fields of one `user` row returned by Better Auth's database adapter.
 *
 * @category models
 */
export interface StoredUser {
  readonly id: UserId
  readonly name: DisplayName
  readonly email: AccountEmail
}

/**
 * Decoded fields of one `organization` row returned by Better Auth's database adapter.
 *
 * @category models
 */
export interface StoredOrganization {
  readonly id: OrganizationId
  readonly name: DisplayName
}

/**
 * Decoded fields of one `team` row returned by Better Auth's database adapter.
 *
 * @category models
 */
export interface StoredTeam {
  readonly id: TeamId
  readonly name: DisplayName
  readonly organizationId: OrganizationId
}

/**
 * Decoded fields of one `teamMember` row returned by Better Auth's database adapter.
 *
 * @category models
 */
export interface StoredTeamMember {
  readonly teamId: TeamId
  readonly userId: UserId
}

/**
 * Decoded fields of one `organizationRole` row returned by Better Auth's database adapter.
 *
 * @category models
 */
export interface StoredOrganizationRole {
  readonly role: DefinedRoleName
  readonly base: Role
  readonly permission: PluginPermissions
}

/**
 * Decoders for each Better Auth model read through `BetterAuth.adapter`.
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
 * Finds one decoded Better Auth model row matching `where` through Better Auth's adapter.
 *
 * @category getters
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
 * Finds all decoded Better Auth model rows matching `where` through Better Auth's adapter, paging until exhausted.
 *
 * @category getters
 */
export const findAuthRows = Effect.fnUntraced(function* <A>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly spec: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<A>, S.SchemaError>
  }
  readonly where: ReadonlyArray<BetterAuthWhere>
}): Effect.fn.Return<ReadonlyArray<A>, BetterAuthError | S.SchemaError> {
  let collected: ReadonlyArray<A> = []
  let offset = 0
  for (;;) {
    const page = yield* options.adapter.findMany({
      model: options.spec.model,
      where: options.where,
      limit: pageLimit,
      offset
    })
    const decoded = yield* options.spec.many(page)
    collected = A.appendAll(collected, decoded)
    if (page.length < pageLimit) return collected
    offset += pageLimit
  }
})

/**
 * Finds all decoded Better Auth model rows whose `field` matches any value in `ids`, chunked for D1 bind limits.
 *
 * @category getters
 */
export const findAuthRowsByIds = Effect.fnUntraced(function* <A>(options: {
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
 * Indexes decoded Better Auth model rows by their `id` field.
 *
 * @category getters
 */
export const indexAuthRowsById = <A extends { readonly id: string }>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly spec: {
    readonly model: string
    readonly many: (input: unknown) => Effect.Effect<ReadonlyArray<A>, S.SchemaError>
  }
  readonly ids: ReadonlyArray<string>
}): Effect.Effect<Readonly<Record<string, A>>, BetterAuthError | S.SchemaError> =>
  findAuthRowsByIds({
    adapter: options.adapter,
    spec: options.spec,
    field: "id",
    ids: options.ids
  }).pipe(Effect.map((rows) => R.fromEntries(A.map(rows, (row) => [row.id, row] as const))))

/**
 * Loads and indexes every linked `user` record referenced by `rows`.
 *
 * @category getters
 */
export const usersForMembers = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly rows: ReadonlyArray<StoredMember>
}): Effect.Effect<Readonly<Record<string, StoredUser>>, BetterAuthError | S.SchemaError> =>
  indexAuthRowsById({
    adapter: options.adapter,
    spec: AuthModels.user,
    ids: A.getSomes(A.map(options.rows, (row) => row.userId))
  })

/**
 * Resolves a member's display name (`user.name` when linked, falling back to `member.name`), failing as an invariant
 * if both are absent.
 *
 * @category getters
 */
export const resolveMemberName = (options: {
  readonly member: StoredMember
  readonly user: O.Option<StoredUser>
}): Effect.Effect<DisplayName> =>
  options.user.pipe(
    O.map((user) => user.name),
    O.orElse(() => options.member.name),
    O.match({
      onNone: () =>
        Effect.die(Invariant.make({ message: "Member row has neither a user name nor a stored member name" })),
      onSome: Effect.succeed
    })
  )

const createdTime = (row: StoredMember): number =>
  O.match(row.createdAt, {
    onNone: () => Number.POSITIVE_INFINITY,
    onSome: DateTime.toEpochMillis
  })

/**
 * Earliest-first ordering on `member` rows by `createdAt` ascending then `id` ascending.
 *
 * @category constants
 */
export const memberCreatedOrder: Order.Order<StoredMember> = Order.combine(
  Order.mapInput(Order.Number, createdTime),
  Order.mapInput(Order.String, (row) => row.id)
)
