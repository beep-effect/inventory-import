/**
 * Public deployment validation and the seed's signed-in flow over a stub HTTP client.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { JsonValue, UnknownValue } from "@beep/schema/Wire"

import { AddPersonOutcome } from "@inventory/access-contract/People/People.payload"
import { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AuthRefusalCode } from "@inventory/access-contract/Session/values/AuthRefusalCode.value"

import { CommandFailed } from "../src/Cli.errors.ts"
import { readSeedDeployment } from "../src/commands/Seeds/Seed.command.ts"
import type { SeedDeployment } from "../src/commands/Seeds/Seed.schema.ts"
import { SeedOperator } from "../src/commands/Seeds/Seed.schema.ts"
import { seedPeople } from "../src/commands/Seeds/SeedPeople.task.ts"

const origin = "https://inventory-website-pr-2021-example.example.workers.dev"
const deployment = {
  stage: "pr-2021",
  url: origin,
  seedSiteWorker: "inventory-website-pr-2021-example",
  seedRosterId: "297d28a4-f5cd-46bf-a531-1b87c3658064",
  seedAuthStore: "D1"
} satisfies SeedDeployment.Encoded

it.effect(
  "reads the requested deployment and refuses wrong stages, origins and Worker names",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed | S.SchemaError> {
    const text = yield* JsonValue.FromJson.encodeEffect(deployment)
    const resolved = yield* readSeedDeployment({ stage: "pr-2021", text: `[12:00:00.000] INFO: State read\n${text}` })
    expect(resolved.url.origin).toBe(origin)
    const wrongStage = yield* readSeedDeployment({ stage: "prod", text }).pipe(Effect.result)
    assertFailure(
      wrongStage,
      CommandFailed.make({ message: "Use --stage staging or --stage pr-N for a numbered preview." })
    )
    for (const change of [
      { stage: "pr-2022" },
      { url: "https://example.org/" },
      { url: "https://another-site.example.workers.dev/" },
      { url: `${origin}/other` },
      { seedSiteWorker: "inventory-website-pr-2022-example" }
    ]) {
      const text = yield* JsonValue.FromJson.encodeEffect({ ...deployment, ...change })
      const refused = yield* readSeedDeployment({ stage: "pr-2021", text }).pipe(Effect.result)
      assertFailure(
        refused,
        CommandFailed.make({
          message: "The deployment file must contain the public output of the requested Alchemy stage."
        })
      )
    }
  })
)

const dana = {
  memberId: "mem_dana",
  userId: "usr_dana",
  name: "Dana Whitfield",
  role: "admin",
  email: null,
  joinedAt: null
} as const
const marcus = {
  memberId: "mem_marcus",
  userId: "usr_marcus",
  name: "Marcus Oyelaran",
  role: "editor",
  email: null,
  joinedAt: null
} as const
const priya = {
  memberId: "mem_priya",
  userId: "usr_priya",
  name: "Priya Raman",
  role: "viewer",
  email: null,
  joinedAt: null
} as const
const elena = {
  memberId: "mem_elena",
  userId: "usr_elena",
  name: "Elena Sokolova",
  role: "admin",
  email: null,
  joinedAt: null
} as const
const tom = {
  memberId: "mem_tom",
  userId: "usr_tom",
  name: "Tom Becker",
  role: "editor",
  email: null,
  joinedAt: null
} as const
const danaNorth = { ...dana, memberId: "mem_dana_northline", role: "viewer" } as const

const prairieRoster = [dana, marcus, priya]
const northlineRoster = [elena, tom, danaNorth]

const operator = SeedOperator.decodeEffect({
  email: "operator@example.invalid",
  password: "stub-operator-password"
}).pipe(Effect.orDie)
const adminPassword = Redacted.make("stub-admin-password")
const access = O.some({ id: Redacted.make("stub-access-id"), secret: Redacted.make("stub-access-secret") })
const auth = "/api/auth/sign-in/email"
const select = "/api/auth/organization/set-active"
const found = "/api/model/access/admin"
const people = "/api/v1/people"
const prairieKey = "e1a33bc4-0e5f-43cf-8ec9-07ba862372b7"
const northlineKey = "f998276a-07c4-4225-93b1-b1b6933ee42e"
/** Name the session cookie an actor should send. */
const held = (actor: string) => `better-auth.session_token=${actor}`
/** Start a session under the actor's own cookie. */
const session = (actor: string) => Response.json({}, { headers: { "set-cookie": `${held(actor)}; Path=/` } })
/** Encode the successful add reply for a listed membership. */
const success = (person: Person.Encoded) =>
  Person.decodeEffect(person).pipe(
    Effect.map(Result.succeed),
    Effect.flatMap(S.encodeEffect(AddPersonOutcome)),
    Effect.map((body) => Response.json(body)),
    Effect.orDie
  )
