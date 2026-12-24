/**
 * {@link identityEndpoints}, {@link peopleEndpoints} and {@link activityEndpoints} build the handler objects the app
 * hands to `handlers.handleAll(...)`. The group's Layer is built in the app, against the assembled `Api`: its prefix
 * and its middleware make the group's type the app's own, so a function typed against this package's group does not fit
 * it. Each constructor resolves the ports once when the group is built. The public session handler reads
 * `HttpServerRequest.HttpServerRequest` for the request headers. Authenticated handlers use {@link CurrentActor}
 * from the identity middleware. The recent activity handler also uses {@link ReaderLocale} to localize entries.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import type { Shipped } from "@beep/locale/LocaleTag"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { wordsFor } from "@beep/locale/Words"

import type {
  AddTeamMember,
  CreateTeam,
  DefineRole,
  GrantDefinedRole,
  RenameTeam
} from "@inventory/access-contract/People/Groups.payload"
import type {
  DefinedRoleRefused,
  GroupNotFound,
  TeamMemberRefused
} from "@inventory/access-contract/People/Groups.rejection"
import type { AddPerson, AddPersonOutcome, ChangeRole } from "@inventory/access-contract/People/People.payload"
import type { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { PeopleWritePath } from "@inventory/access-contract/People/PeopleWritePath.read"
import type { DefinedRole, DefinedRoleGrant } from "@inventory/access-contract/People/values/DefinedRole.value"
import type { HeldDirectoryKey } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import type { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { Team, TeamId } from "@inventory/access-contract/People/values/Team.value"
import type { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import * as ActivityHandlers from "@inventory/access-domain/Activity/Activity.handler"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import * as GroupsHandlers from "@inventory/access-domain/People/Groups.handler"
import { HeldDirectoryChanges } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import * as PeopleHandlers from "@inventory/access-domain/People/People.handler"
import { PeopleFounding } from "@inventory/access-domain/People/PeopleFounding.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import * as SessionHandlers from "@inventory/access-domain/Session/Session.handler"
import type { Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { Activity } from "@inventory/kernel/Activity"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { ReaderPreferences } from "./ReaderPreferences.adapter.ts"
import { Sessions } from "./SessionIdentity.adapter.ts"

/**
 * `session` reads the public {@link SessionState} from {@link Sessions}. `members` lists the organization's
 * members through {@link MemberDirectory}, and `me` returns the {@link CurrentActor}. `setLanguage` saves
 * that actor's chosen language through {@link ReaderPreferences}.
 *
 * @category programs
 */
export const identityEndpoints = Effect.gen(function* () {
  const sessions = yield* Sessions
  const directory = yield* MemberDirectory
  const session = Effect.fn("identity.session")(function* (): Effect.fn.Return<
    SessionState,
    StorageUnavailable,
    HttpServerRequest.HttpServerRequest
  > {
    const request = yield* HttpServerRequest.HttpServerRequest
    return yield* sessions.state(new Headers(request.headers))
  })
  const members = Effect.fn("identity.members")(function* (): Effect.fn.Return<
    ReadonlyArray<Member>,
    StorageUnavailable,
    CurrentActor
  > {
    return yield* SessionHandlers.membersOfActor().pipe(Effect.provideService(MemberDirectory, directory))
  })
  const me = Effect.fn("identity.me")(function* (): Effect.fn.Return<Member, never, CurrentActor> {
    return yield* CurrentActor
  })
  const preferences = yield* ReaderPreferences
  const setLanguage = Effect.fn("identity.setLanguage")(function* ({
    payload
  }: {
    readonly payload: Shipped
  }): Effect.fn.Return<void, StorageUnavailable | NotSignedIn, CurrentActor> {
    const actor = yield* CurrentActor
    return yield* preferences.save({ member: actor, language: payload })
  })
  return { session, members, me, setLanguage }
})

/**
 * The people endpoints use the membership handlers. Writes require the admin role via {@link requireRole}.
 * When the app supplies {@link MemberCommands}, founded organizations send their people commands to the model.
 *
 * **Details**
 *
 * `writePath` consults {@link PeopleFounding} and returns the `Model` or `Stored` case of {@link PeopleWritePath}.
 * When available, {@link HeldDirectoryChanges} handles listing, confirming and dismissing pending directory changes.
 *
 * @category programs
 */
