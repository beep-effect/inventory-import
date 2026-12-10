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

import type {
  BetterAuthFindManyQuery,
  BetterAuthFindOneQuery,
  BetterAuthReadAdapter,
  BetterAuthWhere
} from "@beep/better-auth/BetterAuth"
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

const pageLimit = 1000
const idChunkSize = 50

const readOneDecoded = Effect.fnUntraced(function* <A>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly query: BetterAuthFindOneQuery
  readonly decode: (input: unknown) => Effect.Effect<A, S.SchemaError>
}): Effect.fn.Return<O.Option<A>, BetterAuthError | S.SchemaError> {
  const raw = yield* options.adapter.findOne(options.query)
  if (O.isNone(raw)) return O.none()
  const decoded = yield* options.decode(raw.value)
  return O.some(decoded)
})

const readAllDecoded = Effect.fnUntraced(function* <A>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly query: BetterAuthFindManyQuery
  readonly decode: (input: unknown) => Effect.Effect<ReadonlyArray<A>, S.SchemaError>
}): Effect.fn.Return<ReadonlyArray<A>, BetterAuthError | S.SchemaError> {
  let collected: ReadonlyArray<A> = []
  let offset = 0
  for (;;) {
    const page = yield* options.adapter.findMany({
      ...options.query,
      limit: pageLimit,
      offset
    })
    const decoded = yield* options.decode(page)
    collected = collected.pipe(A.appendAll(decoded))
    if (page.length < pageLimit) return collected
    offset += pageLimit
  }
})

const readByIdsDecoded = Effect.fnUntraced(function* <A>(options: {
  readonly adapter: BetterAuthReadAdapter
  readonly model: string
  readonly field: string
  readonly ids: ReadonlyArray<string>
  readonly decode: (input: unknown) => Effect.Effect<ReadonlyArray<A>, S.SchemaError>
}): Effect.fn.Return<ReadonlyArray<A>, BetterAuthError | S.SchemaError> {
  const unique = options.ids.pipe(A.dedupe)
  if (!A.isReadonlyArrayNonEmpty(unique)) return []
  const chunks = unique.pipe(A.chunksOf(idChunkSize))
  const pages = yield* chunks.pipe(
    Effect.forEach(
      (chunk) =>
        readAllDecoded({
          adapter: options.adapter,
          query: { model: options.model, where: [{ field: options.field, operator: "in", value: [...chunk] }] },
          decode: options.decode
        }),
      { concurrency: 1 }
    )
  )
  return pages.pipe(A.flatten)
})

/**
 * Finds one decoded `member` record matching `where` through Better Auth's adapter.
 *
 * @category getters
 */
export const findMemberRow = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly where: ReadonlyArray<BetterAuthWhere>
}): Effect.Effect<O.Option<StoredMember>, BetterAuthError | S.SchemaError> =>
  readOneDecoded({
    adapter: options.adapter,
    query: { model: "member", where: options.where },
    decode: AdapterMember.decodeUnknownEffect
  })

/**
 * Finds all decoded `member` records matching `where` through Better Auth's adapter.
 *
 * @category getters
 */
export const findMemberRows = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly where: ReadonlyArray<BetterAuthWhere>
}): Effect.Effect<ReadonlyArray<StoredMember>, BetterAuthError | S.SchemaError> =>
  readAllDecoded({
    adapter: options.adapter,
    query: { model: "member", where: options.where },
    decode: AdapterMember.decodeManyEffect
  })

/**
 * Finds all decoded `member` records belonging to any user in `userIds`, chunked for D1 bind limits.
 *
 * @category getters
 */
export const findMemberRowsByUserIds = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly userIds: ReadonlyArray<UserId>
}): Effect.Effect<ReadonlyArray<StoredMember>, BetterAuthError | S.SchemaError> =>
  readByIdsDecoded({
    adapter: options.adapter,
    model: "member",
    field: "userId",
    ids: options.userIds,
    decode: AdapterMember.decodeManyEffect
  })