/** Encode the refusal a rerun receives when the organization is already founded. */
// The wire body as the site sends it: a fresh answer each time, since a response is read once.
const conflict = Effect.sync(() => Response.json({ _tag: "AlreadyFounded" }, { status: 409 }))
/** Encode an add refusal that asks the CLI to confirm the listed member. */
const alreadyMember = S.encodeEffect(AddPersonOutcome)(
  Result.fail(
    AddPersonProblem.make({
      kind: "AlreadyMember",
      problem: Redacted.make("Already a member."),
      todo: "Check their role."
    })
  )
).pipe(
  Effect.map((body) => Response.json(body)),
  Effect.orDie
)

type Reply = Response | Effect.Effect<Response, HttpClientError.HttpClientError>
type Call = {
  readonly path: string
  readonly response: Reply
  readonly cookie: O.Option<string>
  readonly body: O.Option<unknown>
}
/** Expect a POST with the given body and actor session. */
const post = (
  call: Omit<Call, "cookie" | "body"> & { readonly actor: O.Option<string>; readonly payload: unknown }
): Call => ({ path: call.path, response: call.response, cookie: O.map(call.actor, held), body: O.some(call.payload) })
/** Expect a People list read under the given actor's session. */
const get = (call: { readonly actor: string; readonly roster: ReadonlyArray<Person.Encoded> }): Call => ({
  path: people,
  response: Effect.sync(() => Response.json(call.roster)),
  cookie: O.some(held(call.actor)),
  body: O.none()
})

/** Run the seed flow against a strict list of HTTP exchanges and capture its printed report. */
const scenario = (calls: ReadonlyArray<Call>) => {
  const pending = [...calls]
  const client = HttpClient.make((request) => {
    const call = O.getOrThrow(O.fromUndefinedOr(pending.shift()))
    expect(request.url).toBe(`${origin}${call.path}`)
    expect(request.headers.origin).toBe(origin)
    expect(request.headers["cf-access-client-id"]).toBe("stub-access-id")
    expect(request.headers["cf-access-client-secret"]).toBe("stub-access-secret")
    expect(O.fromUndefinedOr(request.headers.cookie)).toEqual(call.cookie)
    expect(request.method).toBe(O.isSome(call.body) ? "POST" : "GET")
    const body =
      request.body instanceof HttpBody.Uint8Array
        ? UnknownValue.FromJson.decodeUnknownOption(new TextDecoder().decode(request.body.body))
        : O.none()
    expect(body).toEqual(call.body)
    const response = call.response instanceof Response ? Effect.succeed(call.response) : call.response
    return response.pipe(Effect.map((reply) => HttpClientResponse.fromWeb(request, reply)))
  })
  return operator.pipe(
    Effect.flatMap((operator) => seedPeople({ site: { origin, access }, operator, adminPassword })),
    Effect.provideService(HttpClient.HttpClient, client),
    Effect.andThen(TestConsole.logLines),
    Effect.provideServiceEffect(Console.Console, TestConsole.make),
    Effect.ensuring(Effect.sync(() => expect(pending).toHaveLength(0)))
  )
}

/** Expect a password sign-in and return the new session cookie. */
const login = (input: { readonly actor: string; readonly email: string; readonly password: string }): Call =>
  post({
    path: auth,
    response: session(input.actor),
    actor: O.none(),
    payload: { email: input.email, password: input.password }
  })

