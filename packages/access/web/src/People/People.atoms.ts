/**
 * The People list ({@link people}), the optimistic role changes ({@link setRole}) and removals ({@link remove}) it
 * shows while the server answers, and whether the Add person dialog is open ({@link addOpen}).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Latch from "effect/Latch"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type * as Command from "@alchemy.run/domain/Command"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { PeopleWritePath } from "@inventory/access-contract/People/PeopleWritePath.read"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { removedBeforeTheList, roleChangedBeforeTheList } from "@inventory/access-domain/People/ListBehind.rules"
import { missingPersonError, sayMemberActRefusal } from "@inventory/access-domain/People/MemberAct.rules"
import * as ChangeRoleCommand from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { apiRuntime, invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import { keptOfMember, member, memberKey, ofMember } from "@inventory/client/Member.atoms"
import { notSentElsewhere } from "@inventory/client/Member.runtime"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import type { Sentence } from "@inventory/kernel/Text"
import { toast } from "@inventory/ui/components/toast"

import { accessKeys } from "../Access.data.ts"
import { accessApi } from "../Access.runtime.ts"
import { modelPeople, modelRemove, modelRole, readThrough, recoverySchedule, sendModelPress } from "./People.runtime.ts"
import { PersonRow } from "./values/PersonRow.value.ts"
import { RoleChange } from "./values/RoleChange.value.ts"

/**
 * The server's list when {@link PeopleWritePath} selects the Stored writer.
 * {@link people} draws pending changes over the selected list.
 *
 * @category constants
 */
const storedPeople = accessApi.query((api) => api.people.list(), {
  keep: "Unwatched",
  reactivityKeys: O.some(accessKeys.people)
})

/** The authoritative read of {@link PeopleWritePath}, scoped to the page's member.
 *
 * @category constants
 */
const writePath = accessApi.query((api) => api.people.writePath(), {
  keep: "Unwatched",
  reactivityKeys: O.none()
})

const currentPath = (result: Atom.Type<typeof writePath>): O.Option<PeopleWritePath> =>
  AsyncResult.isSuccess(result) && !result.waiting ? O.some(result.value) : O.none()

/** The page's {@link PeopleWritePath} selection, if known.
 *
 * @category constants
 */
export const peopleWritePath = Atom.map(writePath, currentPath)

/** How many roster reads this member's page has begun. */
const rosterReads = keptOfMember(() => 0)

// Asked again from outside a read: a read that refreshed its own source was built twice, and asked the server twice.
// A model list asked again is a read begun, so a read after a write that began before it gives its list no more.
const askRosterAgain = (registry: AtomRegistry.AtomRegistry): void =>
  O.match(registry.get(peopleWritePath), {
    onNone: () => registry.refresh(writePath),
    onSome: (path) =>
      PeopleWritePath.match(path, {
        Stored: () => registry.refresh(storedPeople),
        Model: () => {
          registry.set(rosterReads, registry.get(rosterReads) + 1)
          registry.refresh(modelPeople)
        }
      })
  })

type RosterError = Atom.Failure<typeof writePath | typeof storedPeople | typeof modelPeople>

const roster = Atom.readable(
  (get): AsyncResult.AsyncResult<ReadonlyArray<Person>, RosterError> => {
    const selection = get(writePath)
    if (AsyncResult.isFailure(selection)) return AsyncResult.failure(selection.cause)
    return selection.pipe(
      currentPath,
      O.match({
        onNone: () => AsyncResult.initial(true),
        onSome: (path) => (PeopleWritePath.guards.Model(path) ? get(modelPeople) : get(storedPeople))
      })
    )
  },
  // Only the list the page reads is watched, so only it is asked again.
  (refresh) => {
    refresh(storedPeople)
    refresh(modelPeople)
  }
)

/** The selected roster with {@link shown} drawing pending changes from {@link setRole} and {@link remove} over it.
 *
 * @category constants
 */
export const people = shown(roster)

// The model write installs the roster it read through its receipt before settling. Compatibility writes use the
// optimistic helper's ordinary refresh at settlement.
const settlingPeople = Struct.assign(people, {
  source: Atom.readable(
    (get) => get(roster),
    (refresh) => refresh(storedPeople)
  )
})

/** Asks for the people again: the selected list, or the {@link peopleWritePath} selection while it is not known.
 *
 * @category programs
 */
