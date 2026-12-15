import { assert, describe, it, vi } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"

import type { GitHubAppShape } from "@beep/github/GitHubApp"
import { AppIdentity, GitHubApp, GitHubAppError } from "@beep/github/GitHubApp"
import { GitHubClient } from "@beep/github/GitHubClient"
import { GitHubError } from "@beep/github/GitHubError"
import { GitHubGraphQLError, GraphQLDocument } from "@beep/github/GraphQL"
import { RetryPolicy } from "@beep/github/Resilience"
import { PageOptions } from "@beep/github/Rest"

import { CREDENTIALS, withApp } from "./support/GitHubApp.ts"
import type { Reply } from "./support/fixtures.ts"
import { defectMessage, scriptedFetch } from "./support/fixtures.ts"

const INSTALLATION = Struct.assign(CREDENTIALS, { installationId: 42 })

/** A mint reply that grants the given permissions. */
const mintedWith = (permissions: unknown): Reply => ({
  status: 201,
  body: { token: "ghs_test", expires_at: "2099-01-01T00:00:00Z", permissions }
})

describe("GitHubApp uncovered contracts", () => {
  const unstubbed: ReadonlyArray<
    readonly [string, (app: GitHubAppShape) => Effect.Effect<unknown, unknown, Scope.Scope>]
  > = [
    ["token", (app) => app.token(INSTALLATION)],
    ["scopedToken", (app) => app.scopedToken(INSTALLATION)],
    ["revoke", (app) => app.revoke(Redacted.make("token"))],
    ["identity", (app) => app.identity(CREDENTIALS)],
    ["installations", (app) => app.installations(CREDENTIALS)]
  ]
  for (const [member, call] of unstubbed) {
    it.effect(
      `the unstubbed ${member} names itself`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const message = yield* defectMessage(Effect.scoped(call(GitHubApp.makeTest())))
        assert.match(message, new RegExp(`${member}\\(\\) was called`))
      })
    )
  }

  it("words a GitHubAppError by its step", () => {
    assert.strictEqual(GitHubAppError.of("Jwt", { reason: "bad" }).message, "GitHub App jwt failed: bad")
  })

  it.layer(GitHubApp.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "the default test layer provides unstubbed members",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubApp> {
        const app = yield* GitHubApp
        const message = yield* defectMessage(app.identity(CREDENTIALS))
        assert.match(message, /not stubbed/)
      })
    )
  })

  withApp({
    name: "a malformed token is a typed token error",
    script: scriptedFetch([{ status: 201, body: { token: 7, expires_at: "invalid" } }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(app.token(INSTALLATION))
      assert.strictEqual(error.kind, "Token")
      assert.strictEqual(error.reason, "GitHub returned an unexpected token payload")
    })
  })

  const permissionCases: ReadonlyArray<readonly [string, unknown, Record<string, string>]> = [
    ["null", null, {}],
    ['["read",42]', ["read", 42], { "0": "read" }],
    ['{"contents":"write","invalid":42}', { contents: "write", invalid: 42 }, { contents: "write" }]
  ]
  for (const [label, permissions, expected] of permissionCases) {
    withApp({
      name: `permissions normalize ${label}`,
      script: scriptedFetch([mintedWith(permissions)]),
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const token = yield* app.token(INSTALLATION)
        assert.deepStrictEqual(token.permissions, expected)
      })
    })
  }

  const ownerCases: ReadonlyArray<readonly [string, ReadonlyArray<unknown>, string]> = [
    ["[]", [], "nothing"],
    ['[{"id":7,"account":null}]', [{ id: 7, account: null }], "7"]
  ]
  for (const [label, installations, installedOn] of ownerCases) {
    withApp({
      name: `missing owner in ${label}`,
      script: scriptedFetch([{ status: 200, body: installations }]),
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const error = yield* Effect.flip(app.token(Struct.assign(CREDENTIALS, { owner: "missing" })))
        assert.strictEqual(error.kind, "Installation")
        assert.strictEqual(error.reason, `the app is not installed on missing (installed on: ${installedOn})`)
      })
    })
  }

  withApp({
    name: "a null app identity is typed",
    script: scriptedFetch([{ status: 200, body: null }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(app.identity(CREDENTIALS))
      assert.strictEqual(error.reason, "GET /app returned no app")
    })
  })

  withApp({
    name: "a missing slug uses the empty slug",
    script: scriptedFetch([
      { status: 200, body: { name: "App" } },
      { status: 200, body: { id: 9 } }
    ]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const identity = yield* app.identity(CREDENTIALS)
      assert.deepStrictEqual(identity, AppIdentity.make({ slug: "", name: "App", userId: 9 }))
    })
  })

  withApp({
    name: "a non-Error signing failure has a useful fallback",
    script: scriptedFetch([]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.acquireUseRelease(
        Effect.sync(() => vi.spyOn(crypto.subtle, "sign").mockRejectedValueOnce("signer rejected")),
        () => Effect.flip(app.token(INSTALLATION)),
        (spy) => Effect.sync(() => spy.mockRestore())
      )
      assert.strictEqual(error.kind, "Jwt")
      assert.strictEqual(error.reason, "could not sign the app JWT")
      assert.strictEqual(error.cause, "signer rejected")
    })
  })
})