/** Expect a GET the seed sends, with no session, to see whether a new site answers. */
const probe = ({ path, status }: { readonly path: string; readonly status: number }): Call => ({
  path,
  response: Effect.sync(() => new Response(null, { status })),
  cookie: O.none(),
  body: O.none()
})
const siteUp: ReadonlyArray<Call> = [probe({ path: "/api/auth/ok", status: 200 }), probe({ path: found, status: 405 })]

/** Expect the operator to found both organizations before opening either one, once the site answers. */
const foundings = (prairie: Reply): ReadonlyArray<Call> => [
  ...siteUp,
  login({ actor: "operator", email: "operator@example.invalid", password: "stub-operator-password" }),
  post({
    path: found,
    response: prairie,
    actor: O.some("operator"),
    payload: { organizationId: "org_prairie", idempotencyKey: prairieKey }
  }),
  post({
    path: found,
    response: conflict,
    actor: O.some("operator"),
    payload: { organizationId: "org_northline", idempotencyKey: northlineKey }
  })
]

const prairieAdmin = { actor: "dana", email: "dana@example-works.test", organizationId: "org_prairie" }
const northlineAdmin = { actor: "elena", email: "elena@sample-supply.test", organizationId: "org_northline" }

/** Expect the first admin to sign in and select their organization. */
const open = ({
  actor,
  email,
  organizationId,
  response = Response.json({})
}: {
  readonly actor: string
  readonly email: string
  readonly organizationId: string
  readonly response?: Response
}): ReadonlyArray<Call> => [
  login({ actor, email, password: "stub-admin-password" }),
  post({ path: select, response, actor: O.some(actor), payload: { organizationId } })
]

/** Expect a People add for the given email and role. */
const add = (input: {
  readonly actor: string
  readonly email: string
  readonly role: Person.Encoded["role"]
  readonly response: Reply
}): Call =>
  post({
    path: people,
    response: input.response,
    actor: O.some(input.actor),
    payload: { email: input.email, role: input.role }
  })

/** Expect Prairie's initial roster read after Dana selects it. */
const openPrairie = (roster: ReadonlyArray<Person.Encoded>): ReadonlyArray<Call> => [
  ...open(prairieAdmin),
  get({ actor: prairieAdmin.actor, roster })
]

const addPriya = add({
  actor: prairieAdmin.actor,
  email: "priya@example-works.test",
  role: priya.role,
  response: success(priya)
})
const addMarcus = add({
  actor: prairieAdmin.actor,
  email: "marcus@example-works.test",
  role: marcus.role,
  response: success(marcus)
})

const listBehind = Person.decodeEffect(tom).pipe(
  Effect.map((person) => ListBehind.make({ person, reason: "Tom was added. The list will catch up." })),
  Effect.flatMap(ListBehind.JsonValue.encodeEffect),
  Effect.map((body) => Response.json(body, { status: 202 })),
  Effect.orDie
)

/** Expect both Northline adds and the read-back, including an unrelated membership. */
const seedNorthline = (): ReadonlyArray<Call> => [
  ...open(northlineAdmin),
  get({ actor: northlineAdmin.actor, roster: northlineRoster }),
  add({ actor: northlineAdmin.actor, email: "tom@sample-supply.test", role: tom.role, response: listBehind }),
  add({ actor: northlineAdmin.actor, email: prairieAdmin.email, role: danaNorth.role, response: success(danaNorth) }),
  get({ actor: northlineAdmin.actor, roster: [...northlineRoster, { ...priya, memberId: "mem_other" }] })
]

it.effect(
  "accepts new and already-founded organizations and confirms the stored roles of adopted members",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    for (const prairie of [
      Response.json({ organizationId: "org_prairie", memberId: "mem_dana" }, { status: 201 }),
      conflict
    ]) {
      yield* scenario([
        ...foundings(prairie),
        ...openPrairie(prairieRoster),
        { ...addMarcus, response: alreadyMember },
        get({ actor: prairieAdmin.actor, roster: prairieRoster }),
        addPriya,
        get({ actor: prairieAdmin.actor, roster: [priya, dana, marcus] }),
        ...seedNorthline()
      ])
    }
  })
)