export const askPeopleAgain = Atom.fnSync((_: void, get) => {
  askRosterAgain(get.registry)
})

/** The page owns the retry lifetime. Leaving People ends list recovery for {@link refreshAfterAdd},
 * {@link setRole} and {@link remove}.
 *
 * @category constants
 */
export const peoplePage = Atom.readable((get) => {
  const closed = Latch.makeUnsafe()
  const selection = get.once(writePath)
  if (!selection.waiting && !AsyncResult.isInitial(selection)) get.refresh(writePath)
  get.addFinalizer(() => {
    closed.openUnsafe()
  })
  return closed.await
}).pipe(Atom.setIdleTTL(0))

const pageOfPress = (registry: AtomRegistry.AtomRegistry) => {
  const pressed = registry.get(memberKey)
  const here = () => sameMemberKey(registry.get(memberKey), pressed)
  return {
    registry,
    here,
    untilLeft: Effect.raceFirst(
      registry.get(peoplePage),
      AtomRegistry.toStream(registry, memberKey).pipe(
        Stream.filter(() => !here()),
        Stream.runHead,
        Effect.asVoid
      )
    )
  }
}

/** The people whose role is on its way to the server: their row in {@link peopleRows} shows the new role, and
 * waits for it. */
const savingRoles = keptOfMember(() => HashSet.empty<MemberId>())

/**
 * A {@link ListBehind} answer describes a change the server recorded before its list showed it: said as news, with
 * no failure title, in the server's sentence ("Tom Becker was removed. The list will show the change in a
 * moment."). Any other answer says nothing.
 */
const sayListBehind: {
  <Input>(input: Input, registry: AtomRegistry.AtomRegistry): (answer: unknown) => void
  <Input>(answer: unknown, input: Input, registry: AtomRegistry.AtomRegistry): void
} = dual(3, <Input>(answer: unknown, _input: Input, _registry: AtomRegistry.AtomRegistry): void => {
  if (ListBehind.is(answer)) toast.info(answer.reason)
})

const selectWrite = <A, E, R, B, F, Q>(act: {
  readonly stored: Effect.Effect<A, E, R>
  readonly model: (actor: Member) => Effect.Effect<B, F, Q>
}): Effect.Effect<A | B, E | F | ReturnType<typeof notSentElsewhere>, R | Q | AtomRegistry.AtomRegistry> =>
  Effect.flatMap(AtomRegistry.AtomRegistry, (registry) =>
    O.match(registry.get(peopleWritePath), {
      onNone: () => Effect.fail(notSentElsewhere()),
      onSome: (path): Effect.Effect<A | B, E | F | ReturnType<typeof notSentElsewhere>, R | Q> =>
        PeopleWritePath.guards.Stored(path)
          ? act.stored
          : O.match(registry.get(member), {
              onNone: () => Effect.fail(notSentElsewhere()),
              onSome: act.model
            })
    })
  )

// Two reads can answer out of order. Only the one begun last gives its list, so an older list never covers a newer.
const newestRoster = <E, R>(asked: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly read: Effect.Effect<ReadonlyArray<Person>, E, R>
}): Effect.Effect<O.Option<ReadonlyArray<Person>>, E, R> =>
  Effect.suspend(() => {
    const mine = asked.registry.get(rosterReads) + 1
    asked.registry.set(rosterReads, mine)
    return Effect.map(asked.read, (list) => (asked.registry.get(rosterReads) === mine ? O.some(list) : O.none()))
  })

const afterCommit = (change: {
  readonly commits: ReadonlyArray<Command.Commit>
  readonly reason: Sentence
  readonly page: ReturnType<typeof pageOfPress>
}) => {
  if (!change.page.here()) return Effect.void
  const read = readThrough(change.commits)
  return Effect.raceFirst(
    change.page.untilLeft,
    newestRoster({
      registry: change.page.registry,
      read: read.pipe(
        Effect.catch(() =>
          Effect.sync(() => toast.info(change.reason)).pipe(
            Effect.andThen(Effect.sleep("1 second")),
            Effect.andThen(read.pipe(Effect.retry(recoverySchedule)))
          )
        )
      )
    }).pipe(
      Effect.tap((newest) =>
        Effect.sync(() => {
          if (change.page.here() && O.isSome(newest)) change.page.registry.set(modelPeople, newest.value)
        })
      ),
      Effect.asVoid
    )
  )
}

