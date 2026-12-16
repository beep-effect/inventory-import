/**
 * Found the two stored organizations and adopt their people through ordinary signed-in site requests.
 *
 * decision: 2026-12-15-a-command-seeds-preview-and-staging-after-a-deploy
 * decision: 2026-12-15-the-seed-adds-people-as-each-organizations-first-admin
 * decision: 2026-12-16-an-add-of-a-stored-person-at-another-role-says-already-a-member
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { AddPersonOutcome } from "@inventory/access-contract/People/People.payload"
import { AddPersonProblemKind } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AlreadyFounded } from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { Forbidden } from "@inventory/kernel/AccessError"
import type { Role } from "@inventory/kernel/Role"

import type { CommandFailed } from "../../Cli.errors.ts"
import {
  decoded,
  exchange,
  failed,
  holds,
  selectOrganization,
  send,
  signInWithPassword
} from "../Auth/TrialSite.task.ts"
import { SeedFoundingReceipt, type SeedOperator, type SeedSecret } from "./Seed.schema.ts"

type StoredPerson = {
  readonly memberId: string
  readonly name: string
  readonly email: string
  readonly role: Role
}

// The memberships the seed command checks against accounts.sql and organizations.sql.
const dana = { memberId: "mem_dana", name: "Dana Whitfield", email: "dana@example-works.test", role: "admin" } as const
const organizations = [
  {
    id: "org_prairie",
    name: "Prairie",
    foundingKey: "e1a33bc4-0e5f-43cf-8ec9-07ba862372b7",
    admin: dana,
    others: [
      { memberId: "mem_marcus", name: "Marcus Oyelaran", email: "marcus@example-works.test", role: "editor" },
      { memberId: "mem_priya", name: "Priya Raman", email: "priya@example-works.test", role: "viewer" }
    ]
  },
  {
    id: "org_northline",
    name: "Northline",
    foundingKey: "f998276a-07c4-4225-93b1-b1b6933ee42e",
    admin: { memberId: "mem_elena", name: "Elena Sokolova", email: "elena@sample-supply.test", role: "admin" },
    others: [
      { memberId: "mem_tom", name: "Tom Becker", email: "tom@sample-supply.test", role: "editor" },
      { ...dana, memberId: "mem_dana_northline", role: "viewer" }
    ]
  }
] as const

type SeedOrganization = (typeof organizations)[number]
const peoplePath = "/api/v1/people"
const roster = Person.pipe(S.annotateKey({ description: "A member read back from the stage" }), S.Array)

/** Check the exact stored membership ids and roles without relying on People list order. @category predicates */
export const matchesSeedRoster = (input: {
  readonly actual: ReadonlyArray<Pick<StoredPerson, "memberId" | "role">>
  readonly expected: ReadonlyArray<Pick<StoredPerson, "memberId" | "role">>
}): boolean =>
  input.actual.length === input.expected.length &&
  A.every(input.expected, (expected) => A.some(input.actual, (actual) => sameMembership({ actual, expected })))

type Site = {
  readonly origin: string
  readonly access: O.Option<{ readonly id: SeedSecret; readonly secret: SeedSecret }>
}

type SiteConnection = Pick<Parameters<typeof send>[0], "origin" | "headers">
type PeopleRead = Effect.Effect<ReadonlyArray<Person>, CommandFailed, HttpClient.HttpClient>

/** Compare the two fields that identify a stored membership and its standing. */
const sameMembership = (input: {
  readonly actual: Pick<StoredPerson, "memberId" | "role">
  readonly expected: Pick<StoredPerson, "memberId" | "role">
}): boolean => input.actual.memberId === input.expected.memberId && input.actual.role === input.expected.role

/** Open the stored organization or accept its decoded already-founded response. */
const foundOrganization = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly cookies: Cookies.Cookies
  readonly organization: SeedOrganization
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { organization } = input
  const what = `Founding ${organization.name}`
  const response = yield* exchange({
    ...input.connection,
    what,
    cookies: input.cookies,
    method: "POST",
    path: "/api/model/access/admin",
    body: { organizationId: organization.id, idempotencyKey: organization.foundingKey }
  })
  if (response.status === 409) {
    yield* decoded({ response, schema: AlreadyFounded, what })
    return
  }
  if (response.status !== 201) return yield* failed(`${what} was refused (HTTP ${response.status}).`)
  const receipt = yield* decoded({ response, schema: SeedFoundingReceipt, what })
  yield* holds({
    ok: receipt.organizationId === organization.id && receipt.memberId === organization.admin.memberId,
    message: `${what} returned a different organization or first admin id.`
  })
})

