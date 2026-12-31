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
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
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
import { AuthRefusalCode } from "@inventory/access-contract/Session/values/AuthRefusalCode.value"
import { AlreadyFounded } from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { decodedSeededAccounts } from "@inventory/access-host/TestAccounts"
import { Forbidden } from "@inventory/kernel/AccessError"
import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { decoded, exchange, failed, holds, kept, refusalOf, send, signInWithPassword } from "../Auth/TrialSite.task.ts"
import type { SeedOperator, SeedSecret } from "./Seed.schema.ts"
import { SeedFoundingReceipt } from "./Seed.schema.ts"

type StoredPerson = {
  readonly memberId: MemberId
  readonly name: string
  readonly email: string
  readonly role: Role
}

const seedPersonIdentity = {
  memberId: MemberId.pipe(S.annotateKey({ description: "The stored membership id of the seeded person" })),
  name: DisplayName.pipe(S.annotateKey({ description: "The seeded person's name for the report" }))
}

/** What seeding did for a person under their stored membership id. */
const SeedPersonOutcome = S.TaggedUnion({
  Adopted: {
    ...seedPersonIdentity,
    role: Role.pipe(S.annotateKey({ description: "The stored role confirmed by the add or founding" }))
  },
  KeptRole: {
    ...seedPersonIdentity,
    heldRole: Role.pipe(S.annotateKey({ description: "The role the People list showed before seeding" }))
  },
  LeftOut: seedPersonIdentity
}).pipe(
  $I.annotate("SeedPersonOutcome", { description: "What seeding did for a person under their stored membership id." })
)
type SeedPersonOutcome = typeof SeedPersonOutcome.Type

// The member ids in organizations.sql and the sign-in addresses in accounts.sql.
const dana = {
  memberId: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  email: "dana@example-works.test",
  role: "admin"
} as const
const organizations = [
  {
    id: "org_prairie",
    name: "Prairie",
    foundingKey: "e1a33bc4-0e5f-43cf-8ec9-07ba862372b7",
    admin: dana,
    others: [
      {
        memberId: MemberId.make("mem_marcus"),
        name: "Marcus Oyelaran",
        email: "marcus@example-works.test",
        role: "editor"
      },
      { memberId: MemberId.make("mem_priya"), name: "Priya Raman", email: "priya@example-works.test", role: "viewer" }
    ]
  },
  {
    id: "org_northline",
    name: "Northline",
    foundingKey: "f998276a-07c4-4225-93b1-b1b6933ee42e",
    admin: {
      memberId: MemberId.make("mem_elena"),
      name: "Elena Sokolova",
      email: "elena@sample-supply.test",
      role: "admin"
    },
    others: [
      { memberId: MemberId.make("mem_tom"), name: "Tom Becker", email: "tom@sample-supply.test", role: "editor" },
      { ...dana, memberId: MemberId.make("mem_dana_northline"), role: "viewer" }
    ]
  }
] as const

type SeedOrganization = (typeof organizations)[number]

/** The seeded organizations and how many people each has. @category constants */
export const seededOrganizations = A.map(organizations, ({ id, others }) => ({ id, people: others.length + 1 }))

const peoplePath = "/api/v1/people"
const roster = S.Array(Person)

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

/** Find a person by their stored membership id. */
const storedMember = (input: {
  readonly actual: ReadonlyArray<Person>
  readonly memberId: MemberId
}): O.Option<Person> =>
  pipe(
    input.actual,
    A.findFirst((member) => member.memberId === input.memberId)
  )

/** How often a route is asked while a deployment made moments ago does not answer it yet. */
const foundingAsks = 30

/** The routes a site made moments ago answers once it is up: the sign-in's, then the model's founding route. */
const readyRoutes = [
  { path: "/api/auth/ok", ready: (status: number) => status === 200 },
  { path: "/api/model/access/admin", ready: (status: number) => status !== 404 }
] as const

/** How long a new site may take to be ready: the time both routes need for all of their asks when each is answered. */
const readyLimit = "2 minutes"

