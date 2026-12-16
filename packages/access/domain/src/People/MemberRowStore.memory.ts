/**
 * {@link MemberRowStore} in memory: the twin a story, Verify and a test run `MemberRows` on. One state holds what
 * D1's `organization`, `member` and `activity` tables would, and a write is one step from a state to the next, as
 * one event's batch on D1 is one atomic batch. The one thing not to break: a write whose mark is among the marks
 * writes nothing, as the D1 batch's statements are conditional on its marker row, and every write that is made
 * leaves its mark.
 *
 * **Details**
 *
 * It keeps its own rows, not the people of `AccessState.memory.ts`, which go with `PeopleStore` when the People page
 * moves to the model. An account is named by its id: the twin reads no account store, and the stories and Verify's
 * search name no account. D1's adapter names an account by its name in Better Auth, and a test of the names belongs
 * on D1.
 *
 * **Gotchas**
 *
 * Two things D1 refuses that this twin does not, so a test of them belongs on D1: a member id held in another
 * organization (D1's `member.id` is a key on its own, the model's member is keyed under its organization), and an
 * account another row of the organization already holds (the unique index on the organization and the account).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId, MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"
import type { MemberRowStoreShape } from "./MemberRowStore.port.ts"
import { MemberRowStore, adoptable } from "./MemberRowStore.port.ts"
import { MemberRowWrite, lineIdOf } from "./values/MemberRowWrite.value.ts"
import { MemberRowsMark } from "./values/MemberRowsMark.value.ts"

/**
 * Where a member's row is: their organization and their member id
 *
 * @see {@link MemberAt.Encoded} for the organization and member id it is written with.
 *
 * @category models
 */