/** Advance the test clock while the seed waits for the People list to catch up. */
const withRosterRetries = <Value, Failure>(effect: Effect.Effect<Value, Failure>) =>
  Effect.raceFirst(effect, TestClock.adjust("1 second").pipe(Effect.andThen(Effect.yieldNow), Effect.forever))

const withoutMarcus = [dana, priya]
const priyaEditor = { ...priya, role: "editor" } as const
const withPriyaEditor = [dana, marcus, priyaEditor]
// A kept person is still added, at the role she holds, so the organization's record takes her up.
const addPriyaEditor = add({
  actor: prairieAdmin.actor,
  email: "priya@example-works.test",
  role: priyaEditor.role,
  response: success(priyaEditor)
})

it.effect(
  "leaves Marcus out on a rerun when his stored membership was removed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    const lines = yield* scenario([
      ...foundings(conflict),
      ...openPrairie(withoutMarcus),
      addPriya,
      get({ actor: prairieAdmin.actor, roster: withoutMarcus }),
      ...seedNorthline()
    ])
    expect(A.take(lines, 5)).toEqual([
      "Prairie (org_prairie)",
      "  Dana Whitfield · admin (mem_dana)",
      "  Priya Raman · viewer (mem_priya)",
      "  Marcus Oyelaran: left out because their stored membership is absent from the People list.",
      "Northline (org_northline)"
    ])
  })
)

it.effect(
  "keeps Priya as editor on a rerun when her stored membership has that role",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    const lines = yield* scenario([
      ...foundings(conflict),
      ...openPrairie(withPriyaEditor),
      addMarcus,
      addPriyaEditor,
      get({ actor: prairieAdmin.actor, roster: withPriyaEditor }),
      ...seedNorthline()
    ])
    expect(A.take(lines, 6)).toEqual([
      "Prairie (org_prairie)",
      "  Dana Whitfield · admin (mem_dana)",
      "  Marcus Oyelaran · editor (mem_marcus)",
      "  Priya Raman · editor (mem_priya)",
      "  Priya Raman: kept as editor because that was their role when seeding began.",
      "Northline (org_northline)"
    ])
    expect(A.last(lines)).toEqual(O.some("Seeded in part: 1 left as they were, each named above."))
  })
)

const leftAsItIs = "  Organization left as it is: Dana Whitfield is no longer its admin under the stored id."

it.effect(
  "leaves Prairie as it is and still seeds Northline when Dana loses her Prairie admin role",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    const demoted = { ...dana, role: "viewer" } as const
    const lines = yield* scenario([
      ...foundings(conflict),
      ...openPrairie([demoted, marcus, priya]),
      ...seedNorthline()
    ])
    expect(lines).toContain("  Dana Whitfield · viewer (mem_dana)")
    expect(lines).toContain(leftAsItIs)
    expect(lines).toContain("  Tom Becker · editor (mem_tom)")
  })
)

const notYetLinked = () =>
  Response.json(
    {
      code: AuthRefusalCode.Enum.USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION,
      message: "User is not a member of the organization"
    },
    { status: 403 }
  )
it.effect(
  "retries organization selection with the same session while the accepted founding reaches the roster",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    const accepted = Response.json({ organizationId: "org_prairie", memberId: "mem_dana" }, { status: 201 })
    yield* scenario([
      ...foundings(accepted),
      ...open({ ...prairieAdmin, response: notYetLinked() }),
      ...A.drop(openPrairie(prairieRoster), 1),
      addMarcus,
      addPriya,
      get({ actor: prairieAdmin.actor, roster: prairieRoster }),
      ...seedNorthline()
    ]).pipe(withRosterRetries)
  })
)

it.effect(
  "leaves Prairie as it is when Better Auth confirms Dana is no longer a member",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    const response = notYetLinked()
    const lines = yield* scenario([...foundings(conflict), ...open({ ...prairieAdmin, response }), ...seedNorthline()])
    expect(A.take(lines, 3)).toEqual(["Prairie (org_prairie)", leftAsItIs, "Northline (org_northline)"])
  })
)

