/**
 * The site's people handlers over the real access model, in memory: every organization of a seed is founded, its
 * members with an account joined, and a people act goes to {@link Access} as it does from the site. the model's projection
 * then writes the rows and the lines into the state the site's own twins read, so a test reads the list, a sign-in
 * and the audit trail back as the person would after the act, not only the reply.
 *
 * **Gotchas**
 *
 * A seeded member with no account is listed and not held by the model, which knows a member by their account.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { ClientOf } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type * as Query from "@alchemy.run/domain/Query"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"

import * as English from "@beep/locale/English"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { Access, AccessHandlers } from "@inventory/access-domain/Access.model"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { MailerOff } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import type { AccessSeedInput } from "@inventory/access-domain/AccessState.memory"
import {
  AccessMemoryRef,
  AccessMemoryState,
  MembershipLink,
  MemoryMembership
} from "@inventory/access-domain/AccessState.memory"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import * as ModelActor from "@inventory/access-domain/Actor/Actor.context"
import { AdminSession } from "@inventory/access-domain/Actor/AdminSession.middleware"
import { CurrentOperator } from "@inventory/access-domain/Actor/Operator.context"
import { Session } from "@inventory/access-domain/Actor/Session.middleware"
import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
import type { MemberCommandsShape } from "@inventory/access-domain/People/MemberCommands.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import type { MemberRowStoreShape } from "@inventory/access-domain/People/MemberRowStore.port"
import { MemberRowStore, adoptable } from "@inventory/access-domain/People/MemberRowStore.port"
import type { PeopleListShape } from "@inventory/access-domain/People/PeopleList.port"
import { PeopleList } from "@inventory/access-domain/People/PeopleList.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import type * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { MemberRowWrite, lineIdOf } from "@inventory/access-domain/People/values/MemberRowWrite.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact, activityActionCode, sayActivity } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor } from "@inventory/kernel/Actor"
import type { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { NoticeRecipientsEmpty } from "@inventory/kernel/NoticeRecipients"
import type { Role } from "@inventory/kernel/Role"

import { operator } from "./people.ts"
import { siteStores } from "./support.ts"

/** A write of the model, and the site's state it is made on. */
interface WriteOn {
  readonly state: AccessMemoryState
  readonly write: MemberRowWrite
}

/** A membership row of a write's organization, whatever its standing. */
const rowOf = ({ state, write, member }: WriteOn & { readonly member: MemberId }): O.Option<MemoryMembership> =>
  A.findFirst(
    state.memberships,
    (row) => row.member.organizationId === write.organizationId && row.member.id === member
  )

/** {@link rowOf}, where a write that names no stored row is a defect. */
const storedRow = (at: WriteOn & { readonly member: MemberId }): Effect.Effect<MemoryMembership> =>
  rowOf(at).pipe(Effect.fromOption, Effect.orDie)

const accountOf = ({ state, userId }: { readonly state: AccessMemoryState; readonly userId: UserId }) =>
  A.findFirst(state.accounts, (account) => account.userId === userId)

/** The name a member is listed under: their account's while linked, else the one their row keeps. */
const listedName = ({ state, row }: { readonly state: AccessMemoryState; readonly row: MemoryMembership }): string =>
  MemoryMembership.toPerson(
    row,
    O.flatMap(MemoryMembership.userOf(row), (userId) => accountOf({ state, userId }))
  ).name

/** The state with a row in the place of the one stored under its id. */
const withRow = ({
  state,
  row
}: {
  readonly state: AccessMemoryState
  readonly row: MemoryMembership
}): AccessMemoryState =>
  AccessMemoryState.make(
    Struct.assign(state, {
      memberships: A.map(state.memberships, (each) => (each.member.id === row.member.id ? row : each))
    })
  )

/** The state with the people line a write names, in the words the audit trail stores. */
const withLine = Effect.fnUntraced(function* ({
  state,
  write,
  by,
  fact
}: WriteOn & { readonly by: MemberId; readonly fact: ActivityFact }): Effect.fn.Return<AccessMemoryState> {
  const id = yield* lineIdOf(write).pipe(Effect.fromOption, Effect.orDie)
  const admin = yield* storedRow({ state, write, member: by })
  const { action: actionLabel, detail } = sayActivity(English.words)(fact)
  const line = Activity.make({
    id,
    organizationId: write.organizationId,
    actorId: by,
    actorName: listedName({ state, row: admin }),
    action: activityActionCode(fact),
    actionLabel,
    detail,
    agent: O.none(),
    createdAt: write.at
  })
  return AccessMemoryState.make(Struct.assign(state, { lines: A.append(state.lines, line) }))
})