const changeOnModel = (change: { readonly input: RoleChange; readonly actor: Member }) =>
  Effect.flatMap(AtomRegistry.AtomRegistry, (registry) => {
    const { input, actor } = change
    const page = pageOfPress(registry)
    return sendModelPress({
      registry,
      atom: modelRole(),
      input: ChangeRoleCommand.Command.make({
        organizationId: actor.organizationId,
        by: actor.id,
        memberId: input.person.memberId,
        role: input.role
      })
    }).pipe(
      sayMemberActRefusal({ actor, person: input.person }),
      Effect.flatMap(({ commits }) =>
        afterCommit({
          commits,
          page,
          reason: roleChangedBeforeTheList({ name: input.person.name, role: input.role })
        })
      )
    )
  })

const removeOnModel = (change: { readonly person: Person; readonly actor: Member }) =>
  Effect.flatMap(AtomRegistry.AtomRegistry, (registry) => {
    const { person, actor } = change
    const page = pageOfPress(registry)
    return O.match(person.userId, {
      onNone: () => Effect.fail(missingPersonError()),
      onSome: (userId) =>
        sendModelPress({
          registry,
          atom: modelRemove(),
          input: RemoveMember.Command.make({
            organizationId: actor.organizationId,
            by: actor.id,
            memberId: person.memberId,
            userId
          })
        }).pipe(
          sayMemberActRefusal({ actor, person }),
          Effect.flatMap(({ commits }) => afterCommit({ commits, page, reason: removedBeforeTheList(person.name) }))
        )
    })
  })

const saveRole = (input: RoleChange) =>
  selectWrite({
    stored: accessApi.send((api) =>
      outlivesThePage(
        api.people.setRole({
          params: { memberId: input.person.memberId },
          payload: ChangeRole.make({ role: input.role })
        })
      )
    ),
    model: (actor) => changeOnModel({ input, actor })
  })

/**
 * The send behind {@link setRole}. A role change, shown at once and put back, with the reason, if the server
 * refuses (the last admin of an organization cannot become a viewer). It writes an audit line, so the activity is
 * asked again.
 */
const sendRoleChange = Effect.fn("PeopleScreen.setRole")(function* (
  input: RoleChange
): Effect.fn.Return<
  Effect.Success<ReturnType<typeof saveRole>>,
  Effect.Error<ReturnType<typeof saveRole>>,
  Effect.Services<ReturnType<typeof saveRole>>
> {
  const registry = yield* AtomRegistry.AtomRegistry
  const pressed = registry.get(memberKey)
  const memberId = input.person.memberId
  registry.update(savingRoles, HashSet.add(memberId))
  return yield* saveRole(input).pipe(
    Effect.ensuring(
      Effect.sync(() => {
        if (sameMemberKey(pressed, registry.get(memberKey))) registry.update(savingRoles, HashSet.remove(memberId))
      })
    )
  )
})

/**
 * The {@link optimisticWrite} behind each role selector. A {@link RoleChange} recorded before the list showed it
 * is reported as news on {@link ListBehind}.
 *
 * @category programs
 */
export const setRole = optimisticWrite({
  send: sendRoleChange,
  changes: [
    optimisticChange(settlingPeople, (list: ReadonlyArray<Person>, input: RoleChange) =>
      A.map(list, (entry) =>
        entry.memberId === input.person.memberId ? Person.make(Struct.assign(entry, { role: input.role })) : entry
      )
    )
  ],
  failed: (input) => `${input.person.name}'s role was not changed.`,
  settled: O.some(accessKeys.activity),
  onAnswer: sayListBehind
})

/**
 * A {@link Person} removal, shown at once and put back, with the reason, if the server refuses (an organization
 * keeps an admin). A removal recorded before the list showed it is reported as news on {@link ListBehind}.
 *
 * @category programs
 */
export const remove = optimisticWrite({
  send: (person: Person) =>
    selectWrite({
      stored: accessApi.send((api) => outlivesThePage(api.people.remove({ params: { memberId: person.memberId } }))),
      model: (actor) => removeOnModel({ person, actor })
    }),
  changes: [
    optimisticChange(settlingPeople, (list: ReadonlyArray<Person>, person: Person) =>
      A.filter(list, (entry) => entry.memberId !== person.memberId)
    )
  ],
  failed: (person) => `${person.name} was not removed.`,
  settled: O.some(accessKeys.activity),
  onAnswer: sayListBehind
})

/** Writes the selected person's role with {@link setRole} through the same registry as their table.
 *
 * @category programs
 */