it.effect(
  "retries a list that is behind and accepts a kept membership under its stored id",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    const lines = yield* scenario([
      ...foundings(conflict),
      ...openPrairie(withPriyaEditor),
      addMarcus,
      addPriyaEditor,
      get({ actor: prairieAdmin.actor, roster: [dana, priyaEditor] }),
      get({ actor: prairieAdmin.actor, roster: prairieRoster }),
      ...seedNorthline()
    ]).pipe(withRosterRetries)
    expect(lines).toContain("  Priya Raman: kept as editor because that was their role when seeding began.")
  })
)

// A deployment made moments ago: its model Worker does not answer the founding route yet.
const notFoundYet: Reply = Effect.sync(() => new Response(null, { status: 404 }))

it.effect(
  "asks again while a new deployment's founding route answers not found",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    const lines = yield* scenario([
      ...A.flatMap(foundings(conflict), (call) =>
        call.path === found ? [{ ...call, response: notFoundYet }, { ...call, response: notFoundYet }, call] : [call]
      ),
      ...openPrairie(prairieRoster),
      { ...addMarcus, response: alreadyMember },
      get({ actor: prairieAdmin.actor, roster: prairieRoster }),
      addPriya,
      get({ actor: prairieAdmin.actor, roster: [priya, dana, marcus] }),
      ...seedNorthline()
    ]).pipe(withRosterRetries)
    expect(lines).toContain("Prairie (org_prairie)")
  })
)

/** Run the whole seed on a site already founded, after the given requests of the wait for it. */
const seededAfter = (waiting: ReadonlyArray<Call>) =>
  scenario([
    ...waiting,
    ...conflict.pipe(foundings, A.drop(siteUp.length)),
    ...openPrairie(prairieRoster),
    { ...addMarcus, response: alreadyMember },
    get({ actor: prairieAdmin.actor, roster: prairieRoster }),
    addPriya,
    get({ actor: prairieAdmin.actor, roster: [priya, dana, marcus] }),
    ...seedNorthline()
  ]).pipe(withRosterRetries)

/** Expect the sign-in's ready route to be asked, and never answer it. */
const unanswered: Call = { ...probe({ path: "/api/auth/ok", status: 200 }), response: Effect.never }

/** Expect the sign-in's ready route to be asked, and refuse the connection. */
const unreachable: Call = {
  ...unanswered,
  response: Effect.fail(
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({ request: HttpClientRequest.get(origin) })
    })
  )
}

it.effect(
  "waits before signing in while a new site answers not found",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    // Sign-in's route answers on the third ask, the founding route on its second.
    const lines = yield* seededAfter([
      probe({ path: "/api/auth/ok", status: 404 }),
      probe({ path: "/api/auth/ok", status: 404 }),
      probe({ path: "/api/auth/ok", status: 200 }),
      probe({ path: found, status: 404 }),
      probe({ path: found, status: 405 })
    ])
    expect(lines).toContain("Prairie (org_prairie)")
  })
)

it.effect(
  "asks again after a first request that is too slow or cannot connect",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    for (const first of [unanswered, unreachable]) {
      const lines = yield* seededAfter([first, ...siteUp])
      expect(lines).toContain("Prairie (org_prairie)")
    }
  })
)

it.effect(
  "stops waiting after two minutes, both routes together, and says what it last saw",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    // A request waits thirty seconds and the next follows two later, so the limit ends the fourth.
    for (const { calls, path } of [
      { calls: A.replicate(unanswered, 4), path: "/api/auth/ok" },
      {
        calls: [unanswered, ...A.take(siteUp, 1), ...A.replicate({ ...unanswered, path: found }, 3)],
        path: found
      }
    ]) {
      const started = yield* Clock.currentTimeMillis
      const refused = yield* scenario(calls).pipe(withRosterRetries, Effect.result)
      assertFailure(
        refused,
        CommandFailed.make({ message: `The site did not answer ${path}: the last request could not be completed.` })
      )
      const ended = yield* Clock.currentTimeMillis
      expect(ended - started).toBe(120_000)
    }
  })
)