/** The state with a stored row the model now holds, linked to the account at the role it recorded. */
const adopted = Effect.fnUntraced(function* ({
  state,
  row,
  account,
  role
}: {
  readonly state: AccessMemoryState
  readonly row: MemoryMembership
  readonly account: UserId
  readonly role: Role
}): Effect.fn.Return<AccessMemoryState> {
  yield* adoptable({
    linked: MemoryMembership.userOf(row),
    removed: MembershipLink.guards.Removed(row.link),
    account
  })
  const link = MembershipLink.cases.Linked.make({ userId: account })
  const linked = MemoryMembership.make(Struct.assign(row, { link }))
  return withRow({ state, row: MemoryMembership.withRole(linked, role) })
})

type Joining = WriteOn & { readonly write: Extract<MemberRowWrite, { readonly _tag: "Joined" }> }

/** The state with a new row for a member who joined, and the line of the add. */
const listed = Effect.fnUntraced(function* ({ state, write }: Joining): Effect.fn.Return<AccessMemoryState> {
  const { account, by, memberId, organizationId, role } = write
  const { name } = yield* accountOf({ state, userId: account }).pipe(Effect.fromOption, Effect.orDie)
  const { member: admin } = yield* storedRow({ state, write, member: by })
  const row = MemoryMembership.make({
    member: Member.make({ id: memberId, name, role, organizationId, organizationName: admin.organizationName }),
    link: MembershipLink.cases.Linked.make({ userId: account }),
    joinedAt: O.some(write.at)
  })
  const after = AccessMemoryState.make(Struct.assign(state, { memberships: A.append(state.memberships, row) }))
  return yield* withLine({ state: after, write, by, fact: ActivityFact.cases.PersonAdded.make({ name, role }) })
})

/** The state with a member who joined: their stored row adopted with no line, or a new row with one. */
const joined = ({ state, write }: Joining): Effect.Effect<AccessMemoryState> =>
  O.match(rowOf({ state, write, member: write.memberId }), {
    onNone: () => listed({ state, write }),
    onSome: (row) => adopted({ state, row, account: write.account, role: write.role })
  })

/** The state after one write of the model, as D1's store leaves the tables the site reads. */
const written = ({ state, write }: WriteOn): Effect.Effect<AccessMemoryState> =>
  MemberRowWrite.match(write, {
    Founded: Effect.fnUntraced(function* ({ founder, account }): Effect.fn.Return<AccessMemoryState> {
      const row = yield* storedRow({ state, write, member: founder })
      return yield* adopted({ state, row, account, role: "admin" })
    }),
    Joined: (join) => joined({ state, write: join }),
    RoleChanged: Effect.fnUntraced(function* ({ memberId, from, to, by }): Effect.fn.Return<AccessMemoryState> {
      const row = yield* storedRow({ state, write, member: memberId })
      const fact = ActivityFact.cases.RoleChanged.make({ name: listedName({ state, row }), from, to })
      const lined = yield* withLine({ state, write, by, fact })
      return withRow({ state: lined, row: MemoryMembership.withRole(row, to) })
    }),
    Removed: Effect.fnUntraced(function* ({ memberId, role, by }): Effect.fn.Return<AccessMemoryState> {
      const row = yield* storedRow({ state, write, member: memberId })
      const fact = ActivityFact.cases.PersonRemoved.make({ name: listedName({ state, row }), role })
      const lined = yield* withLine({ state, write, by, fact })
      return withRow({ state: lined, row: MemoryMembership.retire(row) })
    })
  })

/** The model's row store, writing the state the site's twins read. */
const RowsOfTheSite = Layer.effect(
  MemberRowStore,
  Effect.gen(function* () {
    const ref = yield* AccessMemoryRef
    const write: MemberRowStoreShape["write"] = Effect.fnUntraced(function* (row): Effect.fn.Return<void> {
      const state = yield* Ref.get(ref)
      const after = yield* written({ state, write: row })
      yield* Ref.set(ref, after)
    })
    return MemberRowStore.of({ write })
  })
)

