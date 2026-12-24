/**
 * {@link PeopleStore} reads and changes an organization's members. Each change and its audit line are written
 * together or not at all. The audit line's organization scopes the write.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Activity } from "@inventory/kernel/Activity"
import type { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { MemberId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import {
  AccessMemoryRef,
  AccessMemoryState,
  MembershipLink,
  MemoryAccount,
  MemoryMembership
} from "../AccessState.memory.ts"
import { $I } from "../internal/identity.ts"
import { AdminCandidate, keepsAnAdmin } from "./LastAdmin.rules.ts"
import { Account } from "./values/Account.value.ts"
import { AddWrite } from "./values/AddWrite.value.ts"
import { RemoveWrite } from "./values/RemoveWrite.value.ts"
import { RoleWrite } from "./values/RoleWrite.value.ts"

/**
 * The account and role to add with an audit line
 *
 * **Details**
 *
 * The account, its new membership and the audit line written with it.
 *
 * @see {@link AddPersonWrite.Encoded} for the account, role and audit data supplied together
 * @category models
 */
export class AddPersonWrite extends S.Opaque<AddPersonWrite, { readonly brand: unique symbol }>()(
  S.Struct({ member: MemberId, account: Account, role: Role, audit: Activity.pipe(S.toType) }).pipe(
    $I.annotate("AddPersonWrite", { description: "The account and role to add with an audit line" })
  )
) {}

export declare namespace AddPersonWrite {
  /**
   * The member, account, requested role and associated audit line at the write boundary.
   *
   * @see {@link AddPersonWrite} for the schema that checks an add before it reaches the store
   * @category models
   */
  export interface Encoded {
    readonly member: MemberId.Encoded
    readonly account: Account.Encoded
    readonly role: Role.Encoded
    readonly audit: Activity
  }
}

/**
 * The audit line of a role change from one stored role
 *
 * **Details**
 *
 * The audit line of a role change, for one role the member may hold when the change lands.
 *
 * @see {@link RoleLine.Encoded} for the stored role paired with its audit line
 * @category models
 */
export class RoleLine extends S.Opaque<RoleLine, { readonly brand: unique symbol }>()(
  S.Struct({
    from: Role.pipe(S.annotateKey({ description: "The role the member must hold, as stored, for this line" })),
    audit: Activity.pipe(S.toType, S.annotateKey({ description: "The line that names the change from that role" }))
  }).pipe($I.annotate("RoleLine", { description: "The audit line of a role change from one stored role" }))
) {}

export declare namespace RoleLine {
  /**
   * A stored role and the audit line to use if that role changes.
   *
   * @see {@link RoleLine} for the schema that associates a prior role with a change record
   * @category models
   */
  export interface Encoded {
    readonly from: Role.Encoded
    readonly audit: Activity
  }
}

/**
 * The member's requested role, and the audit line for each role they may hold as it lands
 *
 * **Details**
 *
 * The write carries a {@link RoleLine} for each role the member may hold when the write lands.
 * The store uses {@link lineFor} to select the line whose `from` matches the stored role. If the member already
 * holds the requested role, the store records no line. Two overlapping requests for the same role therefore
 * record one change, and the line names the role that was actually replaced.
 *
 * @see {@link SetRoleWrite.Encoded} for the requested role and candidate audit lines
 * @category models
 */
export class SetRoleWrite extends S.Opaque<SetRoleWrite, { readonly brand: unique symbol }>()(
  S.Struct({ member: MemberId, role: Role, lines: S.NonEmptyArray(RoleLine) }).pipe(
    $I.annotate("SetRoleWrite", {
      description: "The member's requested role, and the audit line for each role they may hold as it lands"
    })
  )
) {
  /** The organization the write is scoped by: its lines'. */
  static readonly organizationOf = (write: SetRoleWrite): OrganizationId =>
    A.headNonEmpty(write.lines).audit.organizationId
}