export const changeRole =
  (registry: AtomRegistry.AtomRegistry) =>
  ({ person, role }: { readonly person: Person; readonly role: Role }): void =>
    registry.set(setRole, RoleChange.make({ person, role }))

/** How many times to check the list for a person added with a {@link ListBehind} answer that carries no commits. */
const oldAddAsks = 30

// The person can be gone again before the list first shows them (another admin removed them), so the asking ends:
// the last list read stays, and it is the truth.
const recoverOldAdd = (asked: {
  readonly answer: ListBehind
  readonly left: number
}): Effect.Effect<void, never, AtomRegistry.AtomRegistry> =>
  AtomRegistry.AtomRegistry.pipe(
    Effect.flatMap((registry) =>
      Effect.sync(() => askRosterAgain(registry)).pipe(
        Effect.andThen(AtomRegistry.getResult(registry, roster, { suspendOnWaiting: true })),
        Effect.map(A.some((person: Person) => person.memberId === asked.answer.person.memberId)),
        Effect.orElseSucceed(() => false),
        Effect.flatMap((visible) =>
          visible || asked.left <= 1
            ? Effect.void
            : Effect.sleep("1 second").pipe(
                Effect.andThen(Effect.suspend(() => recoverOldAdd({ answer: asked.answer, left: asked.left - 1 })))
              )
        )
      )
    )
  )

const recoverAdd = ({
  answer,
  here,
  registry
}: {
  readonly answer: ListBehind
  readonly here: () => boolean
  readonly registry: AtomRegistry.AtomRegistry
}): Effect.Effect<
  void,
  Effect.Error<ReturnType<typeof readThrough>>,
  Effect.Services<ReturnType<typeof readThrough>> | AtomRegistry.AtomRegistry
> =>
  answer.commits.pipe(
    O.match({
      onNone: () => recoverOldAdd({ answer, left: oldAddAsks }),
      onSome: (commits) =>
        newestRoster({ registry, read: readThrough(commits).pipe(Effect.retry(recoverySchedule)) }).pipe(
          Effect.tap((newest) =>
            Effect.sync(() => {
              if (!here()) return
              if (!O.exists(registry.get(peopleWritePath), PeopleWritePath.guards.Model))
                return askRosterAgain(registry)
              if (O.isSome(newest)) registry.set(modelPeople, newest.value)
            })
          ),
          Effect.asVoid
        )
    })
  )

/** Refresh Add's selected list and recover a committed 202 ({@link ListBehind}) while People stays open.
 *
 * @category programs
 */
export const refreshAfterAdd = apiRuntime.fn<O.Option<ListBehind>>()(
  (behind) =>
    Effect.flatMap(AtomRegistry.AtomRegistry, (registry) => {
      const pressed = registry.get(memberKey)
      const here = () => sameMemberKey(pressed, registry.get(memberKey))
      const tellActivity = Effect.sync(() => {
        if (here()) invalidate(accessKeys.activity)
      })
      const refresh = Effect.sync(() => {
        if (!here()) return
        askRosterAgain(registry)
        invalidate(accessKeys.activity)
      })
      return O.match(behind, {
        onNone: () => refresh,
        // The add is recorded whatever the list shows, so Activity hears at once, and again once the list caught up.
        onSome: (answer) =>
          tellActivity.pipe(
            Effect.andThen(
              Effect.raceFirst(
                recoverAdd({ answer, here, registry }).pipe(Effect.andThen(tellActivity)),
                pageOfPress(registry).untilLeft
              )
            )
          )
      })
    }),
  { concurrent: true }
)

/**
 * The list's rows: each {@link PersonRow} says whether its role is on its way to the server. Carried in the row
 * itself: the table redraws a row when its data changes, and the list the server sends back after a change can be
 * the very object shown before.
 *
 * @category getters
 */
export const peopleRows = Atom.readable((get): ReadonlyArray<PersonRow> => {
  const saving = get(savingRoles)
  return get(people).pipe(
    AsyncResult.value,
    O.match({ onNone: A.empty<Person>, onSome: identity }),
    A.map((person) => PersonRow.make({ person, saving: HashSet.has(saving, person.memberId) }))
  )
})

/**
 * Whether the Add person dialog is open: scoped by {@link ofMember} to the signed-in member, as everything they
 * open is.
 *
 * @category constants
 */
export const addOpen = ofMember(() => false)