it.effect(
  "says which route a new site never answered",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const refused = yield* scenario(A.replicate(probe({ path: "/api/auth/ok", status: 404 }), 30)).pipe(
      withRosterRetries,
      Effect.result
    )
    assertFailure(refused, CommandFailed.make({ message: "The site did not answer /api/auth/ok (HTTP 404)." }))
  })
)

it.effect(
  "says the founding was refused when the route still answers not found after thirty asks",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const refused = yield* scenario(
      conflict.pipe(
        foundings,
        A.take(4),
        A.flatMap((call) =>
          call.path === found && O.isSome(call.body) ? A.replicate({ ...call, response: notFoundYet }, 30) : [call]
        )
      )
    ).pipe(withRosterRetries, Effect.result)
    assertFailure(refused, CommandFailed.make({ message: "Founding Prairie was refused (HTTP 404)." }))
  })
)

it.effect(
  "names the person and organization when the final list contradicts an outcome after five retries",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const refused = yield* scenario([
      ...foundings(conflict),
      ...openPrairie(withoutMarcus),
      addPriya,
      ...A.replicate(get({ actor: prairieAdmin.actor, roster: prairieRoster }), 6)
    ]).pipe(withRosterRetries, Effect.result)
    assertFailure(
      refused,
      CommandFailed.make({
        message: "The People list for Prairie contradicts the seed outcome for Marcus Oyelaran (mem_marcus)."
      })
    )
  })
)

it.effect(
  "refuses a generic founding conflict and an add whose already-member reply contradicts the initial role",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const generic = A.take(foundings(Response.json({}, { status: 409 })), 4)
    const refused = yield* scenario(generic).pipe(Effect.result)
    assertFailure(refused, CommandFailed.make({ message: "Founding Prairie returned an unexpected body." }))

    const wrongRole = yield* scenario([
      ...foundings(conflict),
      ...openPrairie(prairieRoster),
      { ...addMarcus, response: alreadyMember },
      get({ actor: prairieAdmin.actor, roster: [dana, { ...marcus, role: "viewer" }, priya] })
    ]).pipe(Effect.result)
    assertFailure(
      wrongRole,
      CommandFailed.make({
        message: "Adding Marcus Oyelaran to Prairie as editor was refused. They are already a member as viewer."
      })
    )
  })
)

it.effect(
  "stops when an accepted founding has not linked its first admin",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const accepted = Response.json({ organizationId: "org_prairie", memberId: "mem_dana" }, { status: 201 })
    const refused = yield* scenario([
      ...foundings(accepted),
      ...openPrairie([{ ...dana, userId: null }, marcus, priya])
    ]).pipe(Effect.result)
    assertFailure(
      refused,
      CommandFailed.make({
        message: "Founding Prairie was accepted but its first admin is unavailable. Run the seed again."
      })
    )
  })
)

it.effect(
  "refuses a substituted account before making any add",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const refused = yield* scenario([
      ...foundings(conflict),
      ...openPrairie([dana, { ...marcus, userId: "usr_other" }, priya])
    ]).pipe(Effect.result)
    assertFailure(
      refused,
      CommandFailed.make({
        message: "The stored membership for Marcus Oyelaran in Prairie belongs to a different account."
      })
    )
  })
)

it.effect(
  "refuses success if the add left the reserved id unlinked",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const pending = [dana, { ...marcus, userId: null }, priya]
    const refused = yield* scenario([
      ...foundings(conflict),
      ...openPrairie(pending),
      addMarcus,
      addPriya,
      ...A.replicate(get({ actor: prairieAdmin.actor, roster: pending }), 6)
    ]).pipe(withRosterRetries, Effect.result)
    assertFailure(
      refused,
      CommandFailed.make({
        message: "The People list for Prairie contradicts the seed outcome for Marcus Oyelaran (mem_marcus)."
      })
    )
  })
)
