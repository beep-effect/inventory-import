/**
 * Public deployment validation and the seed's signed-in flow over a stub HTTP client.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { JsonValue, UnknownValue } from "@beep/schema/Wire"

import { CommandFailed } from "../src/Cli.errors.ts"
import { readSeedDeployment } from "../src/commands/Seeds/Seed.command.ts"
import type { SeedDeployment } from "../src/commands/Seeds/Seed.schema.ts"
import { SeedOperator } from "../src/commands/Seeds/Seed.schema.ts"
import { matchesSeedRoster, seedPeople } from "../src/commands/Seeds/SeedPeople.task.ts"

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

const dana = { memberId: "mem_dana", name: "Dana Whitfield", role: "admin", email: null, joinedAt: null } as const
const marcus = { memberId: "mem_marcus", name: "Marcus Oyelaran", role: "editor", email: null, joinedAt: null } as const
const priya = { memberId: "mem_priya", name: "Priya Raman", role: "viewer", email: null, joinedAt: null } as const
const elena = { memberId: "mem_elena", name: "Elena Sokolova", role: "admin", email: null, joinedAt: null } as const
const tom = { memberId: "mem_tom", name: "Tom Becker", role: "editor", email: null, joinedAt: null } as const
const danaNorth = { ...dana, memberId: "mem_dana_northline", role: "viewer" } as const

it("compares the exact membership ids and roles, regardless of display order", () => {
  const expected = [dana, marcus, priya]
  expect(matchesSeedRoster({ expected, actual: [marcus, priya, dana] })).toBe(true)
  expect(matchesSeedRoster({ expected, actual: [dana, marcus] })).toBe(false)
  expect(matchesSeedRoster({ expected, actual: [dana, marcus, priya, elena] })).toBe(false)
  expect(matchesSeedRoster({ expected, actual: [dana, marcus, { ...priya, role: "editor" }] })).toBe(false)
  expect(matchesSeedRoster({ expected, actual: [dana, marcus, { ...priya, memberId: "different" }] })).toBe(false)
})

const operator = S.decodeEffect(SeedOperator)({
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
const session = (actor: string) =>
  Response.json({}, { headers: { "set-cookie": `better-auth.session_token=${actor}; Path=/` } })
const held = (actor: string) => `better-auth.session_token=${actor}`
const success = (person: typeof marcus | typeof priya | typeof tom | typeof danaNorth) =>
  Response.json({ _tag: "Success", success: person })
const conflict = () => Response.json({ _tag: "AlreadyFounded" }, { status: 409 })
const alreadyMember = () =>
  Response.json({
    _tag: "Failure",
    failure: {
      _tag: "AddPersonProblem",
      kind: "AlreadyMember",
      problem: "Already a member.",
      todo: "Check their role."
    }
  })
type Call = {
  readonly path: string
  readonly response: Response
  readonly cookie: O.Option<string>
  readonly body: O.Option<unknown>
}
const post = (
  call: Omit<Call, "cookie" | "body"> & { readonly actor: O.Option<string>; readonly payload: unknown }
): Call => ({ path: call.path, response: call.response, cookie: O.map(call.actor, held), body: O.some(call.payload) })
const get = (call: { readonly actor: string; readonly response: Response }): Call => ({
  path: people,
  response: call.response,
  cookie: O.some(held(call.actor)),
  body: O.none()
})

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
    return Effect.succeed(HttpClientResponse.fromWeb(request, call.response))
  })
  return operator.pipe(
    Effect.flatMap((operator) => seedPeople({ site: { origin, access }, operator, adminPassword })),
    Effect.provideService(HttpClient.HttpClient, client),
    Effect.ensuring(Effect.sync(() => expect(pending).toHaveLength(0)))
  )
}

const loginsAndFoundings = (prairie: Response): ReadonlyArray<Call> => [
  post({
    path: auth,
    response: session("operator"),
    actor: O.none(),
    payload: { email: "operator@example.invalid", password: "stub-operator-password" }
  }),
  post({
    path: found,
    response: prairie,
    actor: O.some("operator"),
    payload: { organizationId: "org_prairie", idempotencyKey: prairieKey }
  }),
  post({
    path: found,
    response: conflict(),
    actor: O.some("operator"),
    payload: { organizationId: "org_northline", idempotencyKey: northlineKey }
  }),
  post({
    path: auth,
    response: session("dana"),
    actor: O.none(),
    payload: { email: "dana@example-works.test", password: "stub-admin-password" }
  }),
  post({
    path: select,
    response: Response.json({}),
    actor: O.some("dana"),
    payload: { organizationId: "org_prairie" }
  }),
  get({ actor: "dana", response: Response.json([dana, marcus, priya]) })
]

it.effect(
  "founds with the operator, adopts with each first admin, and reads both exact rosters",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
    for (const prairie of [
      Response.json({ organizationId: "org_prairie", memberId: "mem_dana" }, { status: 201 }),
      conflict()
    ]) {
      yield* scenario([
        ...loginsAndFoundings(prairie),
        post({
          path: people,
          response: alreadyMember(),
          actor: O.some("dana"),
          payload: { email: "marcus@example-works.test", role: "editor" }
        }),
        get({ actor: "dana", response: Response.json([dana, marcus, priya]) }),
        post({
          path: people,
          response: success(priya),
          actor: O.some("dana"),
          payload: { email: "priya@example-works.test", role: "viewer" }
        }),
        get({ actor: "dana", response: Response.json([dana, marcus, priya]) }),
        post({
          path: auth,
          response: session("elena"),
          actor: O.none(),
          payload: { email: "elena@sample-supply.test", password: "stub-admin-password" }
        }),
        post({
          path: select,
          response: Response.json({}),
          actor: O.some("elena"),
          payload: { organizationId: "org_northline" }
        }),
        get({ actor: "elena", response: Response.json([elena, tom, danaNorth]) }),
        post({
          path: people,
          response: Response.json(
            {
              _tag: "ListBehind",
              person: tom,
              reason: "Tom was added. The list will catch up."
            },
            { status: 202 }
          ),
          actor: O.some("elena"),
          payload: { email: "tom@sample-supply.test", role: "editor" }
        }),
        post({
          path: people,
          response: success(danaNorth),
          actor: O.some("elena"),
          payload: { email: "dana@example-works.test", role: "viewer" }
        }),
        get({ actor: "elena", response: Response.json([elena, tom, danaNorth]) })
      ])
    }
  })
)

it.effect(
  "refuses a generic founding conflict and a member whose stored role differs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const generic = A.take(loginsAndFoundings(Response.json({}, { status: 409 })), 2)
    const refused = yield* scenario(generic).pipe(Effect.result)
    assertFailure(refused, CommandFailed.make({ message: "Founding Prairie returned an unexpected body." }))

    const wrongRole = yield* scenario([
      ...loginsAndFoundings(conflict()),
      post({
        path: people,
        response: alreadyMember(),
        actor: O.some("dana"),
        payload: { email: "marcus@example-works.test", role: "editor" }
      }),
      get({ actor: "dana", response: Response.json([dana, { ...marcus, role: "viewer" }, priya]) })
    ]).pipe(Effect.result)
    assertFailure(
      wrongRole,
      CommandFailed.make({
        message: "Adding Marcus Oyelaran to Prairie as editor was refused. They are already a member as viewer."
      })
    )
  })
)