export const peopleEndpoints = Effect.gen(function* () {
  const founding = yield* PeopleFounding
  const ports = yield* Effect.context<PeopleStore | GroupStore | SecureRandom.SecureRandom>().pipe(
    Effect.map(Context.pick(PeopleStore, GroupStore, SecureRandom.SecureRandom))
  )
  // Read as optional, as the handlers read it: absent, an act takes today's path.
  const commands = yield* Effect.serviceOption(MemberCommands)
  const withCommands: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R> = O.match(commands, {
    onNone: () => identity,
    onSome: (given) => Effect.provideService(MemberCommands, given)
  })
  const list = Effect.fn("people.list")(function* (): Effect.fn.Return<
    ReadonlyArray<Person>,
    StorageUnavailable,
    CurrentActor
  > {
    return yield* PeopleHandlers.listPeople().pipe(Effect.provideContext(ports))
  })
  const writePath = Effect.fn("people.writePath")(function* (): Effect.fn.Return<
    PeopleWritePath,
    StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    const founded = yield* founding.founded(actor.organizationId)
    return founded ? PeopleWritePath.cases.Model.make({}) : PeopleWritePath.cases.Stored.make({})
  })
  const add = Effect.fn("people.add")(function* (request: {
    readonly payload: AddPerson
  }): Effect.fn.Return<AddPersonOutcome | ListBehind, Forbidden | StorageUnavailable, CurrentActor> {
    return yield* PeopleHandlers.addPerson(request.payload).pipe(Effect.provideContext(ports), withCommands)
  })
  const setRole = Effect.fn("people.setRole")(function* (request: {
    readonly params: { readonly memberId: MemberId }
    readonly payload: ChangeRole
  }): Effect.fn.Return<Person | ListBehind, Forbidden | PersonNotFound | LastAdmin | StorageUnavailable, CurrentActor> {
    return yield* PeopleHandlers.changeRole({ member: request.params.memberId, command: request.payload }).pipe(
      Effect.provideContext(ports),
      withCommands
    )
  })
  const remove = Effect.fn("people.remove")(function* (request: {
    readonly params: { readonly memberId: MemberId }
  }): Effect.fn.Return<void | ListBehind, Forbidden | PersonNotFound | LastAdmin | StorageUnavailable, CurrentActor> {
    return yield* PeopleHandlers.removePerson(request.params.memberId).pipe(Effect.provideContext(ports), withCommands)
  })
  const held = yield* Effect.serviceOption(HeldDirectoryChanges)
  const directoryChanges = () => O.match(held, { onNone: () => Effect.succeed([]), onSome: (service) => service.list })
  const confirmDirectoryChange = ({ payload }: { readonly payload: HeldDirectoryKey }) =>
    O.match(held, {
      onNone: () => requireRole("admin").pipe(Effect.asVoid),
      onSome: (service) =>
        O.match(commands, {
          onNone: () =>
            requireRole("admin").pipe(Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Write" })))),
          onSome: (model) =>
            service.confirm(payload).pipe(Effect.provideContext(ports), Effect.provideService(MemberCommands, model))
        })
    })
  const dismissDirectoryChange = ({ payload }: { readonly payload: HeldDirectoryKey }) =>
    O.match(held, {
      onNone: () => requireRole("admin").pipe(Effect.asVoid),
      onSome: (service) => service.dismiss(payload)
    })
  const listTeams = Effect.fn("people.listTeams")(function* (): Effect.fn.Return<
    ReadonlyArray<Team>,
    StorageUnavailable,
    CurrentActor
  > {
    return yield* GroupsHandlers.listTeams().pipe(Effect.provideContext(ports))
  })
  const createTeam = Effect.fn("people.createTeam")(function* (request: {
    readonly payload: CreateTeam
  }): Effect.fn.Return<Team, Forbidden | StorageUnavailable, CurrentActor> {
    return yield* GroupsHandlers.createTeam(request.payload).pipe(Effect.provideContext(ports))
  })
  const renameTeam = Effect.fn("people.renameTeam")(function* (request: {
    readonly params: { readonly teamId: TeamId }
    readonly payload: RenameTeam
  }): Effect.fn.Return<Team, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor> {
    return yield* GroupsHandlers.renameTeam({ id: request.params.teamId, command: request.payload }).pipe(
      Effect.provideContext(ports)
    )
  })
  const deleteTeam = Effect.fn("people.deleteTeam")(function* (request: {
    readonly params: { readonly teamId: TeamId }
  }): Effect.fn.Return<void, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor> {
    return yield* GroupsHandlers.deleteTeam(request.params.teamId).pipe(Effect.provideContext(ports))
  })
  const addTeamMember = Effect.fn("people.addTeamMember")(function* (request: {
    readonly params: { readonly teamId: TeamId }
    readonly payload: AddTeamMember
  }): Effect.fn.Return<Team, Forbidden | GroupNotFound | TeamMemberRefused | StorageUnavailable, CurrentActor> {
    return yield* GroupsHandlers.addTeamMember({ id: request.params.teamId, command: request.payload }).pipe(
      Effect.provideContext(ports)
    )
  })
  const removeTeamMember = Effect.fn("people.removeTeamMember")(function* (request: {
    readonly params: { readonly teamId: TeamId; readonly memberId: MemberId }
  }): Effect.fn.Return<Team, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor> {
    return yield* GroupsHandlers.removeTeamMember({ id: request.params.teamId, member: request.params.memberId }).pipe(
      Effect.provideContext(ports)
    )
  })
  const listRoles = Effect.fn("people.listRoles")(function* (): Effect.fn.Return<
    ReadonlyArray<DefinedRole>,
    StorageUnavailable,
    CurrentActor
  > {
    return yield* GroupsHandlers.listRoles().pipe(Effect.provideContext(ports))
  })
  const defineRole = Effect.fn("people.defineRole")(function* (request: {
    readonly payload: DefineRole
  }): Effect.fn.Return<DefinedRole, Forbidden | DefinedRoleRefused | StorageUnavailable, CurrentActor> {
    return yield* GroupsHandlers.defineRole(request.payload).pipe(Effect.provideContext(ports))
  })
  const listGrants = Effect.fn("people.listGrants")(function* (): Effect.fn.Return<
    ReadonlyArray<DefinedRoleGrant>,
    StorageUnavailable,
    CurrentActor
  > {
    return yield* GroupsHandlers.listGrants().pipe(Effect.provideContext(ports))
  })
  const grantRole = Effect.fn("people.grantRole")(function* (request: {
    readonly payload: GrantDefinedRole
  }): Effect.fn.Return<
    DefinedRoleGrant,
    Forbidden | GroupNotFound | DefinedRoleRefused | StorageUnavailable,
    CurrentActor
  > {
    return yield* GroupsHandlers.grantRole(request.payload).pipe(Effect.provideContext(ports))
  })
  const revokeRole = Effect.fn("people.revokeRole")(function* (request: {
    readonly params: { readonly memberId: MemberId }
  }): Effect.fn.Return<void, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor> {
    return yield* GroupsHandlers.revokeRole(request.params.memberId).pipe(Effect.provideContext(ports))
  })
  return {
    list,
    writePath,
    add,
    setRole,
    remove,
    directoryChanges,
    confirmDirectoryChange,
    dismissDirectoryChange,
    listTeams,
    createTeam,
    renameTeam,
    deleteTeam,
    addTeamMember,
    removeTeamMember,
    listRoles,
    defineRole,
    listGrants,
    grantRole,
    revokeRole
  }
})

/**
 * The activity group: {@link Activity} entries from {@link AuditTrailStore} for the actor's organization.
 *
 * @category programs
 */
export const activityEndpoints = Effect.gen(function* () {
  const store = yield* AuditTrailStore
  const recent = Effect.fn("activity.recent")(function* (): Effect.fn.Return<
    ReadonlyArray<Activity>,
    StorageUnavailable,
    CurrentActor | ReaderLocale
  > {
    const reader = yield* ReaderLocale
    return yield* ActivityHandlers.recentActivity(wordsFor(reader.formatters)).pipe(
      Effect.provideService(AuditTrailStore, store)
    )
  })
  return { recent }
})

/**
 * How many audit lines the actor's organization has, for the system status: its proof that the database answers for
 * this tenant. Resolves {@link AuditTrailStore} once, like {@link activityEndpoints}.
 *
 * @category programs
 */
export const activityCount = Effect.gen(function* () {
  const store = yield* AuditTrailStore
  return Effect.fn("activity.count")(function* (): Effect.fn.Return<number, StorageUnavailable, CurrentActor> {
    return yield* ActivityHandlers.activityCount().pipe(Effect.provideService(AuditTrailStore, store))
  })
})
