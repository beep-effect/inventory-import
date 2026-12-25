/**
 * The People page's acts for an organization the access model holds as founded use the in-memory twins
 * ({@link siteStores}) and a stub of the model's commands ({@link MemberCommands}). An add ({@link addPerson}),
 * a role change ({@link changeRoleOf}) and a removal ({@link removePerson}) go to the model and are
 * answered from its list. An organization the model does not hold
 * is written as today. Two admins adding one account settle on the first; a
 * member removed between those two sends is held and shown; an admin the record has since demoted reads the role the
 * record holds; a list that has not caught up answers the person as recorded and says the list follows
 * ({@link ListBehind}). Once the model writes an organization's people rows, the organization belongs to the
 * model even before its founding view catches up.
 * The one thing not to break: an act the model recorded is never reported as refused, only as not yet shown.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Query from "@alchemy.run/domain/Query"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { AddPerson, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccessMemoryRef, MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { removedMeanwhile } from "@inventory/access-domain/People/AddPerson.rules"
import { personNotFoundSentence } from "@inventory/access-domain/People/LastAdmin.rules"
import {
  addedBeforeTheList,
  removedBeforeTheList,
  roleChangedBeforeTheList
} from "@inventory/access-domain/People/ListBehind.rules"
import type { MemberCommandsShape } from "@inventory/access-domain/People/MemberCommands.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import { NotPermitted } from "@inventory/access-domain/People/Membership.rejection"
import { addPerson, changeRole as changeRoleOf, removePerson } from "@inventory/access-domain/People/People.handler"
import type { PeopleStoreShape } from "@inventory/access-domain/People/PeopleStore.port"
import { AccountMembership, PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import type * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import { AddedUnderAnotherId, MemberIdTaken } from "@inventory/access-domain/People/commands/AddMember.command"
import type * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { Forbidden, sayAccessReason } from "@inventory/kernel/AccessError"
import { MemberId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DisplayName } from "@inventory/kernel/Text"

import { as, dana, marcus, seed, siteStores } from "./support.ts"

const App = Layer.mergeAll(
  siteStores.pipe(Layer.provideMerge(AccessMemoryRef.seeded(seed))),
  SecureRandom.layerWebCrypto
)
const sam = DisplayName.make("Sam Okafor")

/** An act the test did not expect the model to be sent. */
const unexpected = (act: string) => Effect.die(Invariant.make({ message: `The test did not expect ${act}` }))

/**
 * A {@link MemberCommandsShape} that refuses every act as {@link unexpected}, reports the organization
 * as founded and returns an empty list.
 */
const refusing: MemberCommandsShape = {
  founded: () => Effect.succeed(true),
  add: () => unexpected("an add"),
  changeRole: () => unexpected("a change of role"),
  remove: () => unexpected("a removal"),
  people: () => Effect.succeed([])
}

/** {@link refusing}, with the acts a test answers in its place. */
const model = (answers: Partial<MemberCommandsShape>) => MemberCommands.of({ ...refusing, ...answers })

/** The commit position that {@link MemberCommandsShape.people} must wait for after an act. */
const committed: Query.AtLeastInput = [{ stream: "Member/mem_marcus", version: 3 }]

/** The person {@link MemberCommandsShape.people} should list after an add. */
const listed = (command: AddMember.Command): Person =>
  Person.make({
    memberId: command.memberId,
    userId: O.some(command.userId),
    name: sam,
    email: O.none(),
    role: command.role,
    joinedAt: O.none()
  })

const recordingAdds = (sent: Ref.Ref<ReadonlyArray<AddMember.Command>>) =>
  model({
    add: ({ command }) => Ref.update(sent, A.append(command)).pipe(Effect.as(committed)),
    people: () => Ref.get(sent).pipe(Effect.map(A.map(listed)))
  })

/** A list that has not caught up within the ten seconds {@link MemberCommandsShape.people} waits. */
const behind = ConsistencyTimeout.make({ view: "MemberRows", key: "org_prairie", stream: "Member/x", version: 1 })

/** What each act of these tests needs: the twins of the records, and the ids it mints. */
type Needs = MemberDirectory | PeopleStore | SecureRandom.SecureRandom

const addSam = Effect.flatMap(AddPerson.decodeEffect({ email: "sam@example.test", role: "viewer" }), addPerson)

