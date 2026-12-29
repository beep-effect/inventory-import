/**
 * Found the organizations a local stack stores, through the same routes an operator uses. The model records a change
 * of an organization's people only after its founding, so a local stack founds its own when it starts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { testAccountPassword } from "@inventory/access-host/TestAccounts"

import { Founded, FoundingMessage, adminRoute } from "../../../../src/api/Founding.contract.ts"
import type { App } from "../../App.service.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { decoded, exchange, failed, signInWithPassword } from "../Auth/TrialSite.task.ts"
import type { LocalOrganization } from "./LocalRoster.schema.ts"
import { localDatabase, localOrganizations } from "./LocalRoster.task.ts"
import { SeedOperator } from "./Seed.schema.ts"
import { awaitSite, seedPeople, seededOrganizations } from "./SeedPeople.task.ts"

/** The seeded account a local stack names as its operator, with the password every seeded account has. */
const localOperator = SeedOperator.decodeEffect({
  email: "priya@example-works.test",
  password: testAccountPassword
}).pipe(Effect.mapError(() => failed("The local operator's account is invalid.")))

/**
 * Found the two seeded organizations of a local site and take up their people.
 *
 * @category programs
 */
export const seedLocalPeople = Effect.fn("LocalFounding.seedLocalPeople")(function* (
  origin: string
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const operator = yield* localOperator
  yield* seedPeople({ site: { origin, access: O.none() }, operator, adminPassword: operator.password })
})

/**
 * Sign in to a local site as its operator.
 *
 * @category programs
 */
export const signInLocalOperator = Effect.fn("LocalFounding.signInLocalOperator")(function* (
  origin: string
): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const operator = yield* localOperator
  return yield* signInWithPassword({
    origin,
    email: Redacted.value(operator.email),
    password: operator.password,
    what: "Signing in as the local operator"
  })
})

type Asked = {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly organization: LocalOrganization
}

/** Name the people the founding did not take up: only its first admin is in the model's record. */
const reportFounded = Effect.fnUntraced(function* (input: {
  readonly organization: LocalOrganization
  readonly founded: Founded
}): Effect.fn.Return<void> {
  const { id, name, members } = input.organization
  const isAdmin = (person: (typeof members)[number]) => person.memberId === input.founded.memberId
  const others = A.filter(members, (person) => !isAdmin(person))
  const admin = A.findFirst(members, isAdmin).pipe(
    O.match({ onNone: () => "its admin", onSome: (person) => person.name })
  )
  yield* Console.log(`Founded ${name} (${id}) with ${admin} as its first admin.`)
  if (!A.isReadonlyArrayNonEmpty(others)) return
  yield* Console.log("  These people are not in it until an admin adds them again on People, at the same role:")
  for (const person of others) yield* Console.log(`  ${person.name} · ${person.role}`)
})

/** Why an organization stays as it is, in the route's own words when it sent some. */
const reasonLeft = Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<string> {
  if (response.status === 403) return "Its longest-standing admin is the local operator, who cannot found their own."
  const text = yield* response.text.pipe(Effect.orElseSucceed(() => ""))
  return FoundingMessage.decodeJsonOption(text).pipe(
    O.match({ onSome: (answer) => answer.reason, onNone: () => `The site answered HTTP ${response.status}.` })
  )
})

const foundStored = Effect.fnUntraced(function* (
  input: Asked
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { origin, cookies, organization } = input
  const what = `Founding ${organization.name}`
  const response = yield* exchange({
    origin,
    cookies,
    what,
    method: "POST",
    path: adminRoute,
    body: { organizationId: organization.id, idempotencyKey: SecureRandom.uuidV4Unsafe() }
  })
  if (response.status === 201) {
    const founded = yield* decoded({ response, schema: Founded, what })
    return yield* reportFounded({ organization, founded })
  }
  // Another start of this stack founded it between the listing and this request.
  if (response.status === 409) return
  const reason = yield* reasonLeft(response)
  yield* Console.log(`Left ${organization.name} (${organization.id}) as it is. ${reason}`)
})

/** A founding that fails is said and never keeps the next one from its turn. */
const orSaid = <R>(self: Effect.Effect<void, CommandFailed, R>) =>
  Effect.catch(self, (error) => Console.error(error.message))

const isSeeded = (organization: LocalOrganization) =>
  A.some(seededOrganizations, (seeded) => seeded.id === organization.id)

/** Whether both seeded organizations are stored and the model has yet to record one of their people. */
const seedPending = (stored: ReadonlyArray<LocalOrganization>): boolean => {
  const seeded = A.filter(stored, isSeeded)
  return (
    seeded.length === seededOrganizations.length &&
    A.some(seededOrganizations, ({ id, people }) =>
      A.some(seeded, (organization) => organization.id === id && organization.recorded < people)
    )
  )
}

/**
 * Found what `stored` still lacks: the seeded organizations with all their people, then each other organization the
 * model has no record of.
 *
 * **Gotchas**
 *
 * A founding records the first admin alone. Everyone else in an organization a person opened before local foundings
 * is named on the console, and an admin adds them again.
 *
 * @category programs
 */
export const foundOrganizations = Effect.fn("LocalFounding.foundOrganizations")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly stored: ReadonlyArray<LocalOrganization>
}): Effect.fn.Return<void, never, HttpClient.HttpClient> {
  const { origin, cookies, stored } = input
  if (seedPending(stored)) yield* seedLocalPeople(origin).pipe(orSaid)
  const others = pipe(
    stored,
    A.filter((organization) => !isSeeded(organization) && organization.recorded === 0)
  )
  yield* Effect.forEach(others, (organization) => foundStored({ origin, cookies, organization }).pipe(orSaid), {
    concurrency: 1,
    discard: true
  })
})

/**
 * Found the organizations of the local stack that has just started at `origin`. A failure is said on the console,
 * and the app keeps running without the founding.
 *
 * @category programs
 */
export const foundLocalOrganizations = Effect.fnUntraced(
  function* (
    origin: string
  ): Effect.fn.Return<void, CommandFailed, App | FileSystem.FileSystem | HttpClient.HttpClient> {
    yield* awaitSite({ origin })
    const cookies = yield* signInLocalOperator(origin)
    const file = yield* localDatabase(cookies)
    const stored = yield* localOrganizations(file)
    yield* foundOrganizations({ origin, cookies, stored })
  },
  Effect.catch((error) =>
    Console.error(`The stored organizations were not founded, so changes on People are refused. ${error.message}`)
  ),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.withTracerEnabled(false)
)
