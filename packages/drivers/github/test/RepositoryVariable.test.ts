import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { GitHubError } from "@beep/github/GitHubError"
import { RepositoryVariable, VariableInfo } from "@beep/github/RepositoryVariable"

import { variableFixture } from "./support/fixtures.ts"
import type { FixtureRan, FixtureRun } from "./support/services.ts"
import { runOverFixture, runOverScript } from "./support/services.ts"

const run = <A, E>(
  given: Omit<FixtureRun<RepositoryVariable, A, E>, "service">
): Effect.Effect<FixtureRan<A>, E, Scope.Scope> => runOverFixture({ service: RepositoryVariable.layer, ...given })

const plainVariables = (
  infos: ReadonlyArray<VariableInfo>
): Effect.Effect<ReadonlyArray<VariableInfo.Encoded>, S.SchemaError> =>
  Effect.forEach(infos, (info) => VariableInfo.encodeEffect(info), { concurrency: 1 })

describe("RepositoryVariable.set", () => {
  it.effect(
    "PATCHes an existing variable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested, routes } = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.set("NODE_ENV", "production")),
        request: {
          "GET /repos/{owner}/{repo}/actions/variables/{name}": Result.succeed(
            variableFixture({ name: "NODE_ENV", value: "old" })
          ),
          "PATCH /repos/{owner}/{repo}/actions/variables/{name}": Result.succeed("")
        },
        paginate: {}
      })

      assert.deepStrictEqual(
        routes,
        ["GET /repos/{owner}/{repo}/actions/variables/{name}", "PATCH /repos/{owner}/{repo}/actions/variables/{name}"],
        "GitHub has no upsert; a by-name read decides the verb"
      )
      assert.deepStrictEqual(requested[1]?.params, {
        owner: "acme",
        repo: "widget",
        name: "NODE_ENV",
        value: "production"
      })
    })
  )

  it.effect(
    "POSTs a new variable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested, routes } = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.set("NODE_ENV", "production")),
        request: {
          "GET /repos/{owner}/{repo}/actions/variables/{name}": Result.fail(GitHubError.notFound("read", "NODE_ENV")),
          "POST /repos/{owner}/{repo}/actions/variables": Result.succeed({})
        },
        paginate: {}
      })

      assert.deepStrictEqual(
        routes,
        ["GET /repos/{owner}/{repo}/actions/variables/{name}", "POST /repos/{owner}/{repo}/actions/variables"],
        "absence is a stubbed 404; an unwired route would only mean unstubbed"
      )
      assert.deepStrictEqual(requested[1]?.params, {
        owner: "acme",
        repo: "widget",
        name: "NODE_ENV",
        value: "production"
      })
    })
  )

  it.effect(
    "asks GitHub about the exact name, so a longer one cannot look like a match",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested, routes } = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.set("x")("NODE")),
        request: {
          "GET /repos/{owner}/{repo}/actions/variables/{name}": Result.fail(GitHubError.notFound("read", "NODE")),
          "POST /repos/{owner}/{repo}/actions/variables": Result.succeed({})
        },
        paginate: {}
      })

      assert.strictEqual(requested[0]?.params["name"], "NODE", "the by-name read asks about the name the caller gave")
      assert.strictEqual(routes[1], "POST /repos/{owner}/{repo}/actions/variables")
    })
  )
})

describe("RepositoryVariable.list and remove", () => {
  it.effect(
    "list carries the VALUE, not just the name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { value } = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.list),
        request: {},
        paginate: {
          "GET /repos/{owner}/{repo}/actions/variables": Result.succeed([
            variableFixture({ name: "A", value: "1" }),
            variableFixture({ name: "B", value: "2" })
          ])
        }
      })

      const encoded = yield* plainVariables(value)
      assert.deepStrictEqual(encoded, [
        { name: "A", value: "1" },
        { name: "B", value: "2" }
      ])
      assert.deepStrictEqual(
        value,
        [VariableInfo.make({ name: "A", value: "1" }), VariableInfo.make({ name: "B", value: "2" })],
        "variables are readable, unlike secrets, so an edited value stays detectable"
      )
    })
  )

  it.effect(
    "remove deletes by name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { value, requested } = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.remove("NODE_ENV")),
        request: { "DELETE /repos/{owner}/{repo}/actions/variables/{name}": Result.succeed("") },
        paginate: {}
      })

      assert.isUndefined(value)
      assert.deepStrictEqual(requested[0]?.params, { owner: "acme", repo: "widget", name: "NODE_ENV" })
    })
  )
})

describe("RepositoryVariable pagination", () => {
  it.effect(
    "returns every variable across pages, not just the first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const twoPagesOfVariables = A.makeBy(60, (i) => variableFixture({ name: `VAR_${i}`, value: `${i}` }))
      const { value } = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.list),
        request: {},
        paginate: { "GET /repos/{owner}/{repo}/actions/variables": Result.succeed(twoPagesOfVariables) }
      })
      assert.lengthOf(value, 60, "every recorded variable comes back, not one page of them")
      assert.strictEqual(value[59]?.name, "VAR_59")
    })
  )
})

