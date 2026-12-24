/**
 * {@link PeopleStore} for an organization's people on D1 and Better Auth. `find`, `list` and `accountByEmail` read
 * through Better Auth's adapter, `list` as {@link PeopleList} reads it, the read the access model's `People` query
 * makes; `rowsWritten` reads whether `MemberRows` left a marker for the organization. `add` and `setRole` call Better
 * Auth's `api.addMember` and `api.updateMemberRole` and record their `PersonAdded` and `RoleChanged` activity lines
 * from the organization after-hooks. `setRole` checks the last-admin rule before calling Better Auth, serialized per
 * organization, and passes the acting person's headers. `remove` stays our own write because activity and imports keep
 * a foreign key on `member`.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"

import type { SQL } from "drizzle-orm"
import { and, desc, eq, exists, isNotNull, isNull, ne, or, sql } from "drizzle-orm"
import { QueryBuilder, alias } from "drizzle-orm/sqlite-core"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthApiError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { HookRefused } from "@beep/better-auth/Hooks"
import { D1, NoRows } from "@beep/d1/D1"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { AuthRefusalCode } from "@inventory/access-contract/Session/values/AuthRefusalCode.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { PeopleList } from "@inventory/access-domain/People/PeopleList.port"
import type { AddPersonWrite, PeopleStoreShape } from "@inventory/access-domain/People/PeopleStore.port"
import { AccountMembership, PeopleStore, SetRoleWrite, lineFor } from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { AddWrite } from "@inventory/access-domain/People/values/AddWrite.value"
import { RemoveWrite } from "@inventory/access-domain/People/values/RemoveWrite.value"
import { RoleWrite } from "@inventory/access-domain/People/values/RoleWrite.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import { StorageUnavailable, storageUnreachable } from "@inventory/kernel/Storage"
import { DisplayName, Instant } from "@inventory/kernel/Text"

import { accessProjectionMarker } from "./AccessProjectionMarker.table.ts"
import { activity } from "./Activity.table.ts"
import { member } from "./Member.table.ts"
import { PeopleListD1 } from "./PeopleList.adapter.ts"
import { ReservedTestAccounts } from "./TestAccounts.config.ts"
import { auditLine } from "./internal/auditLine.ts"
import { missingEndpoint, refusalCodeOf, requireActingHeaders } from "./internal/authApi.ts"
import type { StoredMember, StoredUser } from "./internal/authRead.ts"
import { AuthModels, findAuthRow, personOfMember } from "./internal/authRead.ts"
import { $I } from "./internal/identity.ts"
import { memberRowsProjection } from "./internal/markerChecks.ts"
import type { OrganizationAuditHooksShape } from "./internal/organizationHooks.ts"
import { OrganizationAuditHooks } from "./internal/organizationHooks.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const Ids = S.Array(
  S.Struct({ id: S.String.pipe(S.annotateKey({ description: "The id reported by the write" })) })
).pipe($I.annotate("Ids", { description: "The ids a write returned" }))

class AddMemberAnswer extends S.Opaque<AddMemberAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: MemberId.pipe(S.annotateKey({ description: "The membership identifier created by Better Auth" }))
  }).pipe($I.annotate("AddMemberAnswer", { description: "The member returned by Better Auth addMember" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class UpdateMemberRoleAnswer extends S.Opaque<UpdateMemberRoleAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: MemberId.pipe(S.annotateKey({ description: "The membership identifier updated by Better Auth" })),
    role: Role.pipe(S.annotateKey({ description: "The member role persisted by Better Auth" }))
  }).pipe($I.annotate("UpdateMemberRoleAnswer", { description: "The member returned by Better Auth updateMemberRole" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class HookUser extends S.Opaque<HookUser, { readonly brand: unique symbol }>()(
  S.Struct({
    name: DisplayName.pipe(S.annotateKey({ description: "The user's display name" }))
  }).pipe($I.annotate("HookUser", { description: "The user payload received by an organization hook" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const PeopleActivityAction = LiteralKit(["PersonAdded", "RoleChanged"]).pipe(
  $I.annotate("PeopleActivityAction", { description: "The stored action code for a People audit line" })
)
type PeopleActivityAction = typeof PeopleActivityAction.Type

/** Another admin of the organization, in the subquery that looks for one. */
const admin = alias(member, "admin")

/** One member of one organization, as a write's guard names it. */
interface Scoped {
  readonly org: string
  readonly member: string
}