/** Sign in as the first admin and select their stored organization. */
const openOrganization = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly organization: SeedOrganization
  readonly adminPassword: SeedSecret
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const { connection, organization } = input
  const cookies = yield* signInWithPassword({
    ...connection,
    email: organization.admin.email,
    password: input.adminPassword,
    what: `Signing in as ${organization.admin.name} for ${organization.name}`
  })
  return yield* selectOrganization({
    ...connection,
    cookies,
    organizationId: organization.id,
    what: `Selecting ${organization.name} for ${organization.admin.name}`
  })
})

/** Read and decode the active organization's People list using its admin session. */
const readRoster = (input: {
  readonly connection: SiteConnection
  readonly cookies: Cookies.Cookies
  readonly organization: SeedOrganization
}): PeopleRead => {
  const what = `Reading the People list for ${input.organization.name}`
  return send({ ...input.connection, cookies: input.cookies, what, method: "GET", path: peoplePath, status: 200 }).pipe(
    Effect.flatMap((response) => decoded({ response, schema: roster, what }))
  )
}

/** Confirm an already-member response against the first listed row with the stored id. */
const confirmExistingMember = Effect.fnUntraced(function* (input: {
  readonly readPeople: PeopleRead
  readonly person: StoredPerson
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { person, what } = input
  const listed = yield* input.readPeople.pipe(
    Effect.mapError(() => failed(`${what} could not confirm the existing member's role.`))
  )
  const held = A.findFirst(listed, (member) => member.memberId === person.memberId)
  if (held.pipe(O.exists((member) => member.role === person.role))) return
  const message = held.pipe(
    O.match({
      onNone: () => `${what} was refused. The person is already a member under another id or the stored id is absent.`,
      onSome: (member) => `${what} was refused. They are already a member as ${member.role}.`
    })
  )
  return yield* failed(message)
})

/** Interpret the decoded add result and reread the roster for an already-member refusal. */
const confirmAddOutcome = Effect.fnUntraced(function* (input: {
  readonly answer: AddPersonOutcome
  readonly readPeople: PeopleRead
  readonly person: StoredPerson
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { answer, person, what } = input
  if (Result.isSuccess(answer))
    return yield* holds({
      ok: sameMembership({ actual: answer.success, expected: person }),
      message: `${what} returned a different member id or role.`
    })
  if (AddPersonProblemKind.is.AlreadyMember(answer.failure.kind)) return yield* confirmExistingMember(input)
  const message = AddPersonProblemKind.match(answer.failure.kind, {
    AlreadyMember: () => `${what} was refused because the person is already a member.`,
    NoAccount: () => `${what} was refused because no account has signed up with their address.`,
    RemovedMeanwhile: () => `${what} was refused because the membership was removed while the add was being recorded.`
  })
  return yield* failed(message)
})

/** Keep the specific unavailable-stage diagnostic for HTTP 503. */
const addRefusal = (input: { readonly status: number; readonly what: string }): CommandFailed =>
  failed(
    input.status === 503
      ? `${input.what} could not reach the stage's records (HTTP 503).`
      : `${input.what} was refused (HTTP ${input.status}).`
  )

/** Decode the add response according to its HTTP status and confirm the stored membership. */
const confirmAddResponse = Effect.fnUntraced(function* (input: {
  readonly response: HttpClientResponse.HttpClientResponse
  readonly readPeople: PeopleRead
  readonly person: StoredPerson
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { response, person, what } = input
  if (response.status === 403) {
    const denial = yield* decoded({ response, schema: Forbidden, what })
    return yield* failed(`${what} was refused. ${denial.reason}`)
  }
  if (response.status === 202) {
    const { person: recorded } = yield* decoded({ response, schema: ListBehind, what })
    return yield* holds({
      ok: sameMembership({ actual: recorded, expected: person }),
      message: `${what} recorded a different member id or role.`
    })
  }
  if (response.status !== 200) return yield* addRefusal({ status: response.status, what })
  const answer = yield* decoded({ response, schema: AddPersonOutcome, what })
  return yield* confirmAddOutcome({ ...input, answer })
})

/** Add a person only when the initial People list contains their stored membership id. */
const addStoredPerson = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly cookies: Cookies.Cookies
  readonly organization: SeedOrganization
  readonly stored: ReadonlyArray<Person>
  readonly readPeople: PeopleRead
  readonly person: StoredPerson
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { organization, person } = input
  const what = `Adding ${person.name} to ${organization.name} as ${person.role}`
  yield* holds({
    ok: A.some(input.stored, (member) => member.memberId === person.memberId),
    message: `${what} was skipped because the stored membership is absent from the People list.`
  })
  const response = yield* exchange({
    ...input.connection,
    cookies: input.cookies,
    what,
    method: "POST",
    path: peoplePath,
    body: { email: person.email, role: person.role }
  })
  yield* confirmAddResponse({ ...input, response, what })
})

/** Read the final roster, waiting up to five one-second intervals for the expected memberships. */
const waitForRoster = Effect.fnUntraced(function* (input: {
  readonly readPeople: PeopleRead
  readonly expected: ReadonlyArray<StoredPerson>
}): Effect.fn.Return<ReadonlyArray<Person>, CommandFailed, HttpClient.HttpClient> {
  const { readPeople, expected } = input
  let actual = yield* readPeople
  for (let attempt = 0; attempt < 5 && !matchesSeedRoster({ expected, actual }); attempt += 1) {
    yield* Effect.sleep("1 second")
    actual = yield* readPeople
  }
  return actual
})

/** Adopt the stored people as first admin and return the last roster read. */
const seedOrganization = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly organization: SeedOrganization
  readonly adminPassword: SeedSecret
}): Effect.fn.Return<ReadonlyArray<Person>, CommandFailed, HttpClient.HttpClient> {
  const { organization } = input
  const cookies = yield* openOrganization(input)
  const readPeople = readRoster({ ...input, cookies })
  const stored = yield* readPeople
  yield* holds({
    ok: A.some(stored, (member) => sameMembership({ actual: member, expected: organization.admin })),
    message: `${organization.name} does not list ${organization.admin.name} under the stored first-admin id and role.`
  })
  for (const person of organization.others) {
    yield* addStoredPerson({ ...input, cookies, stored, readPeople, person })
  }
  return yield* waitForRoster({ readPeople, expected: [organization.admin, ...organization.others] })
})