describe("RepositoryVariable, per environment", () => {
  it.effect(
    "setForEnvironment branches on existence within the environment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const updated = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.setForEnvironment("prod", "LEVEL", "high")),
        request: {
          "GET /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}": Result.succeed(
            variableFixture({ name: "LEVEL", value: "low" })
          ),
          "PATCH /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}": Result.succeed("")
        },
        paginate: {}
      })
      assert.deepStrictEqual(updated.requested[1]?.params, {
        owner: "acme",
        repo: "widget",
        environment_name: "prod",
        name: "LEVEL",
        value: "high"
      })

      const created = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.setForEnvironment("prod", "LEVEL", "high")),
        request: {
          "GET /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}": Result.fail(
            GitHubError.notFound("read", "LEVEL")
          ),
          "POST /repos/{owner}/{repo}/environments/{environment_name}/variables": Result.succeed({})
        },
        paginate: {}
      })
      assert.strictEqual(
        created.requested[1]?.route,
        "POST /repos/{owner}/{repo}/environments/{environment_name}/variables"
      )
      assert.deepStrictEqual(created.requested[1]?.params, {
        owner: "acme",
        repo: "widget",
        environment_name: "prod",
        name: "LEVEL",
        value: "high"
      })
    })
  )

  it.effect(
    "listForEnvironment and deleteForEnvironment stay within the environment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const listed = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.listForEnvironment("prod")),
        request: {},
        paginate: {
          "GET /repos/{owner}/{repo}/environments/{environment_name}/variables": Result.succeed([
            variableFixture({ name: "LEVEL", value: "high" })
          ])
        }
      })
      assert.deepStrictEqual(listed.value, [VariableInfo.make({ name: "LEVEL", value: "high" })])
      const encoded = yield* plainVariables(listed.value)
      assert.deepStrictEqual(encoded, [{ name: "LEVEL", value: "high" }])

      const deleted = yield* run({
        effect: Effect.flatMap(RepositoryVariable, (v) => v.deleteForEnvironment("prod", "LEVEL")),
        request: {
          "DELETE /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}": Result.succeed("")
        },
        paginate: {}
      })
      assert.isUndefined(deleted.value)
      assert.deepStrictEqual(deleted.requested[0]?.params, {
        owner: "acme",
        repo: "widget",
        environment_name: "prod",
        name: "LEVEL"
      })
    })
  )
})

describe("VariableInfo boundary", () => {
  it.effect(
    "keeps plain listing fields and requires the readable value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const info = VariableInfo.make({ name: "LEVEL", value: "high" })
      const decoded = yield* VariableInfo.decodeEffect({ name: "LEVEL", value: "high" })
      assert.deepStrictEqual(decoded, info)
      const encoded = yield* VariableInfo.encodeEffect(info)
      assert.deepStrictEqual(encoded, { name: "LEVEL", value: "high" })
      yield* Effect.flip(VariableInfo.decodeUnknownEffect({ name: "LEVEL" }))
      yield* Effect.flip(VariableInfo.decodeUnknownEffect({ name: "LEVEL", value: 7 }))
    })
  )
})

/** One listing of the decoding tests: how it is read, the operation a failure names, and the path it requests. */
interface ListingCase {
  readonly label: string
  readonly read: (variables: RepositoryVariable["Service"]) => RepositoryVariable["Service"]["list"]
  readonly operation: string
  readonly path: string
}

const LISTINGS: ReadonlyArray<ListingCase> = [
  {
    label: "repository",
    read: (variables) => variables.list,
    operation: "RepositoryVariable.list",
    path: "/repos/acme/widget/actions/variables"
  },
  {
    label: "environment",
    read: (variables) => variables.listForEnvironment("prod"),
    operation: "RepositoryVariable.listForEnvironment",
    path: "/repos/acme/widget/environments/prod/variables"
  }
]

describe("RepositoryVariable list response decoding", () => {
  for (const listing of LISTINGS) {
    for (const [field, malformed] of [
      ["name", { name: 42, value: "ok" }],
      ["value", { name: "B", value: null }]
    ] as const) {
      it.effect(
        `${listing.label} list rejects malformed ${field} in the typed channel`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
          const { value: error } = yield* runOverScript({
            service: RepositoryVariable.layer,
            replies: [{ status: 200, body: { total_count: 2, variables: [{ name: "A", value: "ok" }, malformed] } }],
            effect: Effect.flatMap(RepositoryVariable, listing.read).pipe(Effect.flip)
          })
          assertTrue(GitHubError.is(error))
          assert.strictEqual(error.kind, "Decode")
          assert.strictEqual(error.operation, listing.operation)
        })
      )
    }

    it.effect(
      `${listing.label} list selects plain name/value objects in API order`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { value, script } = yield* runOverScript({
          service: RepositoryVariable.layer,
          replies: [
            {
              status: 200,
              body: {
                total_count: 2,
                variables: [
                  { name: "B", value: "two", created_at: "ignored" },
                  { name: "A", value: "one", updated_at: "ignored" }
                ]
              }
            }
          ],
          effect: Effect.flatMap(RepositoryVariable, listing.read)
        })
        const encoded = yield* plainVariables(value)
        assert.deepStrictEqual(encoded, [
          { name: "B", value: "two" },
          { name: "A", value: "one" }
        ])
        assert.deepStrictEqual(value, [
          VariableInfo.make({ name: "B", value: "two" }),
          VariableInfo.make({ name: "A", value: "one" })
        ])
        assert.strictEqual(script.calls[0]?.path, listing.path)
      })
    )
  }
})
