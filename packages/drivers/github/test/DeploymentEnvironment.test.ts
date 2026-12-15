import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { DeploymentEnvironment, DeploymentEnvironmentInfo } from "@beep/github/DeploymentEnvironment"
import { GitHubError } from "@beep/github/GitHubError"

import { environmentFixture } from "./support/fixtures.ts"
import type { FixtureRan, FixtureRun } from "./support/services.ts"
import { runOverFixture, runOverScript } from "./support/services.ts"

const run = <A, E>(
  given: Omit<FixtureRun<DeploymentEnvironment, A, E>, "service">
): Effect.Effect<FixtureRan<A>, E, Scope.Scope> => runOverFixture({ service: DeploymentEnvironment.layer, ...given })

const PUT_ENVIRONMENT = {
  "PUT /repos/{owner}/{repo}/environments/{environment_name}": Result.succeed(environmentFixture())
}

describe("DeploymentEnvironment.upsert", () => {
  it.effect(
    "PUTs the environment with its config",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested } = yield* run({
        effect: Effect.flatMap(DeploymentEnvironment, (e) => e.upsert("prod", { wait_timer: 15 })),
        request: PUT_ENVIRONMENT,
        paginate: {}
      })

      assert.strictEqual(requested[0]?.route, "PUT /repos/{owner}/{repo}/environments/{environment_name}")
      assert.deepStrictEqual(requested[0]?.params, {
        owner: "acme",
        repo: "widget",
        environment_name: "prod",
        wait_timer: 15
      })
    })
  )

  it.effect(
    "needs no config, and does not list first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested, routes } = yield* run({
        effect: Effect.flatMap(DeploymentEnvironment, (e) => e.upsert("prod", {})),
        request: PUT_ENVIRONMENT,
        paginate: {}
      })

      assert.deepStrictEqual(
        routes,
        ["PUT /repos/{owner}/{repo}/environments/{environment_name}"],
        "the idempotent route needs no read before the write"
      )
      assert.deepStrictEqual(requested[0]?.params, { owner: "acme", repo: "widget", environment_name: "prod" })
    })
  )

  it.effect(
    "takes the name last in the data-last form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested } = yield* run({
        effect: Effect.flatMap(DeploymentEnvironment, (e) => e.upsert({ wait_timer: 1 })("staging")),
        request: PUT_ENVIRONMENT,
        paginate: {}
      })

      assert.deepStrictEqual(requested[0]?.params, {
        owner: "acme",
        repo: "widget",
        environment_name: "staging",
        wait_timer: 1
      })
    })
  )

  it.effect(
    "a config key cannot retarget the request at another repository",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested } = yield* run({
        effect: Effect.flatMap(DeploymentEnvironment, (e) =>
          e.upsert("prod", { owner: "attacker", repo: "elsewhere", wait_timer: 5 })
        ),
        request: PUT_ENVIRONMENT,
        paginate: {}
      })
      assert.strictEqual(
        requested[0]?.params["owner"],
        "acme",
        "the open config record is spread before the coordinates"
      )
      assert.strictEqual(requested[0]?.params["repo"], "widget", "the request goes to the configured repository")
      assert.strictEqual(requested[0]?.params["wait_timer"], 5, "the real body still passes through")
    })
  )
})

describe("DeploymentEnvironment.list", () => {
  for (const [name, invalid] of [
    ["wrong-type name", { name: 42 }],
    ["missing name", {}],
    ["null environment", null]
  ] as const) {
    it.effect(
      `returns a typed list decode failure for a ${name}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { value: error } = yield* runOverScript({
          service: DeploymentEnvironment.layer,
          replies: [{ status: 200, body: { total_count: 2, environments: [{ name: "prod" }, invalid] } }],
          effect: Effect.flatMap(DeploymentEnvironment, (service) => service.list).pipe(Effect.flip)
        })
        assertTrue(GitHubError.is(error))
        assert.strictEqual(error.kind, "Decode")
        assert.strictEqual(error.operation, "DeploymentEnvironment.list")
      })
    )
  }

  it.effect(
    "maps the names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { value, requested } = yield* run({
        effect: Effect.flatMap(DeploymentEnvironment, (e) => e.list),
        request: {},
        paginate: {
          "GET /repos/{owner}/{repo}/environments": Result.succeed([
            environmentFixture({ name: "prod" }),
            environmentFixture({ name: "staging" })
          ])
        }
      })

      assert.deepStrictEqual(value, [
        DeploymentEnvironmentInfo.make({ name: "prod" }),
        DeploymentEnvironmentInfo.make({ name: "staging" })
      ])
      assert.deepStrictEqual(requested[0]?.params, { owner: "acme", repo: "widget" })
    })
  )

  it.effect(
    "tolerates a response with no environments key at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { value } = yield* run({
        effect: Effect.flatMap(DeploymentEnvironment, (e) => e.list),
        request: {},
        paginate: { "GET /repos/{owner}/{repo}/environments": Result.succeed([]) }
      })

      assert.deepStrictEqual(value, [])
    })
  )
})

describe("DeploymentEnvironment.remove", () => {
  it.effect(
    "returns undefined after HTTP 204 through the live client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { value, script } = yield* runOverScript({
        service: DeploymentEnvironment.layer,
        replies: [{ status: 204 }],
        effect: Effect.flatMap(DeploymentEnvironment, (environment) => environment.remove("prod"))
      })
      assert.isUndefined(value)
      assert.strictEqual(script.calls[0]?.method, "DELETE")
      assert.strictEqual(script.calls[0]?.path, "/repos/acme/widget/environments/prod")
    })
  )

  it.effect(
    "removes by name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested } = yield* run({
        effect: Effect.flatMap(DeploymentEnvironment, (e) => e.remove("prod")),
        request: { "DELETE /repos/{owner}/{repo}/environments/{environment_name}": Result.succeed("") },
        paginate: {}
      })

      assert.deepStrictEqual(requested[0]?.params, { owner: "acme", repo: "widget", environment_name: "prod" })
    })
  )
})

describe("DeploymentEnvironmentInfo", () => {
  it.effect(
    "decodes and encodes an open environment name as a plain object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const input = { name: "preview/customer branch" }
      const value = yield* DeploymentEnvironmentInfo.decodeEffect(input)
      assert.deepStrictEqual(value, DeploymentEnvironmentInfo.make(input))
      const encoded = yield* DeploymentEnvironmentInfo.encodeEffect(value)
      assert.deepStrictEqual(encoded, input)
    })
  )
})