/** Ask one route until it is ready, keeping in `last` what the site did, for the failure to say. */
const awaitRoute = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly route: (typeof readyRoutes)[number]
  readonly last: Ref.Ref<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { connection, route, last } = input
  const unanswered = `The site did not answer ${route.path}`
  yield* Ref.set(last, `${unanswered}: no request had finished.`)
  for (let remaining = foundingAsks - 1; ; remaining -= 1) {
    const asked = yield* exchange({
      ...connection,
      what: "the last request",
      method: "GET",
      path: route.path
    }).pipe(
      Effect.match({
        onFailure: ({ message }) => ({ ready: false, words: `: ${message}` }),
        onSuccess: ({ status }) => ({ ready: route.ready(status), words: ` (HTTP ${status}).` })
      })
    )
    if (asked.ready) return
    yield* Ref.set(last, `${unanswered}${asked.words}`)
    if (remaining === 0) return yield* failed(`${unanswered}${asked.words}`)
    yield* Effect.sleep("2 seconds")
  }
})

/**
 * Wait for a site made in the same job to answer before signing in: its Workers can answer "not found" for a few
 * seconds after the deploy. Each route is asked every two seconds, thirty times at most.
 *
 * **Details**
 *
 * A request that fails or gets no answer in time counts as one of the asks: on a slow machine the first answer of a
 * development server can take longer than one request waits. The routes share two minutes, which also holds any time a
 * rate limit asks the seed to wait. The failure says what the site did last.
 *
 * @category programs
 */
export const awaitSite = Effect.fnUntraced(function* (
  connection: SiteConnection
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const last = yield* Ref.make("The site did not answer.")
  yield* Effect.forEach(readyRoutes, (route) => awaitRoute({ connection, route, last }), {
    concurrency: 1,
    discard: true
  }).pipe(
    Effect.timeoutOrElse({
      duration: readyLimit,
      orElse: () => Ref.get(last).pipe(Effect.map(failed), Effect.flip)
    })
  )
})

/**
 * Ask the founding route, again every two seconds while it answers "not found": the model Worker of a preview made
 * in the same job takes a few seconds to answer its routes, and the seed runs straight after the deploy.
 */
const askFounding = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly cookies: Cookies.Cookies
  readonly organization: SeedOrganization
  readonly what: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  for (let remaining = foundingAsks - 1; ; remaining -= 1) {
    const response = yield* exchange({
      ...input.connection,
      what: input.what,
      cookies: input.cookies,
      method: "POST",
      path: "/api/model/access/admin",
      body: { organizationId: input.organization.id, idempotencyKey: input.organization.foundingKey }
    })
    if (response.status !== 404 || remaining === 0) return response
    yield* Effect.sleep("2 seconds")
  }
})

/** Open the stored organization or accept its decoded already-founded response. */
const foundOrganization = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly cookies: Cookies.Cookies
  readonly organization: SeedOrganization
}): Effect.fn.Return<boolean, CommandFailed, HttpClient.HttpClient> {
  const { organization } = input
  const what = `Founding ${organization.name}`
  const response = yield* askFounding({ ...input, what })
  if (response.status === 409) {
    yield* decoded({ response, schema: AlreadyFounded, what })
    return false
  }
  if (response.status !== 201) return yield* failed(`${what} was refused (HTTP ${response.status}).`)
  const receipt = yield* decoded({ response, schema: SeedFoundingReceipt, what })
  yield* holds({
    ok: receipt.organizationId === organization.id && receipt.memberId === organization.admin.memberId,
    message: `${what} returned a different organization or first admin id.`
  })
  return true
})

/** Only Better Auth's explicit non-membership refusal means the admin has no link yet. */
const selectedSession = Effect.fnUntraced(function* (input: {
  readonly cookies: Cookies.Cookies
  readonly response: HttpClientResponse.HttpClientResponse
  readonly what: string
}): Effect.fn.Return<O.Option<Cookies.Cookies>, CommandFailed> {
  const { cookies, response, what } = input
  if (response.status === 200) return O.some(kept({ held: cookies, response }))
  if (response.status === 403) {
    const refusal = yield* refusalOf({ response, what })
    if (AuthRefusalCode.is.USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION(refusal.code)) return O.none()
  }
  return yield* failed(`${what} did not return HTTP 200 (got HTTP ${response.status}).`)
})

