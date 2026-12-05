/**
 * What each endpoint of the access context's three API groups does, as the objects the app hands to
 * `handlers.handleAll(...)`. The group's Layer is built in the app, against the assembled `Api`: its prefix and its
 * middleware make the group's type the app's own, so a function typed against this package's group does not fit it.
 * Each constructor resolves the ports once, when the group is built; an endpoint then needs only the actor, which
 * the identity middleware provides per request.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import type { Shipped } from "@beep/locale/LocaleTag"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { wordsFor } from "@beep/locale/Words"

import type { AddPerson, AddPersonOutcome, ChangeRole } from "@inventory/access-contract/People/People.payload"
import type { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { accessHandlers } from "@inventory/access-domain/Access.handlers"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { Activity } from "@inventory/kernel/Activity"
import { CurrentActor } from "@inventory/kernel/Actor"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ReaderPreferences } from "./ReaderPreferences.adapter.ts"
import { Sessions } from "./SessionIdentity.adapter.ts"

/**
 * The identity group: the session answer (open), the people of the actor's organization and the actor.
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
    return yield* accessHandlers.membersOfActor().pipe(Effect.provideService(MemberDirectory, directory))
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
 * The people group. Every write starts with `requireRole("admin")`, in the handler it calls.
 *
 * @category programs
 */
export const peopleEndpoints = Effect.gen(function* () {
  const ports = yield* Effect.context<PeopleStore | SecureRandom.SecureRandom>()
  const list = Effect.fn("people.list")(function* (): Effect.fn.Return<
    ReadonlyArray<Person>,
    StorageUnavailable,
    CurrentActor
  > {
    return yield* accessHandlers.listPeople().pipe(Effect.provideContext(ports))
  })
  const add = Effect.fn("people.add")(function* (request: {
    readonly payload: AddPerson
  }): Effect.fn.Return<AddPersonOutcome, Forbidden | StorageUnavailable, CurrentActor> {
    return yield* accessHandlers.addPerson(request.payload).pipe(Effect.provideContext(ports))
  })
  const setRole = Effect.fn("people.setRole")(function* (request: {
    readonly params: { readonly memberId: MemberId }
    readonly payload: ChangeRole
  }): Effect.fn.Return<Person, Forbidden | PersonNotFound | LastAdmin | StorageUnavailable, CurrentActor> {
    return yield* accessHandlers
      .changeRole({ member: request.params.memberId, command: request.payload })
      .pipe(Effect.provideContext(ports))
  })
  const remove = Effect.fn("people.remove")(function* (request: {
    readonly params: { readonly memberId: MemberId }
  }): Effect.fn.Return<void, Forbidden | PersonNotFound | LastAdmin | StorageUnavailable, CurrentActor> {
    return yield* accessHandlers.removePerson(request.params.memberId).pipe(Effect.provideContext(ports))
  })
  return { list, add, setRole, remove }
})

/**
 * The activity group: the audit trail of the actor's organization.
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
    return yield* accessHandlers
      .recentActivity(wordsFor(reader.formatters))
      .pipe(Effect.provideService(AuditTrailStore, store))
  })
  return { recent }
})

/**
 * How many audit lines the actor's organization has, for the system status: its proof that the database answers
 * for this tenant. Resolved once, like the endpoints.
 *
 * @category programs
 */
export const activityCount = Effect.gen(function* () {
  const store = yield* AuditTrailStore
  return Effect.fn("activity.count")(function* (): Effect.fn.Return<number, StorageUnavailable, CurrentActor> {
    return yield* accessHandlers.activityCount().pipe(Effect.provideService(AuditTrailStore, store))
  })
})