const viewer = GraphQLDocument.make({
  name: "viewer",
  document: "query { viewer { login } }",
  response: S.Struct({ viewer: S.Struct({ login: S.String }) })
})<Record<string, never>>()

const PARAMS = { owner: "o", repo: "r" }

{
  const script = scriptedFetch([
    mintedWith({}),
    { status: 200, body: { default_branch: "main" } },
    { status: 200, body: [{ id: 1 }] },
    { status: 200, body: [{ id: 2 }] },
    { status: 200, body: { data: { viewer: { login: "bot" } } } },
    { status: 204 }
  ])
  it.layer(GitHubApp.clientLayer(INSTALLATION, { fetch: script.fetch, retry: RetryPolicy.none }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "the rotating client decodes, paginates, streams and executes GraphQL with the held token",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const rateLimit = yield* client.rateLimit
        assertNone(rateLimit)
        const decoded = yield* client.requestDecoded(
          "GET /repos/{owner}/{repo}",
          PARAMS,
          S.Struct({ default_branch: S.String })
        )
        assert.deepStrictEqual(decoded, { default_branch: "main" })
        const issues = yield* client.paginate("GET /repos/{owner}/{repo}/issues", PARAMS, PageOptions.all)
        assert.lengthOf(issues, 1)
        const streamed = yield* Stream.runCollect(
          client.paginateStream("GET /repos/{owner}/{repo}/issues", PARAMS, PageOptions.all)
        )
        assert.lengthOf(streamed, 1)
        const answered = yield* client.graphql(viewer, {})
        assert.deepStrictEqual(answered, { viewer: { login: "bot" } })
        for (const call of A.drop(script.calls, 1)) {
          assertSome(R.get(call.headers, "authorization"), "token ghs_test")
        }
      })
    )
  })
}

for (const graphql of [false, true]) {
  const script = scriptedFetch([
    { status: 201, body: { token: "ghs_expired", expires_at: "1970-01-01T00:00:00Z" } },
    { status: 204 },
    { status: 401, body: { message: "Bad credentials" } },
    { status: 204 }
  ])
  it.layer(GitHubApp.clientLayer(INSTALLATION, { fetch: script.fetch, retry: RetryPolicy.none }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      `a failed rotation reports authentication failure in the caller's error channel (graphql: ${graphql})`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        if (graphql) {
          const error = yield* Effect.flip(client.graphql(viewer, {}))
          assertTrue(GitHubGraphQLError.is(error))
          assert.strictEqual(error.kind, "Unauthorized")
          assert.strictEqual(error.operation, "GitHubApp.clientLayer")
        } else {
          const error = yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", PARAMS))
          assertTrue(GitHubError.is(error))
          assert.strictEqual(error.kind, "Unauthorized")
        }
      })
    )
  })
}