export declare namespace SetRoleWrite {
  /**
   * The requested role and the candidate audit lines for the roles the member could hold.
   *
   * @see {@link SetRoleWrite} for the schema that checks a role change before the write
   * @category models
   */
  export interface Encoded {
    readonly member: MemberId.Encoded
    readonly role: Role.Encoded
    readonly lines: readonly [RoleLine.Encoded, ...ReadonlyArray<RoleLine.Encoded>]
  }
}

/**
 * Reads the audit entry in {@link SetRoleWrite} for `stored`. A request for the current role produces no line.
 *
 * @category getters
 */
export const lineFor: {
  /**
   * Data-last. Capture the stored role to read a pending write.
   *
   * **Example** (Choose the line that names the role actually replaced)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * import { RoleLine, SetRoleWrite, lineFor } from "@inventory/access-domain/People/PeopleStore.port"
   * import { Activity } from "@inventory/kernel/Activity"
   * import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
   *
   * const audit = Activity.make({
   *   id: ActivityId.make("00000000-0000-4000-8000-000000000200"),
   *   organizationId: OrganizationId.make("org_prairie"),
   *   actorId: MemberId.make("mem_admin"),
   *   actorName: "Dana",
   *   action: "ChangedRole",
   *   detail: "Promoted the member from viewer to editor",
   *   agent: O.none(),
   *   createdAt: DateTime.makeUnsafe("2026-11-14T00:00:00Z")
   * })
   * const write = SetRoleWrite.make({
   *   member: MemberId.make("mem_ana"),
   *   role: "editor",
   *   lines: [RoleLine.make({ from: "viewer", audit })]
   * })
   *
   *
   * const recordedForViewer = lineFor("viewer")
   *
   * O.map(recordedForViewer(write), (line) => line.detail)
   * // => O.some("Promoted the member from viewer to editor")
   * ```
   */
  (stored: Role): (write: SetRoleWrite) => O.Option<Activity>
  /**
   * Data-first. Compare a pending role with the stored role in one call.
   *
   * **Example** (Skip the line when the stored role already matches the request)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * import { RoleLine, SetRoleWrite, lineFor } from "@inventory/access-domain/People/PeopleStore.port"
   * import { Activity } from "@inventory/kernel/Activity"
   * import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
   *
   * const audit = Activity.make({
   *   id: ActivityId.make("00000000-0000-4000-8000-000000000200"),
   *   organizationId: OrganizationId.make("org_prairie"),
   *   actorId: MemberId.make("mem_admin"),
   *   actorName: "Dana",
   *   action: "ChangedRole",
   *   detail: "Promoted the member from viewer to editor",
   *   agent: O.none(),
   *   createdAt: DateTime.makeUnsafe("2026-11-14T00:00:00Z")
   * })
   * const write = SetRoleWrite.make({
   *   member: MemberId.make("mem_ana"),
   *   role: "editor",
   *   lines: [RoleLine.make({ from: "viewer", audit })]
   * })
   *
   *
   * O.isNone(lineFor(write, "editor"))
   * // => true
   * ```
   */
  (write: SetRoleWrite, stored: Role): O.Option<Activity>
} = dual(2, (write: SetRoleWrite, stored: Role): O.Option<Activity> =>
  stored === write.role
    ? O.none()
    : O.map(
        A.findFirst(write.lines, (line) => line.from === stored),
        (line) => line.audit
      )
)

/**
 * The member to remove with an audit line
 *
 * **Details**
 *
 * The member to remove and the audit line to write with the removal.
 *
 * @see {@link RemovePersonWrite.Encoded} for the member and audit data supplied for removal
 * @category models
 */
export class RemovePersonWrite extends S.Opaque<RemovePersonWrite, { readonly brand: unique symbol }>()(
  S.Struct({ member: MemberId, audit: Activity.pipe(S.toType) }).pipe(
    $I.annotate("RemovePersonWrite", { description: "The member to remove with an audit line" })
  )
) {}

export declare namespace RemovePersonWrite {
  /**
   * The target member and the audit information passed to the removal operation.
   *
   * @see {@link RemovePersonWrite} for the schema that checks a removal before the write
   * @category models
   */
  export interface Encoded {
    readonly member: MemberId.Encoded
    readonly audit: Activity
  }
}

