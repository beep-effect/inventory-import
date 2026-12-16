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
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { AddPersonOutcome } from "@inventory/access-contract/People/People.payload"
import { AddPersonProblemKind } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AlreadyFounded } from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { Forbidden } from "@inventory/kernel/AccessError"
import type { Role } from "@inventory/kernel/Role"

import type { CommandFailed } from "../../Cli.errors.ts"
import { decoded, exchange, failed, hasSessionCookie, kept, send } from "../Auth/TrialSite.task.ts"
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
const roster = S.Array(Person.pipe(S.annotateKey({ description: "A member read back from the stage" })))

/** Check the exact stored membership ids and roles without relying on People list order. @category predicates */
export const matchesSeedRoster = (input: {
  readonly actual: ReadonlyArray<Pick<StoredPerson, "memberId" | "role">>
  readonly expected: ReadonlyArray<Pick<StoredPerson, "memberId" | "role">>
}): boolean =>
  input.actual.length === input.expected.length &&
  A.every(input.expected, (expected) =>
    A.some(input.actual, (person) => person.memberId === expected.memberId && person.role === expected.role)
  )

type Site = {
  readonly origin: string
  readonly access: O.Option<{ readonly id: SeedSecret; readonly secret: SeedSecret }>
}

const seedAtSite = Effect.fnUntraced(function* (input: {
  readonly site: Site
  readonly operator: SeedOperator
  readonly adminPassword: SeedSecret
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { origin, access } = input.site
  const headers = O.match(access, {
    onNone: () => ({}),
    onSome: ({ id, secret }) => ({
      "CF-Access-Client-Id": Redacted.value(id),
      "CF-Access-Client-Secret": Redacted.value(secret)
    })
  })
  const signIn = Effect.fnUntraced(function* (credentials: {
    readonly email: string
    readonly password: SeedSecret
    readonly what: string
  }): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
    const response = yield* send({
      origin,
      headers,
      what: credentials.what,
      method: "POST",
      path: "/api/auth/sign-in/email",
      status: 200,
      body: { email: credentials.email, password: Redacted.value(credentials.password) }
    })
    const cookies = kept({ held: Cookies.empty, response })
    if (!hasSessionCookie(cookies)) return yield* failed(`${credentials.what} set no session cookie.`)
    return cookies
  })

  const operator = yield* signIn({
    email: Redacted.value(input.operator.email),
    password: input.operator.password,
    what: "Signing in as the seed operator"
  })
  for (const organization of organizations) {
    const what = `Founding ${organization.name}`
    const response = yield* exchange({
      origin,
      headers,
      what,
      cookies: operator,
      method: "POST",
      path: "/api/model/access/admin",
      body: { organizationId: organization.id, idempotencyKey: organization.foundingKey }
    })
    if (response.status === 409) {
      yield* decoded({ response, schema: AlreadyFounded, what })
    } else if (response.status === 201) {
      const receipt = yield* decoded({ response, schema: SeedFoundingReceipt, what })
      if (receipt.organizationId !== organization.id || receipt.memberId !== organization.admin.memberId)
        return yield* failed(`${what} returned a different organization or first admin id.`)
    } else {
      return yield* failed(`${what} was refused (HTTP ${response.status}).`)
    }
  }

  const seedOrganization = Effect.fnUntraced(function* (
    organization: SeedOrganization
  ): Effect.fn.Return<ReadonlyArray<Person>, CommandFailed, HttpClient.HttpClient> {
    const admin = yield* signIn({
      email: organization.admin.email,
      password: input.adminPassword,
      what: `Signing in as ${organization.admin.name} for ${organization.name}`
    })
    const selected = yield* send({
      origin,
      headers,
      cookies: admin,
      method: "POST",
      path: "/api/auth/organization/set-active",
      status: 200,
      body: { organizationId: organization.id },
      what: `Selecting ${organization.name} for ${organization.admin.name}`
    })
    const cookies = kept({ held: admin, response: selected })
    const what = `Reading the People list for ${organization.name}`
    const readPeople = send({ origin, headers, cookies, what, method: "GET", path: peoplePath, status: 200 }).pipe(
      Effect.flatMap((response) => decoded({ response, schema: roster, what }))
    )
    const stored = yield* readPeople
    if (
      !A.some(
        stored,
        (member) => member.memberId === organization.admin.memberId && member.role === organization.admin.role
      )
    )
      return yield* failed(
        `${organization.name} does not list ${organization.admin.name} under the stored first-admin id and role.`
      )

    for (const person of organization.others) {
      const what = `Adding ${person.name} to ${organization.name} as ${person.role}`
      if (!A.some(stored, (member) => member.memberId === person.memberId))
        return yield* failed(`${what} was skipped because the stored membership is absent from the People list.`)
      const response = yield* exchange({
        origin,
        headers,
        cookies,
        what,
        method: "POST",
        path: peoplePath,
        body: { email: person.email, role: person.role }
      })
      if (response.status === 403) {
        const denial = yield* decoded({ response, schema: Forbidden, what })
        return yield* failed(`${what} was refused. ${denial.reason}`)
      }
      if (response.status === 503) return yield* failed(`${what} could not reach the stage's records (HTTP 503).`)
      if (response.status === 202) {
        const { person: recorded } = yield* decoded({ response, schema: ListBehind, what })
        if (recorded.memberId !== person.memberId || recorded.role !== person.role)
          return yield* failed(`${what} recorded a different member id or role.`)
        continue
      }
      if (response.status !== 200) return yield* failed(`${what} was refused (HTTP ${response.status}).`)
      const answer = yield* decoded({ response, schema: AddPersonOutcome, what })
      if (Result.isSuccess(answer)) {
        if (answer.success.memberId !== person.memberId || answer.success.role !== person.role)
          return yield* failed(`${what} returned a different member id or role.`)
        continue
      }
      const problem = answer.failure
      if (AddPersonProblemKind.is.AlreadyMember(problem.kind)) {
        const listed = yield* readPeople.pipe(
          Effect.mapError(() => failed(`${what} could not confirm the existing member's role.`))
        )
        const held = A.findFirst(listed, (member) => member.memberId === person.memberId)
        if (O.exists(held, (member) => member.role === person.role)) continue
        return yield* failed(
          O.match(held, {
            onNone: () =>
              `${what} was refused. The person is already a member under another id or the stored id is absent.`,
            onSome: (member) => `${what} was refused. They are already a member as ${member.role}.`
          })
        )
      }
      return yield* failed(
        AddPersonProblemKind.match(problem.kind, {
          AlreadyMember: () => `${what} was refused because the person is already a member.`,
          NoAccount: () => `${what} was refused because no account has signed up with their address.`,
          RemovedMeanwhile: () =>
            `${what} was refused because the membership was removed while the add was being recorded.`
        })
      )
    }

    const expected = [organization.admin, ...organization.others]
    let actual = yield* readPeople
    for (let attempt = 0; attempt < 5 && !matchesSeedRoster({ expected, actual }); attempt += 1) {
      yield* Effect.sleep("1 second")
      actual = yield* readPeople
    }
    return actual
  })

  const mismatches = []
  for (const organization of organizations) {
    const actual = yield* seedOrganization(organization)
    yield* Console.log(`${organization.name} (${organization.id})`)
    for (const person of actual) yield* Console.log(`  ${person.name} · ${person.role} (${person.memberId})`)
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