/** The model's list, read from the site's rows. */
const ListOfTheSite = Layer.effect(
  PeopleList,
  Effect.gen(function* () {
    const people = yield* PeopleStore
    const list: PeopleListShape["list"] = people.list
    return PeopleList.of({ list })
  })
)

/** The access model on a memory host run by hand, over the site's rows, stamping each act from the test's clock. */
const modelOverTheSite = Effect.gen(function* () {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const ports = Layer.mergeAll(
    RowsOfTheSite,
    ListOfTheSite.pipe(Layer.provide(PeopleStore.memory)),
    AuditTrailStore.memory,
    NoticeRecipientsEmpty,
    MailerOff
  )
  const model = yield* Layer.build(
    Access.layer(AccessHandlers).pipe(Layer.provide(ports), Layer.provideMerge(memory.layer))
  )
  return { model, drain: memory.control.drain }
})

const asOperator = AdminSession.of((effect) => Effect.provideService(effect, CurrentOperator, operator))

/** The model's session of a member, as the site sends their cookie along. */
const sessionOf = ({ id, organizationId, role }: Pick<Member, "id" | "organizationId" | "role">) => {
  const actor = ModelActor.Actor.make({ organizationId, memberId: id, role, agent: O.none(), operator: "None" })
  return Session.of((effect) => Effect.provideService(effect, ModelActor.CurrentActor, actor))
}

/** The session of the member whose request this is. The service's shape names no requester, so it is read as given. */
const asRequester = Effect.serviceOption(CurrentActor).pipe(
  Effect.flatMap(Effect.fromOption),
  Effect.map(sessionOf),
  Effect.orDie
)

type Hosted = Effect.Success<typeof modelOverTheSite>["model"]

const serverAs = ({ model, session }: { readonly model: Hosted; readonly session: Session["Service"] }) =>
  AccessServerApi.clientInProcess.pipe(Effect.provideService(Session, session), Effect.provideContext(model))

/** A seeded member who can sign in, and the account they do it with. */
interface LinkedMember {
  readonly member: Member
  readonly userId: UserId
}

/** Found an organization by its first admin with an account, who then adds everyone else who has one. */
const found = Effect.fnUntraced(function* ({
  model,
  founder,
  others
}: {
  readonly model: Hosted
  readonly founder: LinkedMember
  readonly others: ReadonlyArray<LinkedMember>
}): Effect.fn.Return<void, never, Scope.Scope> {
  const { id, organizationId, organizationName } = founder.member
  const admin = yield* AccessAdminApi.clientInProcess.pipe(
    Effect.provideService(AdminSession, asOperator),
    Effect.provideContext(model)
  )
  const founding = FoundOrganization.Command.make({
    organizationId,
    name: organizationName,
    memberId: id,
    userId: founder.userId
  })
  yield* Effect.orDie(admin.FoundOrganization(founding))
  const server = yield* serverAs({ model, session: sessionOf(founder.member) })
  yield* Effect.forEach(
    others,
    ({ member, userId }) =>
      server
        .AddMember(AddMember.Command.make({ organizationId, memberId: member.id, by: id, userId, role: member.role }))
        .pipe(Effect.orDie),
    { concurrency: 1, discard: true }
  )
})

/** Found every organization of the state that has an admin with an account. */
const foundAll = Effect.fnUntraced(function* (
  model: Hosted
): Effect.fn.Return<void, never, AccessMemoryRef | Scope.Scope> {
  const { memberships } = yield* Effect.flatMap(AccessMemoryRef, Ref.get)
  const linked = A.getSomes(
    A.map(memberships, (row) => O.map(MemoryMembership.userOf(row), (userId) => ({ member: row.member, userId })))
  )
  const founders = A.dedupeWith(
    A.filter(linked, ({ member }) => member.role === "admin"),
    (one: LinkedMember, other: LinkedMember) => one.member.organizationId === other.member.organizationId
  )
  yield* Effect.forEach(
    founders,
    (founder) =>
      found({
        model,
        founder,
        others: A.filter(
          linked,
          ({ member }) => member.organizationId === founder.member.organizationId && member.id !== founder.member.id
        )
      }),
    { concurrency: 1, discard: true }
  )
})