export class MemberAt extends S.Opaque<MemberAt, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the row is in" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "The member's id there" }))
  }).pipe($I.annotate("MemberAt", { description: "Where a member's row is: their organization and their member id" }))
) {}
export declare namespace MemberAt {
  /**
   * The `MemberAt` shape as it is encoded.
   *
   * @see {@link MemberAt} for the schema that reads this input.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly memberId: string
  }
}

/**
 * An organization's stored row, as MemberRows writes it
 *
 * **Details**
 *
 * The `organization` table holds what `MemberRows` writes of it.
 *
 * @see {@link StoredOrganization.Encoded} for the organization's row as it is written.
 *
 * @category models
 */
export class StoredOrganization extends S.Opaque<StoredOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The name it was founded with, or the name already stored" })),
    createdAt: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the founding was committed" }))
  }).pipe($I.annotate("StoredOrganization", { description: "An organization's stored row, as MemberRows writes it" }))
) {}
export declare namespace StoredOrganization {
  /**
   * The `StoredOrganization` shape as it is encoded.
   *
   * @see {@link StoredOrganization} for the schema that reads this input.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly createdAt: DateTime.Utc
  }
}

/**
 * A member's stored row, as MemberRows writes it
 *
 * **Details**
 *
 * The `member` table holds what `MemberRows` writes of it.
 *
 * @see {@link StoredMember.Encoded} for the member's row as it is written.
 *
 * @category models
 */
export class StoredMember extends S.Opaque<StoredMember, { readonly brand: unique symbol }>()(
  S.Struct({
    account: S.Option(UserId).pipe(S.annotateKey({ description: "The account linked, none once removed" })),
    name: S.String.pipe(S.annotateKey({ description: "The account's name when they joined, never refreshed" })),
    role: Role.pipe(S.annotateKey({ description: "Their role now" })),
    createdAt: S.DateTimeUtc.pipe(S.annotateKey({ description: "When their join was committed" })),
    removedAt: S.Option(S.DateTimeUtc).pipe(S.annotateKey({ description: "When their removal was committed" }))
  }).pipe($I.annotate("StoredMember", { description: "A member's stored row, as MemberRows writes it" }))
) {}
export declare namespace StoredMember {
  /**
   * The `StoredMember` shape as it is encoded.
   *
   * @see {@link StoredMember} for the schema that reads this input.
   *
   * @category models
   */
  export interface Encoded {
    readonly account: O.Option<string>
    readonly name: string
    readonly role: Role.Encoded
    readonly createdAt: DateTime.Utc
    readonly removedAt: O.Option<DateTime.Utc>
  }
}

/**
 * A people line, as MemberRows writes it
 *
 * **Details**
 *
 * The `activity` table holds what `MemberRows` writes of it.
 *
 * @see {@link PeopleLine.Encoded} for the line as it is written.
 *
 * @category models
 */
export class PeopleLine extends S.Opaque<PeopleLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ActivityId.pipe(S.annotateKey({ description: "The line's id, made from its event's place" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the line is of" })),
    actorId: MemberId.pipe(S.annotateKey({ description: "The admin who acted" })),
    actorName: S.String.pipe(S.annotateKey({ description: "The admin's name when the line was written" })),
    fact: ActivityFact,
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the event was committed" }))
  }).pipe($I.annotate("PeopleLine", { description: "A people line, as MemberRows writes it" }))
) {}
export declare namespace PeopleLine {
  /**
   * The `PeopleLine` shape as it is encoded.
   *
   * @see {@link PeopleLine} for the schema that reads this input.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly organizationId: string
    readonly actorId: string
    readonly actorName: string
    readonly fact: ActivityFact.Encoded
    readonly at: DateTime.Utc
  }
}

/**
 * The member projection's in-memory rows, lines and marks
 *
 * **Details**
 *
 * The twin holds the organizations' rows, the members' rows, the people lines in the order written, and the marks of
 * the events written.
 *
 * @see {@link MemberRowsState.Encoded} for the rows, lines and marks the twin is given.
 *
 * @category models
 */
export class MemberRowsState extends S.Opaque<MemberRowsState, { readonly brand: unique symbol }>()(
  S.Struct({
    organizations: S.HashMap(OrganizationId, StoredOrganization).pipe(
      S.withConstructorDefault(Effect.sync(HashMap.empty))
    ),
    members: S.HashMap(MemberAt, StoredMember).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    lines: S.Array(PeopleLine).pipe(S.withConstructorDefault(Effect.sync(A.empty<PeopleLine>))),
    marks: S.HashSet(MemberRowsMark).pipe(S.withConstructorDefault(Effect.sync(HashSet.empty)))
  }).pipe($I.annotate("MemberRowsState", { description: "The member projection's in-memory rows, lines and marks" }))
) {}
export declare namespace MemberRowsState {
  /**
   * The `MemberRowsState` shape as it is encoded.
   *
   * @see {@link MemberRowsState} for the schema that reads this input.
   *
   * @category models
   */
  export interface Encoded {
    readonly organizations: HashMap.HashMap<string, StoredOrganization.Encoded>
    readonly members: HashMap.HashMap<MemberAt.Encoded, StoredMember.Encoded>
    readonly lines: ReadonlyArray<PeopleLine.Encoded>
    readonly marks: HashSet.HashSet<MemberRowsMark.Encoded>
  }
}

/** A member's name now, as D1 reads it: their account's name while linked (here its id), else the name copied at join. */
const shownName = (row: StoredMember): string => O.match(row.account, { onNone: () => row.name, onSome: String })

/** The row of a member in an organization, or a defect named for the write: D1's adapter dies on it too. */
const rowOf = Effect.fnUntraced(function* ({
  state,
  at,
  why
}: {
  readonly state: MemberRowsState
  readonly at: MemberAt
  readonly why: string
}): Effect.fn.Return<StoredMember> {
  const row = HashMap.get(state.members, at)
  if (O.isNone(row)) return yield* Effect.die(Invariant.make({ message: `MemberRowStore.write: ${why}` }))
  return row.value
})

/** The line an event writes: its id made from the event's place, which a write handed again makes the same. */
const lineOf = Effect.fnUntraced(function* ({
  write,
  actorId,
  actorName,
  fact
}: {
  readonly write: MemberRowWrite
  readonly actorId: MemberId
  readonly actorName: string
  readonly fact: ActivityFact
}): Effect.fn.Return<PeopleLine> {
  const id = lineIdOf(write)
  if (O.isNone(id)) {
    return yield* Effect.die(Invariant.make({ message: "MemberRowStore.write: no digest to make a line's id" }))
  }
  return PeopleLine.make({
    id: id.value,
    organizationId: write.organizationId,
    actorId,
    actorName,
    fact,
    at: write.at
  })
})

/**
 * A member row made, or one already there adopted: linked to the account, at the role, not removed.
 * The {@link adoptable} check allows an existing row only if it links no account or the same one and was never removed.
 * A different account or a removed row is a defect here and in D1's adapter. A removed member's id is never used again.
 */
const joinedRow = Effect.fnUntraced(function* ({
  state,
  at,
  account,
  role,
  when
}: {
  readonly state: MemberRowsState
  readonly at: MemberAt
  readonly account: UserId
  readonly role: Role
  readonly when: DateTime.Utc
}): Effect.fn.Return<{ readonly members: MemberRowsState["members"]; readonly adopted: boolean }> {
  const stored = HashMap.get(state.members, at)
  if (O.isNone(stored)) {
    return {
      members: HashMap.set(
        state.members,
        at,
        StoredMember.make({
          account: O.some(account),
          name: account,
          role,
          createdAt: when,
          removedAt: O.none()
        })
      ),
      adopted: false
    }
  }
  yield* adoptable({ linked: stored.value.account, removed: O.isSome(stored.value.removedAt), account })
  return {
    members: HashMap.set(
      state.members,
      at,
      StoredMember.make(Struct.assign(stored.value, { account: O.some(account), role, removedAt: O.none() }))
    ),
    adopted: true
  }
})

/** One write made on the state, as its statements are on D1. */
const applied = Effect.fnUntraced(function* ({
  state,
  write
}: {
  readonly state: MemberRowsState
  readonly write: MemberRowWrite
}): Effect.fn.Return<MemberRowsState> {
  const where = (memberId: MemberId) => MemberAt.make({ organizationId: write.organizationId, memberId })
  const nameOf = Effect.fnUntraced(function* (by: MemberId): Effect.fn.Return<string> {
    const row = yield* rowOf({ state, at: where(by), why: "the admin who acted has no row" })
    return shownName(row)
  })
  if (MemberRowWrite.guards.Founded(write)) {
    const founder = yield* joinedRow({
      state,
      at: where(write.founder),
      account: write.account,
      role: "admin",
      when: write.at
    })
    return MemberRowsState.make(
      Struct.assign(state, {
        organizations: HashMap.has(state.organizations, write.organizationId)
          ? state.organizations
          : HashMap.set(
              state.organizations,
              write.organizationId,
              StoredOrganization.make({ name: write.name, createdAt: write.at })
            ),
        members: founder.members
      })
    )
  }
  // Every other write names the admin who acted, whose row must be there, as D1 reads it before its batch.
  const actorName = yield* nameOf(write.by)
  if (MemberRowWrite.guards.Joined(write)) {
    const joined = yield* joinedRow({
      state,
      at: where(write.memberId),
      account: write.account,
      role: write.role,
      when: write.at
    })
    if (joined.adopted) return MemberRowsState.make(Struct.assign(state, { members: joined.members }))
    const line = yield* lineOf({
      write,
      actorId: write.by,
      actorName,
      fact: ActivityFact.cases.PersonAdded.make({ name: write.account, role: write.role })
    })
    return MemberRowsState.make(Struct.assign(state, { members: joined.members, lines: A.append(state.lines, line) }))
  }
  if (MemberRowWrite.guards.RoleChanged(write)) {
    const row = yield* rowOf({ state, at: where(write.memberId), why: "a change of role for a member with no row" })
    const line = yield* lineOf({
      write,
      actorId: write.by,
      actorName,
      fact: ActivityFact.cases.RoleChanged.make({ name: shownName(row), from: write.from, to: write.to })
    })
    return MemberRowsState.make(
      Struct.assign(state, {
        members: HashMap.set(
          state.members,
          where(write.memberId),
          StoredMember.make(Struct.assign(row, { role: write.to }))
        ),
        lines: A.append(state.lines, line)
      })
    )
  }
  const row = yield* rowOf({ state, at: where(write.memberId), why: "a removal of a member with no row" })
  const line = yield* lineOf({
    write,
    actorId: write.by,
    actorName,
    fact: ActivityFact.cases.PersonRemoved.make({ name: row.name, role: write.role })
  })
  // A row already unlinked keeps the date of its first removal.
  const removedAt = O.orElse(row.removedAt, () => O.some(write.at))
  return MemberRowsState.make(
    Struct.assign(state, {
      members: HashMap.set(
        state.members,
        where(write.memberId),
        StoredMember.make(Struct.assign(row, { account: O.none(), removedAt }))
      ),
      lines: A.append(state.lines, line)
    })
  )
})

/**
 * The state after a write, made once: a write whose mark is already kept leaves the state as it is.
 *
 * **Example** (A join handed twice writes one row and one line)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as Effect from "effect/Effect"
 * import * as HashMap from "effect/HashMap"
 * import { WritePlace } from "@inventory/kernel/EventPlace"
 * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
 * import { MemberRowsState, writeOnce } from "@inventory/access-domain/People/MemberRowStore.memory"
 * import { MemberRowWrite } from "@inventory/access-domain/People/values/MemberRowWrite.value"
 *
 * const organizationId = OrganizationId.make("org_1")
 * const founded = MemberRowWrite.cases.Founded.make({
 *   place: WritePlace.make({ stream: "Organization/org_1", seq: 1 }),
 *   at: DateTime.makeUnsafe(0),
 *   organizationId,
 *   name: "Prairie Supply",
 *   founder: MemberId.make("mem_1"),
 *   account: UserId.make("usr_1")
 * })
 * const joined = MemberRowWrite.cases.Joined.make({
 *   place: WritePlace.make({ stream: "Organization/org_1", seq: 2 }),
 *   at: DateTime.makeUnsafe(0),
 *   organizationId,
 *   memberId: MemberId.make("mem_2"),
 *   account: UserId.make("usr_2"),
 *   role: "editor",
 *   by: MemberId.make("mem_1")
 * })
 *
 * const program = Effect.gen(function* () {
 *   const first = yield* writeOnce({ state: MemberRowsState.make({}), write: founded })
 *   const second = yield* writeOnce({ state: first, write: joined })
 *   return yield* writeOnce({ state: second, write: joined })
 * })
 * const after = Effect.runSync(program)
 *
 * HashMap.size(after.members) // => 2
 * after.lines.length // => 1
 * ```
 *
 * @see {@link MemberRowsMark} for the event position used to recognize a repeated write
 * @category combinators
 */
export const writeOnce = Effect.fnUntraced(function* ({
  state,
  write
}: {
  readonly state: MemberRowsState
  readonly write: MemberRowWrite
}): Effect.fn.Return<MemberRowsState> {
  // The mark a write leaves: its organization and its event's place, as the D1 marker row is keyed.
  const mark = MemberRowsMark.make({ organizationId: write.organizationId, place: write.place })
  if (HashSet.has(state.marks, mark)) return state
  const after = yield* applied({ state, write })
  return MemberRowsState.make(Struct.assign(after, { marks: HashSet.add(after.marks, mark) }))
})

/**
 * What `MemberRowsMemory` holds.
 *
 * @see {@link MemberRowsMemory} for the service that exposes this state
 * @category services
 */
export interface MemberRowsMemoryShape {
  /** The rows, lines and marks, as the last write left them. */
  readonly ref: Ref.Ref<MemberRowsState>
}

/**
 * The twin's state, which a test reads.
 *
 * @see {@link MemberRowsState} for the rows, lines and marks a test reads
 * @category services
 */
export class MemberRowsMemory extends Context.Service<MemberRowsMemory, MemberRowsMemoryShape>()(
  $I.id("MemberRowsMemory")
) {
  /** No rows, no lines, no marks. */
  static readonly layer: Layer.Layer<MemberRowsMemory> = Layer.effect(
    MemberRowsMemory,
    Effect.gen(function* () {
      const ref: MemberRowsMemoryShape["ref"] = yield* Ref.make(MemberRowsState.make({}))
      return MemberRowsMemory.of({ ref })
    })
  )
}

/**
 * The {@link MemberRowStore} implementation applies each write once to the state held by {@link MemberRowsMemory}.
 *
 * @see {@link writeOnce} for how replayed events leave the rows unchanged
 * @category layers
 */
export const MemberRowStoreMemory: Layer.Layer<MemberRowStore, never, MemberRowsMemory> = Layer.effect(
  MemberRowStore,
  Effect.gen(function* () {
    const { ref } = yield* MemberRowsMemory
    const write: MemberRowStoreShape["write"] = Effect.fnUntraced(function* (
      self: MemberRowWrite
    ): Effect.fn.Return<void> {
      const state = yield* Ref.get(ref)
      const after = yield* writeOnce({ state, write: self })
      yield* Ref.set(ref, after)
    })
    return MemberRowStore.of({ write })
  })
)

/**
 * {@link MemberRowStore} in memory with its own empty state, which a test reads through `MemberRowsMemory`.
 *
 * @see {@link MemberRowsMemory} for how a test can inspect the projected rows
 * @category layers
 */
export const memberRowsMemory: Layer.Layer<MemberRowStore | MemberRowsMemory> = MemberRowStoreMemory.pipe(
  Layer.provideMerge(MemberRowsMemory.layer)
)