/** Print an organization's roster in the order the site returned it. */
const logRoster = Effect.fnUntraced(function* (input: {
  readonly organization: SeedOrganization
  readonly actual: ReadonlyArray<Person>
}): Effect.fn.Return<void> {
  yield* Console.log(`${input.organization.name} (${input.organization.id})`)
  for (const person of input.actual) yield* Console.log(`  ${person.name} · ${person.role} (${person.memberId})`)
})

/** Found all organizations before adopting their people and reporting roster mismatches. */
const seedAtSite = Effect.fnUntraced(function* (input: {
  readonly site: Site
  readonly operator: SeedOperator
  readonly adminPassword: SeedSecret
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const headers = input.site.access.pipe(
    O.match({
      onNone: () => ({}),
      onSome: ({ id, secret }) => ({
        "CF-Access-Client-Id": Redacted.value(id),
        "CF-Access-Client-Secret": Redacted.value(secret)
      })
    })
  )
  const connection = { origin: input.site.origin, headers }
  const cookies = yield* signInWithPassword({
    ...connection,
    email: Redacted.value(input.operator.email),
    password: input.operator.password,
    what: "Signing in as the seed operator"
  })
  yield* Effect.forEach(organizations, (organization) => foundOrganization({ connection, cookies, organization }), {
    concurrency: 1,
    discard: true
  })

  const mismatches = []
  for (const organization of organizations) {
    const actual = yield* seedOrganization({ connection, organization, adminPassword: input.adminPassword })
    yield* logRoster({ organization, actual })
    if (!matchesSeedRoster({ expected: [organization.admin, ...organization.others], actual }))
      mismatches.push(organization.name)
  }
  if (A.isReadonlyArrayNonEmpty(mismatches))
    return yield* failed(
      `The People list did not match the three stored memberships and roles for ${A.join(mismatches, " and ")}.`
    )
})

/** Run the site part of seeding with isolated cookie jars and fixed-origin requests. @category programs */
export const seedPeople = (
  input: Parameters<typeof seedAtSite>[0]
): Effect.Effect<void, CommandFailed, HttpClient.HttpClient> =>
  seedAtSite(input).pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
    Effect.withTracerEnabled(false)
  )