/**
 * Finds one decoded `user` record matching `where` through Better Auth's adapter.
 *
 * @category getters
 */
export const findUserRow = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly where: ReadonlyArray<BetterAuthWhere>
}): Effect.Effect<O.Option<StoredUser>, BetterAuthError | S.SchemaError> =>
  readOneDecoded({
    adapter: options.adapter,
    query: { model: "user", where: options.where },
    decode: AdapterUser.decodeUnknownEffect
  })

/**
 * Indexes decoded `user` records by `UserId` for a batch of member lookups.
 *
 * @category getters
 */
export const usersById = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly userIds: ReadonlyArray<UserId>
}): Effect.Effect<Readonly<Record<string, StoredUser>>, BetterAuthError | S.SchemaError> =>
  readByIdsDecoded({
    adapter: options.adapter,
    model: "user",
    field: "id",
    ids: options.userIds,
    decode: AdapterUser.decodeManyEffect
  }).pipe(Effect.map((rows) => R.fromEntries(rows.pipe(A.map((row) => [row.id, row] as const)))))

/**
 * Finds one decoded `organization` record by identifier through Better Auth's adapter.
 *
 * @category getters
 */
export const findOrganizationRow = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly id: OrganizationId
}): Effect.Effect<O.Option<StoredOrganization>, BetterAuthError | S.SchemaError> =>
  readOneDecoded({
    adapter: options.adapter,
    query: { model: "organization", where: [{ field: "id", value: options.id }] },
    decode: AdapterOrganization.decodeUnknownEffect
  })

/**
 * Indexes decoded `organization` records by `OrganizationId` for cross-organization reads.
 *
 * @category getters
 */
export const organizationsById = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly organizationIds: ReadonlyArray<OrganizationId>
}): Effect.Effect<Readonly<Record<string, StoredOrganization>>, BetterAuthError | S.SchemaError> =>
  readByIdsDecoded({
    adapter: options.adapter,
    model: "organization",
    field: "id",
    ids: options.organizationIds,
    decode: AdapterOrganization.decodeManyEffect
  }).pipe(Effect.map((rows) => R.fromEntries(rows.pipe(A.map((row) => [row.id, row] as const)))))

/**
 * Finds all decoded `team` records in `organizationId` through Better Auth's adapter.
 *
 * @category getters
 */
export const findTeamRows = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly organizationId: OrganizationId
}): Effect.Effect<ReadonlyArray<StoredTeam>, BetterAuthError | S.SchemaError> =>
  readAllDecoded({
    adapter: options.adapter,
    query: { model: "team", where: [{ field: "organizationId", value: options.organizationId }] },
    decode: AdapterTeam.decodeManyEffect
  })

/**
 * Finds all decoded `teamMember` links across `teamIds` through Better Auth's adapter.
 *
 * @category getters
 */
export const findTeamMemberRows = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly teamIds: ReadonlyArray<TeamId>
}): Effect.Effect<ReadonlyArray<StoredTeamMember>, BetterAuthError | S.SchemaError> =>
  readByIdsDecoded({
    adapter: options.adapter,
    model: "teamMember",
    field: "teamId",
    ids: options.teamIds,
    decode: AdapterTeamMember.decodeManyEffect
  })

/**
 * Finds all decoded `organizationRole` records in `organizationId` through Better Auth's adapter.
 *
 * @category getters
 */
export const findOrganizationRoleRows = (options: {
  readonly adapter: BetterAuthReadAdapter
  readonly organizationId: OrganizationId
}): Effect.Effect<ReadonlyArray<StoredOrganizationRole>, BetterAuthError | S.SchemaError> =>
  readAllDecoded({
    adapter: options.adapter,
    query: { model: "organizationRole", where: [{ field: "organizationId", value: options.organizationId }] },
    decode: AdapterOrganizationRole.decodeManyEffect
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
    Effect.fromOption(() => Invariant.make({ message: "Member row has neither a user name nor a stored member name" })),
    Effect.orDie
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