/** Open the first admin's organization if their account still belongs to it. */
const openOrganization = Effect.fnUntraced(function* (input: {
  readonly acknowledged: boolean
  readonly connection: SiteConnection
  readonly organization: SeedOrganization
  readonly adminPassword: SeedSecret
}): Effect.fn.Return<O.Option<Cookies.Cookies>, CommandFailed, HttpClient.HttpClient> {
  const { connection, organization } = input
  const cookies = yield* signInWithPassword({
    ...connection,
    email: organization.admin.email,
    password: input.adminPassword,
    what: `Signing in as ${organization.admin.name} for ${organization.name}`
  })
  const what = `Selecting ${organization.name} for ${organization.admin.name}`
  // A founding can reach its record before MemberRows links the admin. Retry selection
  // under the same cookie only for an accepted founding, never sign in again for this wait.
  for (let remaining = input.acknowledged ? 5 : 0; ; remaining -= 1) {
    const response = yield* exchange({
      ...connection,
      cookies,
      what,
      method: "POST",
      path: "/api/auth/organization/set-active",
      body: { organizationId: organization.id }
    })
    const session = yield* selectedSession({ cookies, response, what })
    if (O.isSome(session) || remaining === 0) return session
    yield* Effect.sleep("1 second")
  }
})

/** Read and decode the active organization's People list using the signed-in session. */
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
  const held = storedMember({ actual: listed, memberId: person.memberId })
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

// A reserved id can be present before the model links its account. Never adopt a different link.
const hasSeedAccount = (person: Person): boolean =>
  A.some(
    decodedSeededAccounts,
    (account) =>
      O.contains(person.userId, account.userId) &&
      A.some(account.memberships, (row) => row.memberId === person.memberId)
  )

/**
 * Add a stored person at the role the People list held when seeding began. The add changes nothing for the person:
 * it is how a founded organization's record takes them up, so a later role change or removal is not refused.
 */
const addStoredPerson = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly cookies: Cookies.Cookies
  readonly organization: SeedOrganization
  readonly stored: ReadonlyArray<Person>
  readonly readPeople: PeopleRead
  readonly person: StoredPerson
}): Effect.fn.Return<SeedPersonOutcome, CommandFailed, HttpClient.HttpClient> {
  const { organization, person } = input
  const { memberId, name, role } = person
  const identity = { memberId, name }
  const held = storedMember({ actual: input.stored, memberId })
  if (O.isNone(held)) return SeedPersonOutcome.cases.LeftOut.make(identity)
  if (O.isSome(held.value.userId) && !hasSeedAccount(held.value))
    return yield* failed(`The stored membership for ${name} in ${organization.name} belongs to a different account.`)
  const heldRole = held.value.role
  const what = `Adding ${name} to ${organization.name} as ${heldRole}`
  const response = yield* exchange({
    ...input.connection,
    cookies: input.cookies,
    what,
    method: "POST",
    path: peoplePath,
    body: { email: person.email, role: heldRole }
  })
  yield* confirmAddResponse({ ...input, person: { ...person, role: heldRole }, response, what })
  return heldRole === role
    ? SeedPersonOutcome.cases.Adopted.make({ ...identity, role })
    : SeedPersonOutcome.cases.KeptRole.make({ ...identity, heldRole })
})

/** Check whether the final list agrees with one person's seed outcome. */
const agreesWithOutcome = (input: {
  readonly actual: ReadonlyArray<Person>
  readonly outcome: SeedPersonOutcome
}): boolean => {
  const held = storedMember({ actual: input.actual, memberId: input.outcome.memberId })
  const linked = O.filter(held, hasSeedAccount)
  return SeedPersonOutcome.match(input.outcome, {
    Adopted: ({ role }) => linked.pipe(O.exists((member) => member.role === role)),
    KeptRole: () => O.isSome(linked),
    LeftOut: () => O.isNone(held)
  })
}

/** Read the final roster, allowing five one-second retries before reporting a contradiction. */
const waitForRoster = Effect.fnUntraced(function* (input: {
  readonly readPeople: PeopleRead
  readonly organization: SeedOrganization
  readonly outcomes: ReadonlyArray<SeedPersonOutcome>
}): Effect.fn.Return<ReadonlyArray<Person>, CommandFailed, HttpClient.HttpClient> {
  for (let remaining = 5; ; remaining -= 1) {
    const actual = yield* input.readPeople
    const mismatch = pipe(
      input.outcomes,
      A.findFirst((outcome) => !agreesWithOutcome({ actual, outcome }))
    )
    if (O.isNone(mismatch)) return actual
    if (remaining === 0) {
      const { name, memberId } = mismatch.value
      return yield* failed(
        `The People list for ${input.organization.name} contradicts the seed outcome for ${name} (${memberId}).`
      )
    }
    yield* Effect.sleep("1 second")
  }
})