/** True while the organization would still have an admin other than this member. */
const anotherAdmin = ({ org, member: memberId }: Scoped): SQL =>
  exists(
    new QueryBuilder()
      .select({ one: sql`1` })
      .from(admin)
      .where(
        and(eq(admin.organizationId, org), eq(admin.role, "admin"), ne(admin.id, memberId), isNotNull(admin.userId))
      )
  )

/** A current member of the organization: a removal that lands first leaves nothing to change or record. */
const current = ({ org, member: memberId }: Scoped): SQL | undefined =>
  and(eq(member.organizationId, org), eq(member.id, memberId), isNull(member.removedAt))

/** A member may be removed while they are not the last admin: the audit line and the removal share it. */
const removable = (r: Scoped): SQL | undefined => and(current(r), or(ne(member.role, "admin"), anotherAdmin(r)))

/**
 * {@link PeopleStore} over `member` and `user`. Reads go through Better Auth's adapter; `add` and `setRole` call Better
 * Auth's `api.addMember` and `api.updateMemberRole`; `remove` stays our named write so `member` rows remain unlinked
 * rather than deleted.
 * decision: 2026-12-09-removing-a-member-stays-our-own-write
 *
 * @category layers
 */
export const PeopleStoreD1: Layer.Layer<PeopleStore, never, BetterAuth | D1 | D1Client.D1Client> = Layer.effect(
  PeopleStore,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
    const people = yield* PeopleList
    const reservations = yield* ReservedTestAccounts
    const { batch } = yield* D1
    const query = yield* drizzleReads

    const locks = MutableHashMap.empty<OrganizationId, Semaphore.Semaphore>()
    const lockFor = (org: OrganizationId): Semaphore.Semaphore => {
      const existing = MutableHashMap.get(locks, org)
      if (O.isSome(existing)) return existing.value
      const lock = Semaphore.makeUnsafe(1)
      MutableHashMap.set(locks, org, lock)
      return lock
    }

    const hydratePerson = Effect.fnUntraced(function* (
      found: O.Option<StoredMember>
    ): Effect.fn.Return<O.Option<Person>, BetterAuthError | S.SchemaError> {
      if (O.isNone(found)) return O.none()
      const row = found.value
      let user: O.Option<StoredUser> = O.none()
      if (O.isSome(row.userId)) {
        user = yield* findAuthRow({
          adapter: auth.adapter,
          spec: AuthModels.user,
          where: [{ field: "id", value: row.userId.value }]
        })
      }
      const person = yield* personOfMember({ member: row, user })
      return O.some(person)
    })

    const findMembership = (input: { readonly org: OrganizationId; readonly userId: UserId }) =>
      findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: input.org },
          { field: "userId", value: input.userId },
          { field: "removedAt", value: null }
        ]
      }).pipe(Effect.flatMap(hydratePerson))

    const insertActivity = yield* Drizzle.statement({
      Request: S.Struct({
        line: Activity.pipe(S.annotateKey({ description: "The audit line written by the organization hook" })),
        action: PeopleActivityAction.pipe(S.annotateKey({ description: "The stored People action name" })),
        fact: S.String.pipe(S.annotateKey({ description: "The encoded JSON audit fact" }))
      }),
      Result: NoRows,
      build: ({ request: { line, action, fact }, db }) =>
        db.insert(activity).values({
          id: line.id,
          organizationId: line.organizationId,
          actorId: line.actorId,
          actorName: line.actorName,
          action,
          detail: "",
          agent: line.agent,
          operator: line.operator,
          reference: line.reference,
          createdAt: line.createdAt,
          fact
        })
    })

    // Keeping our own removal: Better Auth's removeMember deletes the row, while activity and imports point at it.
    // The row stays with userId cleared and removedAt stamped.
    // decision: 2026-12-09-removing-a-member-stays-our-own-write
    const removedLine = yield* auditLine({ tag: "PersonRemoved", guard: removable })
    const unlinkMember = yield* Drizzle.statement({
      Request: S.Struct({
        org: OrganizationId.pipe(S.annotateKey({ description: "The tenant where the membership ends" })),
        member: MemberId.pipe(S.annotateKey({ description: "The member whose account is unlinked" })),
        at: Instant.pipe(S.annotateKey({ description: "The time the membership ended" }))
      }),
      Result: Ids,
      build: ({ request: r, db }) =>
        db.update(member).set({ userId: null, removedAt: r.at }).where(removable(r)).returning({ id: member.id })
    })

    const persistHookActivity = (input: {
      readonly line: Activity
      readonly action: PeopleActivityAction
      readonly fact: ActivityFact
    }): Effect.Effect<void, HookRefused> =>
      ActivityFact.FromJson.encodeEffect(input.fact).pipe(
        Effect.mapError(() => HookRefused.make({ message: "The activity fact could not be encoded." })),
        Effect.flatMap((fact) =>
          batch([insertActivity({ line: input.line, action: input.action, fact })]).pipe(
            Effect.mapError(() => HookRefused.make({ message: "The activity line could not be saved." }))
          )
        ),
        Effect.asVoid
      )

    const hooksForAdd = (write: AddPersonWrite): OrganizationAuditHooksShape => {
      const onMemberAdded: OrganizationAuditHooksShape["onMemberAdded"] = Effect.fn("PeopleStore.onMemberAdded")(
        function* (event): Effect.fn.Return<void, HookRefused> {
          const { name } = yield* HookUser.decodeUnknownEffect(event.user).pipe(
            Effect.mapError(() => HookRefused.make({ message: "The added person's name could not be read." }))
          )
          yield* persistHookActivity({
            line: write.audit,
            action: "PersonAdded",
            fact: ActivityFact.cases.PersonAdded.make({ name, role: write.role })
          })
        }
      )
      const onMemberRoleUpdated: OrganizationAuditHooksShape["onMemberRoleUpdated"] = () => Effect.void
      return { onMemberAdded, onMemberRoleUpdated }
    }

    const hooksForSetRole = (write: SetRoleWrite): OrganizationAuditHooksShape => {
      const onMemberAdded: OrganizationAuditHooksShape["onMemberAdded"] = () => Effect.void
      const onMemberRoleUpdated: OrganizationAuditHooksShape["onMemberRoleUpdated"] = Effect.fn(
        "PeopleStore.onMemberRoleUpdated"
      )(function* (event): Effect.fn.Return<void, HookRefused> {
        const previous = yield* Role.decodeUnknownOption(event.previousRole).pipe(
          Effect.fromOption(() => HookRefused.make({ message: "The member's previous role could not be read." }))
        )
        const line = lineFor(write, previous)
        if (O.isNone(line)) return
        const { name } = yield* HookUser.decodeUnknownEffect(event.user).pipe(
          Effect.mapError(() => HookRefused.make({ message: "The member's name could not be read." }))
        )
        yield* persistHookActivity({
          line: line.value,
          action: "RoleChanged",
          fact: ActivityFact.cases.RoleChanged.make({ name, from: previous, to: write.role })
        })
      })
      return { onMemberAdded, onMemberRoleUpdated }
    }

    const find: PeopleStoreShape["find"] = Effect.fn("People.one")(function* (scope: {
      readonly organization: OrganizationId
      readonly member: MemberId
    }): Effect.fn.Return<O.Option<Person>, StorageUnavailable> {
      // Made from ids already read, checked again, so nothing is refused here.
      return yield* findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: scope.organization },
          { field: "id", value: scope.member },
          { field: "removedAt", value: null }
        ]
      }).pipe(Effect.flatMap(hydratePerson), readRefused("People.one"))
    })

    const accountOf: PeopleStoreShape["accountOf"] = Effect.fn("People.accountOf")(function* (scope: {
      readonly organization: OrganizationId
      readonly member: MemberId
    }): Effect.fn.Return<O.Option<UserId>, StorageUnavailable> {
      return yield* findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: scope.organization },
          { field: "id", value: scope.member },
          { field: "removedAt", value: null }
        ]
      }).pipe(Effect.map(O.flatMap((row) => row.userId)), readRefused("People.accountOf"))
    })

    // Founding and AddMember both adopt the reserved ids of a fresh rehearsal. A current
    // account link wins. Never offer a removed row or a row that belongs to another account.
    const membershipOfAccount: PeopleStoreShape["membershipOfAccount"] = (scope) => {
      const reserved = A.findFirst(reservations, (account) => account.userId === scope.userId).pipe(
        O.flatMap((account) => A.findFirst(account.memberships, (row) => row.organizationId === scope.organization))
      )
      const linked = eq(member.userId, scope.userId)
      const eligible = O.match(reserved, {
        onNone: () => linked,
        onSome: (row) => or(linked, and(eq(member.id, row.memberId), isNull(member.userId), isNull(member.removedAt)))
      })
      return query((db) =>
        db
          .select({ memberId: member.id, role: member.role, removedAt: member.removedAt })
          .from(member)
          .where(and(eq(member.organizationId, scope.organization), eligible))
          .orderBy(desc(member.userId))
          .limit(1)
      ).pipe(
        Effect.map(A.head),
        Effect.flatMap(
          O.match({
            onNone: () => Effect.succeedNone,
            onSome: ({ memberId, role, removedAt }) =>
              AccountMembership.decodeUnknownEffect({
                memberId,
                role,
                removed: O.isSome(O.fromNullOr(removedAt))
              }).pipe(Effect.asSome)
          })
        ),
        readRefused("People.membershipOfAccount")
      )
    }

    // The People page's list is the one `PeopleList` reads, which the access model's `People` query reads too.
    const list: PeopleStoreShape["list"] = Effect.fn("People.list")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Person>, StorageUnavailable> {
      return yield* people.list(organization)
    })
    // A marker `MemberRowStoreD1` wrote under `MemberRows` for the organization: its rows are the model's.
    const rowsWritten: PeopleStoreShape["rowsWritten"] = Effect.fn("People.rowsWritten")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<boolean, StorageUnavailable> {
      return yield* query((db) =>
        db
          .select({ one: sql<number>`1`.as("one") })
          .from(accessProjectionMarker)
          .where(
            and(
              eq(accessProjectionMarker.organizationId, organization),
              eq(accessProjectionMarker.projection, memberRowsProjection)
            )
          )
          .limit(1)
      ).pipe(Effect.map(A.isReadonlyArrayNonEmpty), readRefused("People.rowsWritten"))
    })
    const accountByEmail: PeopleStoreShape["accountByEmail"] = Effect.fn("People.accountByEmail")(function* (
      email: AccountEmail
    ): Effect.fn.Return<O.Option<Account>, StorageUnavailable> {
      return yield* findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.user,
        where: [{ field: "email", value: Redacted.value(email), mode: "insensitive" }]
      }).pipe(
        Effect.map(O.map((found) => Account.make({ userId: found.id, name: found.name }))),
        readRefused("People.accountByEmail")
      )
    })

    const handleAddFailure = Effect.fnUntraced(function* (input: {
      readonly failure: BetterAuthApiError
      readonly org: OrganizationId
      readonly userId: UserId
    }): Effect.fn.Return<AddWrite, StorageUnavailable> {
      const code = refusalCodeOf(input.failure)
      if (O.contains(code, AuthRefusalCode.Enum.USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION)) {
        const existing = yield* findMembership({ org: input.org, userId: input.userId }).pipe(
          readRefused("People.membership")
        )
        return AddWrite.cases.AlreadyMember.make({ existing })
      }
      return yield* storageUnreachable({ during: "Write", failure: input.failure })
    })

    const add: PeopleStoreShape["add"] = Effect.fn("People.add")(function* (write): Effect.fn.Return<
      AddWrite,
      StorageUnavailable
    > {
      const endpoint = O.fromUndefinedOr(auth.api.addMember)
      if (O.isNone(endpoint)) return yield* missingEndpoint("addMember")
      const org = write.audit.organizationId
      return yield* endpoint
        .value({ body: { organizationId: org, userId: write.account.userId, role: write.role } })
        .pipe(
          BetterAuth.runApi,
          Effect.provideService(OrganizationAuditHooks, hooksForAdd(write)),
          Effect.catchDefect((failure) => storageUnreachable({ during: "Write", failure })),
          Effect.flatMap((raw) =>
            AddMemberAnswer.decodeUnknownEffect(raw).pipe(
              Effect.catchTag("SchemaError", () =>
                Effect.die(Invariant.make({ message: "People.add: addMember answer failed schema decode" }))
              )
            )
          ),
          Effect.flatMap((added) => find({ organization: org, member: added.id })),
          Effect.map(
            O.match({
              onNone: (): AddWrite => AddWrite.cases.AlreadyMember.make({ existing: O.none() }),
              onSome: (person): AddWrite => AddWrite.cases.Added.make({ person })
            })
          ),
          Effect.catchTag("BetterAuthApiError", (failure) =>
            handleAddFailure({ failure, org, userId: write.account.userId })
          )
        )
    })

    const keepsLinkedAdmin = Effect.fnUntraced(
      function* (input: {
        readonly org: OrganizationId
        readonly write: SetRoleWrite
      }): Effect.fn.Return<O.Option<RoleWrite>, StorageUnavailable> {
        const found = yield* findAuthRow({
          adapter: auth.adapter,
          spec: AuthModels.member,
          where: [
            { field: "organizationId", value: input.org },
            { field: "id", value: input.write.member },
            { field: "removedAt", value: null }
          ]
        }).pipe(readRefused("People.setRole"))
        if (O.isNone(found)) return O.some(RoleWrite.cases.Missing.make({}))
        if (found.value.role !== "admin" || input.write.role === "admin") return O.none()
        const otherAdmins = yield* auth.adapter
          .count({
            model: "member",
            where: [
              { field: "organizationId", value: input.org },
              { field: "role", value: "admin" },
              { field: "id", operator: "ne", value: input.write.member },
              { field: "userId", operator: "ne", value: null },
              { field: "removedAt", value: null }
            ]
          })
          .pipe(readRefused("People.setRole"))
        return otherAdmins > 0 ? O.none() : O.some(RoleWrite.cases.LastAdmin.make({}))
      },
      Effect.mapError(() => StorageUnavailable.make({ during: "Write" }))
    )

    const handleSetRoleFailure = (failure: BetterAuthApiError): Effect.Effect<RoleWrite, StorageUnavailable> => {
      const code = refusalCodeOf(failure)
      if (O.contains(code, AuthRefusalCode.Enum.MEMBER_NOT_FOUND)) {
        return Effect.succeed(RoleWrite.cases.Missing.make({}))
      }
      if (O.contains(code, AuthRefusalCode.Enum.YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER)) {
        return Effect.succeed(RoleWrite.cases.LastAdmin.make({}))
      }
      return storageUnreachable({ during: "Write", failure })
    }

    const performSetRole = Effect.fnUntraced(function* (
      write: SetRoleWrite
    ): Effect.fn.Return<RoleWrite, StorageUnavailable> {
      const org = SetRoleWrite.organizationOf(write)
      const headers = yield* requireActingHeaders("People.setRole")
      const refused = yield* keepsLinkedAdmin({ org, write })
      if (O.isSome(refused)) return refused.value
      const endpoint = O.fromUndefinedOr(auth.api.updateMemberRole)
      if (O.isNone(endpoint)) return yield* missingEndpoint("updateMemberRole")
      return yield* endpoint
        .value({
          body: { organizationId: org, memberId: write.member, role: write.role },
          headers
        })
        .pipe(
          BetterAuth.runApi,
          Effect.provideService(OrganizationAuditHooks, hooksForSetRole(write)),
          Effect.catchDefect((failure) => storageUnreachable({ during: "Write", failure })),
          Effect.flatMap((raw) =>
            UpdateMemberRoleAnswer.decodeUnknownEffect(raw).pipe(
              Effect.catchTag("SchemaError", () =>
                Effect.die(Invariant.make({ message: "People.setRole: updateMemberRole answer failed schema decode" }))
              )
            )
          ),
          Effect.flatMap((updated) => find({ organization: org, member: updated.id })),
          Effect.map(
            O.match({
              onNone: (): RoleWrite => RoleWrite.cases.Missing.make({}),
              onSome: (person): RoleWrite => RoleWrite.cases.Changed.make({ person })
            })
          ),
          Effect.catchTag("BetterAuthApiError", handleSetRoleFailure)
        )
    })

    const setRole: PeopleStoreShape["setRole"] = Effect.fn("People.setRole")(function* (write): Effect.fn.Return<
      RoleWrite,
      StorageUnavailable
    > {
      const org = SetRoleWrite.organizationOf(write)
      return yield* performSetRole(write).pipe(Semaphore.withPermit(lockFor(org)))
    })

    const remove: PeopleStoreShape["remove"] = Effect.fn("People.remove")(function* (write): Effect.fn.Return<
      RemoveWrite,
      StorageUnavailable
    > {
      const org = write.audit.organizationId
      const [, unlinked] = yield* batch([
        // The audit line first, under the same condition as the removal, so it is written only if the removal is.
        removedLine({ line: write.audit, member: write.member }),
        // The row stays: the audit trail and the imports this person made point at it. Unlinking the account
        // ends their access at once; the stamp keeps them out of every list.
        unlinkMember({ org, member: write.member, at: write.audit.createdAt })
      ]).pipe(writeRefused("People.remove"))
      if (A.isReadonlyArrayNonEmpty(unlinked)) return RemoveWrite.cases.Removed.make({})
      const still = yield* find({ organization: org, member: write.member })
      return O.isSome(still) ? RemoveWrite.cases.LastAdmin.make({}) : RemoveWrite.cases.Missing.make({})
    })
    return PeopleStore.of({
      find,
      list,
      accountOf,
      membershipOfAccount,
      rowsWritten,
      accountByEmail,
      add,
      setRole,
      remove
    })
  })
).pipe(Layer.provide(Drizzle.layer), Layer.provide(PeopleListD1))