const samRow = MemoryMembership.make({
  member: Struct.assign(marcus.member, {
    id: MemberId.make("mem_sam_stored"),
    name: sam,
    role: "viewer" as const
  }),
  link: MembershipLink.cases.Linked.make({ userId: UserId.make("usr_sam") }),
  joinedAt: O.none()
})
const WithStoredSam = Layer.mergeAll(
  siteStores.pipe(Layer.provideMerge(AccessMemoryRef.seeded({ ...seed, memberships: [...seed.memberships, samRow] }))),
  SecureRandom.layerWebCrypto
)

/**
 * A marker stands for the rows the model's `MemberRows` wrote for the organization in the twins.
 * {@link PeopleStoreShape.rowsWritten} reads that marker.
 */
const RowsWritten = Layer.mergeAll(
  siteStores.pipe(
    Layer.provideMerge(AccessMemoryRef.seeded({ ...seed, memberRowsWritten: [dana.member.organizationId] }))
  ),
  SecureRandom.layerWebCrypto
)

describe("people on the access model", () => {
  layer(App)("an organization the model does not hold", (it) => {
    it.effect("is written as today, and nothing is sent to the model", () =>
      addSam.pipe(
        as(dana),
        Effect.provideService(MemberCommands, model({ founded: () => Effect.succeed(false) })),
        Effect.map((added) => {
          assertTrue(Result.isResult(added))
          assertSuccess(
            Result.map(added, (person) => person.name),
            sam
          )
        })
      )
    )
  })

  layer(App)("an add", (it) => {
    it.effect(
      "is the model's, sent as the admin under a fresh member id, and answered from its list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const sent = yield* Ref.make<ReadonlyArray<AddMember.Command>>([])
        const waited = yield* Ref.make<ReadonlyArray<Query.AtLeastInput>>([])
        const commands = model({
          add: ({ command }) => Ref.update(sent, A.append(command)).pipe(Effect.as(committed)),
          people: (atLeast) =>
            Ref.update(waited, A.append(atLeast)).pipe(Effect.andThen(Ref.get(sent)), Effect.map(A.map(listed)))
        })
        const added = yield* addSam.pipe(as(dana), Effect.provideService(MemberCommands, commands))
        const [command] = yield* Ref.get(sent)
        assertDefined(command)
        expect(command.by).toBe(dana.member.id)
        expect(command.userId).toBe(UserId.make("usr_sam"))
        assertTrue(Result.isResult(added))
        assertSuccess(
          Result.map(added, (person) => person.memberId),
          command.memberId
        )
        // The list was read once, for the add's own commits.
        const reads = yield* Ref.get(waited)
        expect(reads).toEqual([committed])
      })
    )

    it.effect(
      "by two admins of one account settles on the first: the second is sent again under its id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const first = MemberId.make("mem_first")
        const sent = yield* Ref.make<ReadonlyArray<AddMember.Command>>([])
        const commands = model({
          add: ({ command }) =>
            Ref.update(sent, A.append(command)).pipe(
              Effect.andThen(
                command.memberId === first
                  ? Effect.succeed([])
                  : Effect.fail(AddedUnderAnotherId.make({ memberId: first }))
              )
            ),
          people: () => Ref.get(sent).pipe(Effect.map(A.map(listed)))
        })
        const added = yield* addSam.pipe(as(dana), Effect.provideService(MemberCommands, commands))
        const sentCommands = yield* Ref.get(sent)
        const memberIds = A.map(sentCommands, (command) => command.memberId)
        expect(memberIds).toHaveLength(2)
        expect(memberIds[1]).toBe(first)
        assertTrue(Result.isResult(added))
        assertSuccess(
          Result.map(added, (person) => person.memberId),
          first
        )
      })
    )

    it.effect(
      "whose first member was removed between the two sends is held and shown, never minted again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const first = MemberId.make("mem_first")
        const commands = model({
          add: ({ command }) =>
            command.memberId === first
              ? Effect.fail(MemberIdTaken.make({}))
              : Effect.fail(AddedUnderAnotherId.make({ memberId: first }))
        })
        const added = yield* addSam.pipe(as(dana), Effect.provideService(MemberCommands, commands))
        assertTrue(Result.isResult(added))
        assertFailure(added, removedMeanwhile(sam))
      })
    )

    it.effect(
      "recorded before the list shows it answers the person as recorded, in the decided words",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const sent = yield* Ref.make<ReadonlyArray<AddMember.Command>>([])
        const commands = model({
          add: ({ command }) => Ref.update(sent, A.append(command)).pipe(Effect.as(committed)),
          people: () => Effect.fail(behind)
        })
        const answer = yield* addSam.pipe(as(dana), Effect.provideService(MemberCommands, commands))
        const [command] = yield* Ref.get(sent)
        assertDefined(command)
        assertTrue(ListBehind.is(answer))
        expect(answer.reason).toBe("Sam Okafor was added. The list will show the change in a moment.")
        expect(answer.reason).toBe(addedBeforeTheList(sam))
        expect(answer.person.userId).toEqual(O.some(command.userId))
        const wire = yield* ListBehind.encodeEffect(answer)
        expect(wire.person.userId).toBe(command.userId)
        expect(wire.commits).toEqual(Query.receiptsOf(committed))
        const legacyWire: ListBehind.Encoded = Struct.assign(Struct.omit(wire, ["commits"]), {
          person: Struct.omit(wire.person, ["userId"])
        })
        const legacy = yield* ListBehind.decodeEffect(legacyWire)
        expect(legacy.commits).toEqual(O.none())
        expect(legacy.person.userId).toEqual(O.none())
        expect([answer.person.memberId, answer.person.name, answer.person.role]).toEqual([
          command.memberId,
          sam,
          "viewer"
        ])
      })
    )

    it.effect(
      "whose member the caught-up list no longer shows was removed since, which is shown, not said to be behind",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const commands = model({ add: () => Effect.succeed(committed), people: () => Effect.succeed([]) })
        const added = yield* addSam.pipe(as(dana), Effect.provideService(MemberCommands, commands))
        assertTrue(Result.isResult(added))
        assertFailure(added, removedMeanwhile(sam))
      })
    )
  })

  layer(WithStoredSam)("an add for a stored account", (it) => {
    it.effect(
      "sends the add under the active membership's stored id when the role matches",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const sent = yield* Ref.make<ReadonlyArray<AddMember.Command>>([])
        const commands = recordingAdds(sent)
        const answer = yield* addSam.pipe(as(dana), Effect.provideService(MemberCommands, commands))
        const adds = yield* Ref.get(sent)
        expect(A.map(adds, (command) => command.memberId)).toEqual([samRow.member.id])
        assertTrue(Result.isResult(answer))
        assertSuccess(
          Result.map(answer, (person) => person.memberId),
          samRow.member.id
        )
      })
    )

    it.effect(
      "names the active membership's stored role and sends nothing when the role differs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const asked = yield* AddPerson.decodeEffect({ email: "sam@example.test", role: "editor" })
        const answer = yield* addPerson(asked).pipe(as(dana), Effect.provideService(MemberCommands, model({})))
        assertTrue(Result.isResult(answer))
        const problem = yield* Result.match(answer, {
          onFailure: Effect.succeed,
          onSuccess: () => unexpected("a successful add")
        })
        expect(Redacted.value(problem.problem)).toBe(
          `Sam Okafor is already in ${dana.member.organizationName} as a viewer.`
        )
        expect(problem.todo).toBe("Change their role in the list instead.")
      })
    )
  })

  layer(App)("an add for a removed stored row", (it) => {
    it.effect(
      "uses a fresh id even when the removed row still holds the account and the role differs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const membershipOfAccount: PeopleStoreShape["membershipOfAccount"] = () =>
          Effect.succeedSome(AccountMembership.make({ memberId: samRow.member.id, role: "editor", removed: true }))
        const sent = yield* Ref.make<ReadonlyArray<AddMember.Command>>([])
        const commands = recordingAdds(sent)
        const answer = yield* addSam.pipe(
          as(dana),
          Effect.updateService(PeopleStore, (real) => ({ ...real, membershipOfAccount })),
          Effect.provideService(MemberCommands, commands)
        )
        const [command] = yield* Ref.get(sent)
        assertDefined(command)
        expect(command.memberId).not.toBe(samRow.member.id)
        assertTrue(Result.isResult(answer))
        assertSuccess(
          Result.map(answer, (person) => person.memberId),
          command.memberId
        )
      })
    )
  })

  layer(RowsWritten)("an organization whose rows the model has written", (it) => {
    it.effect(
      "is the model's before its view of the founding caught up: the add is sent to the model",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const sent = yield* Ref.make<ReadonlyArray<AddMember.Command>>([])
        const commands = model({
          founded: () => Effect.succeed(false),
          add: ({ command }) => Ref.update(sent, A.append(command)).pipe(Effect.as(committed)),
          people: () => Ref.get(sent).pipe(Effect.map(A.map(listed)))
        })
        const added = yield* addSam.pipe(as(dana), Effect.provideService(MemberCommands, commands))
        const [command] = yield* Ref.get(sent)
        assertDefined(command)
        assertTrue(Result.isResult(added))
        assertSuccess(
          Result.map(added, (person) => person.memberId),
          command.memberId
        )
      })
    )
  })

  layer(App)("a change of role", (it) => {
    const promotion = { member: marcus.member.id, command: ChangeRole.make({ role: "admin" }) }
    /** Marcus made an admin by Dana, on the model `answers` stands in for; the refusal it ends with. */
    const promote = (answers: Partial<MemberCommandsShape>) =>
      changeRoleOf(promotion).pipe(as(dana), Effect.provideService(MemberCommands, model(answers)), Effect.flip)
    const refusedAs = (held: NotPermitted["held"]) =>
      promote({ changeRole: () => Effect.fail(NotPermitted.make({ required: "admin", held })) })

    it.effect("by an admin the record has since made an editor reads the role the record holds", () =>
      Effect.map(refusedAs("editor"), (refused) => {
        assertTrue(Forbidden.is(refused))
        expect(sayAccessReason(refused.detail)).toBe(
          `You are now an editor in ${dana.member.organizationName}. This needs the admin role: ask an admin there.`
        )
      })
    )

    it.effect("by an admin the record no longer holds says they are no longer a member", () =>
      Effect.map(refusedAs("none"), (refused) => {
        assertTrue(Forbidden.is(refused))
        expect(sayAccessReason(refused.detail)).toBe(
          `You are no longer a member of ${dana.member.organizationName}, so this was not done.`
        )
      })
    )

    it.effect("recorded before the list shows it answers the member with the new role, in the decided words", () =>
      changeRoleOf(promotion).pipe(
        as(dana),
        Effect.provideService(
          MemberCommands,
          model({ changeRole: () => Effect.succeed(committed), people: () => Effect.fail(behind) })
        ),
        Effect.map((answer) => {
          assertTrue(ListBehind.is(answer))
          expect(answer.reason).toBe(
            roleChangedBeforeTheList({ name: DisplayName.make("Marcus Oyelaran"), role: "admin" })
          )
          expect([answer.person.memberId, answer.person.role]).toEqual([marcus.member.id, "admin"])
        })
      )
    )

    it.effect("whose member the caught-up list no longer shows says the person is not a member", () =>
      Effect.map(
        promote({ changeRole: () => Effect.succeed(committed), people: () => Effect.succeed([]) }),
        (refused) => {
          expect(refused).toEqual(PersonNotFound.make({ reason: personNotFoundSentence }))
        }
      )
    )
  })

  layer(App)("a removal", (it) => {
    it.effect(
      "is the model's, naming the account the member signs in with, and waits for the list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const sent = yield* Ref.make<ReadonlyArray<RemoveMember.Command>>([])
        const waited = yield* Ref.make<ReadonlyArray<Query.AtLeastInput>>([])
        const commands = model({
          remove: ({ command }) => Ref.update(sent, A.append(command)).pipe(Effect.as(committed)),
          people: (atLeast) => Ref.update(waited, A.append(atLeast)).pipe(Effect.as([]))
        })
        yield* removePerson(marcus.member.id).pipe(as(dana), Effect.provideService(MemberCommands, commands))
        const [command] = yield* Ref.get(sent)
        assertDefined(command)
        expect(command.memberId).toBe(marcus.member.id)
        expect(command.userId).toBe(UserId.make("usr_marcus"))
        expect(command.by).toBe(dana.member.id)
        // The list was read once, for the removal's own commits.
        const reads = yield* Ref.get(waited)
        expect(reads).toEqual([committed])
      })
    )

    it.effect(
      "recorded before the list shows it answers the member as they were, in the decided words",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const commands = model({ remove: () => Effect.succeed(committed), people: () => Effect.fail(behind) })
        const answer = yield* removePerson(marcus.member.id).pipe(
          as(dana),
          Effect.provideService(MemberCommands, commands)
        )
        assertTrue(ListBehind.is(answer))
        expect(answer.reason).toBe(removedBeforeTheList(DisplayName.make("Marcus Oyelaran")))
        expect(answer.person.memberId).toBe(marcus.member.id)
      })
    )

    it.effect(
      "whose list caught up answers nothing more",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Needs> {
        const commands = model({ remove: () => Effect.succeed(committed), people: () => Effect.succeed([]) })
        const answer = yield* removePerson(marcus.member.id).pipe(
          as(dana),
          Effect.provideService(MemberCommands, commands)
        )
        expect(answer).toBeUndefined()
      })
    )
  })
})