const isAddRefusal = S.is(S.Union([...AddMember.Command.rejects]))
const isActRefusal = S.is(S.Union([...ChangeRole.Command.rejects]))
const isTimeout = S.is(ConsistencyTimeout)

/** The people acts as the model takes them from the requester, each delivered to the site's rows before it answers. */
const commandsAfter = (setUp: (model: Hosted) => Effect.Effect<void, never, AccessMemoryRef | Scope.Scope>) =>
  Layer.effect(
    MemberCommands,
    Effect.gen(function* () {
      const { model, drain } = yield* modelOverTheSite
      yield* setUp(model)
      yield* drain
      const serverApi = Effect.flatMap(asRequester, (session) => serverAs({ model, session }))
      const memberApi = Effect.flatMap(asRequester, (session) =>
        AccessMemberApi.clientInProcess.pipe(Effect.provideService(Session, session), Effect.provideContext(model))
      )
      const sent = Effect.fnUntraced(function* (
        act: (
          member: ClientOf<typeof AccessMemberApi>
        ) => ReturnType<ClientOf<typeof AccessMemberApi>["ChangeRole" | "RemoveMember"]>
      ): Effect.fn.Return<Query.AtLeastInput, ChangeRole.Refusal, Scope.Scope> {
        const member = yield* memberApi
        const receipt = yield* act(member).pipe(Effect.catchIf(isActRefusal, Effect.fail, Effect.die))
        yield* drain
        return receipt.commits
      })
      const founded: MemberCommandsShape["founded"] = Effect.fnUntraced(function* (
        organization: OrganizationId
      ): Effect.fn.Return<boolean, never, Scope.Scope> {
        const server = yield* serverApi
        const record = yield* Effect.orDie(server.OrganizationRecord.get(organization))
        return O.exists(O.fromNullOr(record), OrganizationState.guards.Founded)
      }, Effect.scoped)
      const add: MemberCommandsShape["add"] = Effect.fnUntraced(function* ({
        command
      }): Effect.fn.Return<Query.AtLeastInput, AddMember.Refusal, Scope.Scope> {
        const server = yield* serverApi
        const receipt = yield* server.AddMember(command).pipe(Effect.catchIf(isAddRefusal, Effect.fail, Effect.die))
        yield* drain
        return receipt.commits
      }, Effect.scoped)
      const changeRole: MemberCommandsShape["changeRole"] = Effect.fnUntraced(function* ({
        command
      }): Effect.fn.Return<Query.AtLeastInput, ChangeRole.Refusal, Scope.Scope> {
        return yield* sent((member) => member.ChangeRole(command))
      }, Effect.scoped)
      const remove: MemberCommandsShape["remove"] = Effect.fnUntraced(function* ({
        command
      }): Effect.fn.Return<Query.AtLeastInput, RemoveMember.Refusal, Scope.Scope> {
        return yield* sent((member) => member.RemoveMember(command))
      }, Effect.scoped)
      const people: MemberCommandsShape["people"] = Effect.fnUntraced(function* (
        atLeast
      ): Effect.fn.Return<ReadonlyArray<Person>, ConsistencyTimeout, Scope.Scope> {
        const member = yield* memberApi
        return yield* member.People({}, { atLeast }).pipe(Effect.catchIf(isTimeout, Effect.fail, Effect.die))
      }, Effect.scoped)
      return MemberCommands.of({ founded, add, changeRole, remove, people })
    })
  )

const siteAfter = ({
  seed,
  setUp
}: {
  readonly seed: AccessSeedInput.Encoded
  readonly setUp: Parameters<typeof commandsAfter>[0]
}) =>
  Layer.mergeAll(commandsAfter(setUp), siteStores, SecureRandom.layerWebCrypto).pipe(
    Layer.provideMerge(AccessMemoryRef.seeded(seed))
  )

/**
 * The site's twins on a seed whose organizations the access model holds. {@link MemberCommands} is given, so a people
 * handler sends its acts to the model, and the twins read back what the model wrote.
 */
export const foundedSite = (seed: AccessSeedInput.Encoded) => siteAfter({ seed, setUp: foundAll })

/**
 * The site's twins on a seed whose organizations no operator has set up. The members are stored, and the access model
 * answers for organizations it does not hold.
 */
export const unfoundedSite = (seed: AccessSeedInput.Encoded) => siteAfter({ seed, setUp: () => Effect.void })