// By name, then member id: the order D1's list reads in (`ORDER BY name, m.id`), so tests on the twin see the app's.
const byName = Order.combine(
  Order.mapInput(Order.String, (person: Person) => person.name),
  Order.mapInput(Order.String, (person: Person) => person.memberId)
)

/**
 * A stored membership under an account in one organization
 *
 * @see {@link AccountMembership.Encoded} for the stored row it is read from.
 *
 * @category models
 */
export class AccountMembership extends S.Opaque<AccountMembership, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "The id of the account's stored member row" })),
    role: Role.pipe(S.annotateKey({ description: "The role held on the stored member row" })),
    removed: S.Boolean.pipe(S.annotateKey({ description: "Whether the stored member row has a removal stamp" }))
  }).pipe($I.annotate("AccountMembership", { description: "A stored membership under an account in one organization" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace AccountMembership {
  /**
   * The stored membership read by the add handler.
   *
   * @see {@link AccountMembership} for the membership it decodes to.
   *
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
    readonly removed: boolean
  }
}

/**
 * What {@link PeopleStore} does: read an organization's people, and add, change or remove one with its audit line.
 *
 * @category services
 */
export interface PeopleStoreShape {
  /** Everyone in the organization, by name. */
  readonly list: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<Person>, StorageUnavailable>
  /** One member of the organization, by id; none when they are not in it. */
  readonly find: (scope: {
    readonly organization: OrganizationId
    readonly member: MemberId
  }) => Effect.Effect<O.Option<Person>, StorageUnavailable>
  /**
   * The account a current member of the organization signs in with; none when they are not in it, or when no account
   * is linked to them. What a removal sent to the access model names, so the account it held is released.
   */
  readonly accountOf: (scope: {
    readonly organization: OrganizationId
    readonly member: MemberId
  }) => Effect.Effect<O.Option<UserId>, StorageUnavailable>
  /** The linked row, even if removed, or a never-linked reservation for this account and organization. */
  readonly membershipOfAccount: (scope: {
    readonly organization: OrganizationId
    readonly userId: UserId
  }) => Effect.Effect<O.Option<AccountMembership>, StorageUnavailable>
  /**
   * Whether the access model's `MemberRows` has written this organization's people rows: on D1, a marker of it stands.
   * Once it has, the organization was founded on the model and its people are the model's to change, whatever the
   * model's own view of the founding has caught up with yet.
   */
  readonly rowsWritten: (organization: OrganizationId) => Effect.Effect<boolean, StorageUnavailable>
  /** The account that signed up with this email, matched whatever its case (the email given is lower-cased). */
  readonly accountByEmail: (email: AccountEmail) => Effect.Effect<O.Option<Account>, StorageUnavailable>
  /** Adds the account as `member` with `role`; the audit line is written only if the member is. */
  readonly add: (write: AddPersonWrite) => Effect.Effect<AddWrite, StorageUnavailable>
  /**
   * Gives a current `member` the role, only if {@link keepsAnAdmin} allows it. {@link lineFor} selects the audit
   * entry for the stored role. The store writes it only when the requested role differs.
   */
  readonly setRole: (write: SetRoleWrite) => Effect.Effect<RoleWrite, StorageUnavailable>
  /**
   * Removes `member` only if {@link keepsAnAdmin} allows it. The row stays (the audit trail and their imports point at
   * it); unlinking the account ends their access at once.
   */
  readonly remove: (write: RemovePersonWrite) => Effect.Effect<RemoveWrite, StorageUnavailable>
}

/**
 * The members of an organization.
 *
 * @see {@link PeopleStoreShape} for the reads and atomic writes available to membership handlers
 * @category services
 */
export class PeopleStore extends Context.Service<PeopleStore, PeopleStoreShape>()($I.id("PeopleStore")) {
  /** The people share state through {@link AccessMemoryRef}. {@link keepsAnAdmin} enforces the last-admin rule. */
  static readonly memory: Layer.Layer<PeopleStore, never, AccessMemoryRef> = Layer.effect(
    PeopleStore,
    Effect.gen(function* () {
      const ref = yield* AccessMemoryRef

      const personOf: {
        (row: MemoryMembership): (state: AccessMemoryState) => Person
        (state: AccessMemoryState, row: MemoryMembership): Person
      } = dual(2, (state: AccessMemoryState, row: MemoryMembership): Person => {
        const account = O.flatMap(MemoryMembership.userOf(row), (userId) =>
          A.findFirst(state.accounts, (a) => a.userId === userId)
        )
        return MemoryMembership.toPerson(row, account)
      })
      const inOrganization: {
        (organization: OrganizationId): (state: AccessMemoryState) => ReadonlyArray<MemoryMembership>
        (state: AccessMemoryState, organization: OrganizationId): ReadonlyArray<MemoryMembership>
      } = dual(2, (state: AccessMemoryState, organization: OrganizationId): ReadonlyArray<MemoryMembership> =>
        A.filter(state.memberships, (row) => MemoryMembership.isCurrentIn(row, organization))
      )
      const candidates: {
        (organization: OrganizationId): (state: AccessMemoryState) => ReadonlyArray<AdminCandidate>
        (state: AccessMemoryState, organization: OrganizationId): ReadonlyArray<AdminCandidate>
      } = dual(2, (state: AccessMemoryState, organization: OrganizationId): ReadonlyArray<AdminCandidate> =>
        A.map(
          A.filter(state.memberships, (row) => row.member.organizationId === organization),
          MemoryMembership.toAdminCandidate
        )
      )
      const found: {
        (organization: OrganizationId, member: MemberId): (state: AccessMemoryState) => O.Option<MemoryMembership>
        (state: AccessMemoryState, organization: OrganizationId, member: MemberId): O.Option<MemoryMembership>
      } = dual(
        3,
        (state: AccessMemoryState, organization: OrganizationId, member: MemberId): O.Option<MemoryMembership> =>
          A.findFirst(
            state.memberships,
            (row) => MemoryMembership.isCurrentIn(row, organization) && row.member.id === member
          )
      )

      const list: PeopleStoreShape["list"] = Effect.fn("People.list")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Person>> {
        const state = yield* Ref.get(ref)
        return A.sort(
          A.map(inOrganization(state, organization), (row) => personOf(state, row)),
          byName
        )
      })
      const find: PeopleStoreShape["find"] = Effect.fn("People.one")(function* (scope): Effect.fn.Return<
        O.Option<Person>
      > {
        const state = yield* Ref.get(ref)
        return O.map(found(state, scope.organization, scope.member), (row) => personOf(state, row))
      })
      const accountOf: PeopleStoreShape["accountOf"] = Effect.fn("People.accountOf")(
        function* (scope): Effect.fn.Return<O.Option<UserId>> {
          const state = yield* Ref.get(ref)
          return O.flatMap(found(state, scope.organization, scope.member), MemoryMembership.userOf)
        }
      )
      const membershipOfAccount: PeopleStoreShape["membershipOfAccount"] = Effect.fn("People.membershipOfAccount")(
        function* (scope): Effect.fn.Return<O.Option<AccountMembership>> {
          const state = yield* Ref.get(ref)
          const row = A.findFirst(
            state.memberships,
            (row) => row.member.organizationId === scope.organization && MemoryMembership.isLinkedTo(row, scope.userId)
          )
          // A retired row in the twin has already dropped its account link.
          return O.map(row, (row) =>
            AccountMembership.make({ memberId: row.member.id, role: row.member.role, removed: false })
          )
        }
      )
      const rowsWritten: PeopleStoreShape["rowsWritten"] = Effect.fn("People.rowsWritten")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<boolean> {
        const state = yield* Ref.get(ref)
        return A.contains(state.memberRowsWritten, organization)
      })
      const accountByEmail: PeopleStoreShape["accountByEmail"] = Effect.fn("People.accountByEmail")(function* (
        email: AccountEmail
      ): Effect.fn.Return<O.Option<Account>> {
        const state = yield* Ref.get(ref)
        return O.map(
          A.findFirst(state.accounts, (account) => Eq.equals(account.emailKey, email)),
          MemoryAccount.toAccount
        )
      })
      const add: PeopleStoreShape["add"] = Effect.fn("People.add")(function* (write): Effect.fn.Return<AddWrite> {
        const organization = write.audit.organizationId
        return yield* Ref.modify(ref, (state): readonly [AddWrite, AccessMemoryState] => {
          const existing = A.findFirst(
            state.memberships,
            (row) =>
              MemoryMembership.isCurrentIn(row, organization) && MemoryMembership.isLinkedTo(row, write.account.userId)
          )
          if (O.isSome(existing)) {
            return [AddWrite.cases.AlreadyMember.make({ existing: O.some(personOf(state, existing.value)) }), state]
          }
          const organizationName = O.match(
            A.findFirst(state.memberships, (row) => row.member.organizationId === organization),
            { onNone: () => write.audit.actorName, onSome: (row) => row.member.organizationName }
          )
          const row = MemoryMembership.make({
            member: Member.make({
              id: write.member,
              name: write.account.name,
              role: write.role,
              organizationId: organization,
              organizationName
            }),
            link: MembershipLink.cases.Linked.make({ userId: write.account.userId }),
            joinedAt: O.some(write.audit.createdAt)
          })
          const next = AccessMemoryState.make(
            Struct.assign(state, {
              memberships: A.append(state.memberships, row),
              lines: A.append(state.lines, write.audit)
            })
          )
          return [AddWrite.cases.Added.make({ person: personOf(next, row) }), next]
        })
      })
      const setRole: PeopleStoreShape["setRole"] = Effect.fn("People.setRole")(
        function* (write): Effect.fn.Return<RoleWrite> {
          const organization = SetRoleWrite.organizationOf(write)
          return yield* Ref.modify(ref, (state): readonly [RoleWrite, AccessMemoryState] => {
            const row = found(state, organization, write.member)
            if (O.isNone(row)) return [RoleWrite.cases.Missing.make({}), state]
            const allowed = keepsAnAdmin({
              members: candidates(state, organization),
              member: write.member,
              next: O.some(write.role)
            })
            if (!allowed) return [RoleWrite.cases.LastAdmin.make({}), state]
            const changed = MemoryMembership.withRole(row.value, write.role)
            const next = AccessMemoryState.make(
              Struct.assign(state, {
                memberships: A.map(state.memberships, (each) => (each === row.value ? changed : each)),
                // Decided from the role stored now, not the one the handler read: asked for the role they have,
                // nothing changed, so nothing is recorded.
                lines: O.match(lineFor(write, row.value.member.role), {
                  onNone: () => state.lines,
                  onSome: (line) => A.append(state.lines, line)
                })
              })
            )
            return [RoleWrite.cases.Changed.make({ person: personOf(next, changed) }), next]
          })
        }
      )
      const remove: PeopleStoreShape["remove"] = Effect.fn("People.remove")(
        function* (write): Effect.fn.Return<RemoveWrite> {
          const organization = write.audit.organizationId
          return yield* Ref.modify(ref, (state): readonly [RemoveWrite, AccessMemoryState] => {
            const row = found(state, organization, write.member)
            if (O.isNone(row)) return [RemoveWrite.cases.Missing.make({}), state]
            const allowed = keepsAnAdmin({
              members: candidates(state, organization),
              member: write.member,
              next: O.none()
            })
            if (!allowed) return [RemoveWrite.cases.LastAdmin.make({}), state]
            const gone = MemoryMembership.retire(row.value)
            return [
              RemoveWrite.cases.Removed.make({}),
              AccessMemoryState.make(
                Struct.assign(state, {
                  memberships: A.map(state.memberships, (each) => (each === row.value ? gone : each)),
                  lines: A.append(state.lines, write.audit)
                })
              )
            ]
          })
        }
      )
      return PeopleStore.of({
        list,
        find,
        accountOf,
        membershipOfAccount,
        rowsWritten,
        accountByEmail,
        add,
        setRole,
        remove
      })
    })
  )
}