/** Seed and report an organization when its first admin still holds the stored admin membership. */
const seedOrganization = Effect.fnUntraced(function* (input: {
  readonly connection: SiteConnection
  readonly organization: SeedOrganization
  readonly adminPassword: SeedSecret
  readonly acknowledged: boolean
}): Effect.fn.Return<number, CommandFailed, HttpClient.HttpClient> {
  const { organization } = input
  const session = yield* openOrganization(input)
  yield* Console.log(`${organization.name} (${organization.id})`)
  const { memberId, name, role } = organization.admin
  // An accepted founding must produce a usable admin. Do not report an unprojected first
  // membership as a successful seed. A prior founding may have had its admin changed since.
  const leftAsItIs = input.acknowledged
    ? Effect.fail(
        failed(`Founding ${organization.name} was accepted but its first admin is unavailable. Run the seed again.`)
      )
    : Console.log(`  Organization left as it is: ${name} is no longer its admin under the stored id.`).pipe(
        Effect.as(1)
      )
  if (O.isNone(session)) return yield* leftAsItIs

  const cookies = session.value
  const readPeople = readRoster({ ...input, cookies })
  const stored = yield* readPeople
  const isStoredAdmin = storedMember({ actual: stored, memberId }).pipe(
    O.exists((member) => member.role === role && hasSeedAccount(member))
  )
  if (!isStoredAdmin) {
    yield* logRoster(stored)
    return yield* leftAsItIs
  }

  const others = yield* Effect.forEach(
    organization.others,
    (person) => addStoredPerson({ ...input, cookies, stored, readPeople, person }),
    { concurrency: 1 }
  )
  const outcomes = [SeedPersonOutcome.cases.Adopted.make({ memberId, name, role }), ...others]
  const actual = yield* waitForRoster({ readPeople, organization, outcomes })
  yield* logRoster(actual)
  for (const outcome of others) yield* reportOutcome(outcome)
  return A.filter(others, (outcome) => !SeedPersonOutcome.guards.Adopted(outcome)).length
})

/** Say whether every organization and person is as the seed writes them, or how many were left as they were. */
const seedVerdict = (left: number): string =>
  left === 0
    ? "Seeded as written: every organization and person is as the seed has them."
    : `Seeded in part: ${left} left as they were, each named above.`

/** Print an organization's roster in the order the site returned it. */
const logRoster = Effect.fnUntraced(function* (actual: ReadonlyArray<Person>): Effect.fn.Return<void> {
  for (const person of actual) yield* Console.log(`  ${person.name} · ${person.role} (${person.memberId})`)
})

/** Explain why a seeded person's membership was left alone. */
const reportOutcome = SeedPersonOutcome.match({
  Adopted: () => Effect.void,
  KeptRole: ({ name, heldRole }) =>
    Console.log(`  ${name}: kept as ${heldRole} because that was their role when seeding began.`),
  LeftOut: ({ name }) =>
    Console.log(`  ${name}: left out because their stored membership is absent from the People list.`)
})

/** Found all organizations before seeding and reporting their people. */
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
  yield* awaitSite(connection)
  const cookies = yield* signInWithPassword({
    ...connection,
    email: Redacted.value(input.operator.email),
    password: input.operator.password,
    what: "Signing in as the seed operator"
  })
  const founded = yield* Effect.forEach(
    organizations,
    (organization) =>
      foundOrganization({ connection, cookies, organization }).pipe(
        Effect.map((acknowledged) => ({ organization, acknowledged }))
      ),
    { concurrency: 1 }
  )
  const left = yield* Effect.forEach(
    founded,
    (receipt) => seedOrganization({ connection, ...receipt, adminPassword: input.adminPassword }),
    { concurrency: 1 }
  )
  yield* Console.log(seedVerdict(Num.sumAll(left)))
})

/** Run the site part of seeding with isolated cookie jars and fixed-origin requests. @category programs */
export const seedPeople = (
  input: Parameters<typeof seedAtSite>[0]
): Effect.Effect<void, CommandFailed, HttpClient.HttpClient> =>
  seedAtSite(input).pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
    Effect.withTracerEnabled(false)
  )
