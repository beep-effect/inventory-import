import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"

import type { GitHubClientShape } from "@beep/github/GitHubClient"
import { GitHubClient, RecordedCall } from "@beep/github/GitHubClient"
import { GitHubError, GitHubValidationEntry } from "@beep/github/GitHubError"
import { GitHubGraphQlError, GraphQLDocument } from "@beep/github/GraphQL"
import { RateLimitSnapshot, RetryPolicy } from "@beep/github/Resilience"
import type * as Rest from "@beep/github/Rest"
import { PageOptions } from "@beep/github/Rest"

import type { Reply, ScriptedFetch } from "./support/fixtures.ts"
import {
  defectMessage,
  linkNext,
  pullFixture,
  rateLimitHeaders,
  repositoryFixture,
  scriptedFetch
} from "./support/fixtures.ts"
import { appendTo } from "./support/services.ts"

const TOKEN = Redacted.make("ghs_test")

const INSTANT_RETRY = RetryPolicy.make({
  maxRetries: 2,
  baseDelay: Duration.zero,
  maxDelay: Duration.zero,
  respectRetryAfter: false,
  maxServerAdvisedDelay: Duration.zero
})

const params = { owner: "o", repo: "r" }

/** What a client test is handed: the live client and the scripted transport under it. */
interface ClientCase {
  readonly client: GitHubClientShape
  readonly script: ScriptedFetch
}

/** One client test: its name, the scripted replies, the body, and the retry policy (none unless given). */
interface ClientTest<A, E> {
  readonly name: string
  readonly replies: ReadonlyArray<Reply>
  readonly use: (given: ClientCase) => Effect.Effect<A, E>
  readonly retry?: RetryPolicy | "Off"
}

const withClient = <A, E>(test: ClientTest<A, E>): void => {
  const script = scriptedFetch(test.replies)
  const layer = GitHubClient.layerFromToken({
    token: TOKEN,
    fetch: script.fetch,
    retry: P.isUndefined(test.retry) ? "Off" : test.retry
  })
  it.layer(layer, { timeout: "30 seconds" })((it) => {
    it.effect(test.name, () => Effect.flatMap(GitHubClient, (client) => test.use({ client, script })))
  })
}

describe("GitHubClient.request", () => {
  withClient({
    name: "returns the route's typed data",
    replies: [{ status: 200, body: { default_branch: "main", node_id: "R_1" } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const repo = yield* client.request("GET /repos/{owner}/{repo}", params)
      assert.strictEqual(
        repo.default_branch,
        "main",
        "default_branch is typed as string by the route alone, with no cast"
      )
      assert.strictEqual(repo.node_id, "R_1")
    })
  })

  withClient({
    name: "takes the route last in the data-last form",
    replies: [{ status: 200, body: { default_branch: "main" } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const readRepo = client.request<"GET /repos/{owner}/{repo}">(params)
      const repo = yield* readRepo("GET /repos/{owner}/{repo}")
      assert.strictEqual(repo.default_branch, "main")
    })
  })

  withClient({
    name: "sends the route's method and interpolated path",
    replies: [{ status: 200, body: {} }],
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      yield* client.request("GET /repos/{owner}/{repo}", { owner: "acme", repo: "widget" })
      const [call] = script.calls
      assert.strictEqual(call?.method, "GET")
      assert.strictEqual(call?.path, "/repos/acme/widget")
    })
  })

  withClient({
    name: "authenticates with the token",
    replies: [{ status: 200, body: {} }],
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      yield* client.request("GET /repos/{owner}/{repo}", params)
      const [call] = script.calls
      assert.strictEqual(call?.headers["authorization"], "token ghs_test")
    })
  })

  withClient({
    name: "classifies a 404 as NotFound",
    replies: [{ status: 404, body: { message: "Not Found" } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
      assert.strictEqual(error.kind, "NotFound")
      assert.strictEqual(error.status, 404)
      assert.strictEqual(error.operation, "GET /repos/{owner}/{repo}")
    })
  })

  withClient({
    name: "classifies a 422 saying already-exists structurally",
    replies: [
      { status: 422, body: { message: "Validation Failed", errors: [{ message: "Reference already exists" }] } }
    ],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(
        client.request("POST /repos/{owner}/{repo}/git/refs", { owner: "o", repo: "r", ref: "x", sha: "y" })
      )
      assert.strictEqual(error.kind, "AlreadyExists")
    })
  })

  withClient({
    name: "classifies the releases endpoint's code-only duplicate as AlreadyExists and carries the entry",
    replies: [
      {
        status: 422,
        body: {
          message: "Validation Failed",
          errors: [{ resource: "Release", code: "already_exists", field: "tag_name" }]
        }
      }
    ],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(
        client.request("POST /repos/{owner}/{repo}/releases", { owner: "o", repo: "r", tag_name: "v1.0.0" })
      )
      assert.strictEqual(error.kind, "AlreadyExists")
      assert.deepStrictEqual(error.validation, [
        GitHubValidationEntry.make({ resource: "Release", field: "tag_name", code: "already_exists" })
      ])
    })
  })

  for (const code of ["missing", "missing_field", "invalid", "unprocessable", "custom"] as const) {
    withClient({
      name: `classifies the documented validation code ${code} as Rejected, keeping the code inspectable`,
      replies: [
        {
          status: 422,
          body: { message: "Validation Failed", errors: [{ resource: "Release", code, field: "tag_name" }] }
        }
      ],
      use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
        const error = yield* Effect.flip(
          client.request("POST /repos/{owner}/{repo}/releases", { owner: "o", repo: "r", tag_name: "v1" })
        )
        assert.strictEqual(error.kind, "Rejected", code)
        assert.isFalse(error.retryable, code)
        assert.isTrue(GitHubError.hasValidationCode(code)(error), code)
        assert.isFalse(GitHubError.hasValidationCode("already_exists")(error), code)
      })
    })
  }

  withClient({
    name: "leaves validation absent on a prose-only 422",
    replies: [{ status: 422, body: { message: "Update is not a fast forward" } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(
        client.request("PATCH /repos/{owner}/{repo}/git/refs/{ref}", {
          owner: "o",
          repo: "r",
          ref: "heads/x",
          sha: "y"
        })
      )
      assert.strictEqual(error.kind, "Rejected")
      assert.isUndefined(error.validation)
    })
  })

  withClient({
    name: "records rate-limit headers off a successful response",
    replies: [
      { status: 200, body: {}, headers: rateLimitHeaders({ remaining: 4_321, resetEpochSeconds: 1_700_000_090 }) }
    ],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const before = yield* client.rateLimit
      assertNone(before)
      yield* client.request("GET /repos/{owner}/{repo}", params)
      const snapshot = yield* client.rateLimit
      assertSome(snapshot, RateLimitSnapshot.make({ remaining: 4_321, limit: 5_000, resetEpochSeconds: 1_700_000_090 }))
    })
  })

  withClient({
    name: "records rate-limit headers off a failed response too",
    replies: [
      {
        status: 403,
        body: { message: "rate limited" },
        headers: rateLimitHeaders({ remaining: 0, resetEpochSeconds: 1_700_000_090 })
      }
    ],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
      const snapshot = yield* client.rateLimit
      assertSome(
        O.map(snapshot, (taken) => taken.isExhausted),
        true
      )
    })
  })
})

describe("GitHubClient retry", () => {
  withClient({
    name: "retries a 500 and succeeds",
    replies: [
      { status: 500, body: { message: "boom" } },
      { status: 200, body: { default_branch: "main" } }
    ],
    retry: INSTANT_RETRY,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const repo = yield* client.request("GET /repos/{owner}/{repo}", params)
      assert.strictEqual(repo.default_branch, "main")
      assert.strictEqual(script.count(), 2)
    })
  })

  withClient({
    name: "gives up after maxRetries and surfaces the failure",
    replies: [{ status: 503, body: { message: "down" } }],
    retry: INSTANT_RETRY,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
      assert.strictEqual(error.kind, "Transport")
      assert.strictEqual(script.count(), 3, "one attempt plus two retries")
    })
  })

  withClient({
    name: "never retries a 404",
    replies: [{ status: 404, body: { message: "Not Found" } }],
    retry: INSTANT_RETRY,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, unknown> {
      yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
      assert.strictEqual(script.count(), 1)
    })
  })

  withClient({
    name: "never retries a permission denial",
    replies: [{ status: 403, body: { message: "Resource not accessible by integration" } }],
    retry: INSTANT_RETRY,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
      assert.strictEqual(error.kind, "Unauthorized")
      assert.strictEqual(script.count(), 1)
    })
  })

  withClient({
    name: "does not retry at all when retry is Off",
    replies: [{ status: 500, body: { message: "boom" } }],
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, unknown> {
      yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
      assert.strictEqual(script.count(), 1)
    })
  })
})

describe("GitHubClient.paginate", () => {
  const page = (given: { readonly numbers: ReadonlyArray<number>; readonly next?: string }): Reply => ({
    status: 200,
    body: A.map(given.numbers, (number) => ({ number })),
    ...(P.isUndefined(given.next) ? {} : { headers: linkNext(given.next) })
  })
  const threePages: ReadonlyArray<Reply> = [
    page({ numbers: [1, 2], next: "https://api.github.com/repositories/1/pulls?page=2" }),
    page({ numbers: [3, 4], next: "https://api.github.com/repositories/1/pulls?page=3" }),
    page({ numbers: [5] })
  ]

  withClient({
    name: "follows Link headers across pages",
    replies: threePages,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const pulls = yield* client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.all)
      assert.deepStrictEqual(
        A.map(pulls, (pull) => pull.number),
        [1, 2, 3, 4, 5]
      )
      assert.strictEqual(script.count(), 3)
    })
  })

  withClient({
    name: "takes the route last in the data-last form",
    replies: threePages,
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const readPulls = client.paginate(params, PageOptions.all)
      const pulls = yield* readPulls("GET /repos/{owner}/{repo}/pulls")
      assert.lengthOf(pulls, 5)
    })
  })

  withClient({
    name: "stops issuing requests at maxPages",
    replies: threePages,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const pulls = yield* client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.make({ maxPages: 2 }))
      assert.lengthOf(pulls, 4)
      assert.strictEqual(script.count(), 2, "the third page must never be requested")
    })
  })

  withClient({
    name: "requests the caller's page size",
    replies: [page({ numbers: [1] })],
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      yield* client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.make({ perPage: 25 }))
      assert.strictEqual(script.queryOf(0).get("per_page"), "25")
    })
  })

  withClient({
    name: "defaults to GitHub's maximum page size when the options name none",
    replies: [page({ numbers: [1] })],
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      yield* client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.make({}))
      assert.strictEqual(script.queryOf(0).get("per_page"), "100")
    })
  })

  withClient({
    name: "lets an explicit parameter override the page size",
    replies: [page({ numbers: [1] })],
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      yield* client.paginate("GET /repos/{owner}/{repo}/pulls", { owner: "o", repo: "r", per_page: 7 }, PageOptions.all)
      assert.strictEqual(script.queryOf(0).get("per_page"), "7")
    })
  })

  withClient({
    name: "surfaces a mid-walk failure as a typed error",
    replies: [
      page({ numbers: [1, 2], next: "https://api.github.com/repositories/1/pulls?page=2" }),
      { status: 500, body: { message: "boom" } }
    ],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.all))
      assert.strictEqual(error.kind, "Transport")
    })
  })

  withClient({
    name: "retries a failed page without skipping it",
    replies: [
      page({ numbers: [1, 2], next: "https://api.github.com/repositories/1/pulls?page=2" }),
      { status: 500, body: { message: "boom" } },
      page({ numbers: [3, 4] })
    ],
    retry: INSTANT_RETRY,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const pulls = yield* client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.all)
      assert.deepStrictEqual(
        A.map(pulls, (pull) => pull.number),
        [1, 2, 3, 4],
        "the retried page is page two: octokit's cursor advances only on success"
      )
      assert.strictEqual(script.count(), 3)
    })
  })

  withClient({
    name: "stream form stops the walk when the consumer stops",
    replies: threePages,
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const pulls = client.paginateStream("GET /repos/{owner}/{repo}/pulls", params, PageOptions.all)
      const first = yield* Stream.runCollect(pulls.pipe(Stream.take(3)))
      assert.lengthOf(first, 3)
      assert.isBelow(script.count(), 3, "pages beyond the taken items must not be fetched")
    })
  })
})

class Payload extends S.Opaque<Payload, { readonly brand: unique symbol }>()(S.Struct({ id: S.Int, name: S.String })) {}

describe("GitHubClient.requestDecoded", () => {
  withClient({
    name: "decodes an undocumented route through its schema",
    replies: [{ status: 200, body: { id: 7, name: "seven" } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, GitHubError> {
      const value = yield* client.requestDecoded("GET /preview/thing", {}, Payload)
      assert.deepStrictEqual(value, Payload.make({ id: 7, name: "seven" }))
    })
  })

  withClient({
    name: "fails as a decode error when the payload does not match",
    replies: [{ status: 200, body: { id: "not a number" } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.requestDecoded("GET /preview/thing", {}, Payload))
      assert.strictEqual(error.kind, "Decode")
      assertTrue(GitHubError.is(error), "a SchemaError must never escape")
    })
  })

  withClient({
    name: "forwards custom headers",
    replies: [{ status: 200, body: { id: 1, name: "x" } }],
    use: Effect.fnUntraced(function* ({ client, script }: ClientCase): Effect.fn.Return<void, GitHubError> {
      yield* client.requestDecoded(
        "GET /preview/thing",
        { headers: R.singleton("x-github-api-version", "2026-03-10") },
        Payload
      )
      const [call] = script.calls
      assert.strictEqual(call?.headers["x-github-api-version"], "2026-03-10")
    })
  })
})

describe("GitHubClient.graphql", () => {
  const Viewer = GraphQLDocument.make({
    name: "viewerLogin",
    document: "query { viewer { login } }",
    response: S.Struct({ viewer: S.Struct({ login: S.String }) })
  })<Record<string, never>>()

  withClient({
    name: "decodes the document's response",
    replies: [{ status: 200, body: { data: { viewer: { login: "octocat" } } } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, GitHubGraphQlError> {
      const result = yield* client.graphql(Viewer, {})
      assert.strictEqual(result.viewer.login, "octocat")
    })
  })

  withClient({
    name: "takes the document last in the data-last form",
    replies: [{ status: 200, body: { data: { viewer: { login: "octocat" } } } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, GitHubGraphQlError> {
      const result = yield* client.graphql<{ readonly viewer: { readonly login: string } }, Record<string, never>>(
        R.empty<string, never>()
      )(Viewer)
      assert.strictEqual(result.viewer.login, "octocat")
    })
  })

  withClient({
    name: "names the document, not the transport, in the error",
    replies: [{ status: 401, body: { message: "Bad credentials" } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.graphql(Viewer, {}))
      assert.strictEqual(error.operation, "viewerLogin")
      assert.strictEqual(error.kind, "Unauthorized")
    })
  })

  withClient({
    name: "carries GraphQL's own error list",
    replies: [
      { status: 200, body: { data: null, errors: [{ message: "Project already exists", type: "UNPROCESSABLE" }] } }
    ],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.graphql(Viewer, {}))
      assert.lengthOf(error.errors, 1)
      assertSome(
        O.map(A.head(error.errors), (entry) => entry.message),
        "Project already exists"
      )
      assert.strictEqual(error.kind, "AlreadyExists", "the discriminant a consumer had to grep for")
    })
  })

  withClient({
    name: "fails as a decode error when the response does not match",
    replies: [{ status: 200, body: { data: { viewer: { login: 42 } } } }],
    use: Effect.fnUntraced(function* ({ client }: ClientCase): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(client.graphql(Viewer, {}))
      assert.strictEqual(error.kind, "Decode")
      assertTrue(GitHubGraphQlError.is(error))
    })
  })
})

describe("GitHubClient.layerFromConfig", () => {
  {
    const script = scriptedFetch([{ status: 200, body: { default_branch: "main" } }])
    const layer = GitHubClient.layerFromConfig({ fetch: script.fetch, retry: "Off" }).pipe(
      Layer.provide(
        Layer.succeed(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({ env: R.singleton("GITHUB_TOKEN", "ghs_cfg") })
        )
      )
    )
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "reads GITHUB_TOKEN through the ambient ConfigProvider",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubClient> {
          const client = yield* GitHubClient
          const repo = yield* client.request("GET /repos/{owner}/{repo}", params)
          assert.strictEqual(repo.default_branch, "main")
          const [call] = script.calls
          assert.strictEqual(call?.headers["authorization"], "token ghs_cfg")
        })
      )
    })
  }

  it.effect(
    "fails with a ConfigError when no token is configured",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const layer = GitHubClient.layerFromConfig().pipe(
        Layer.provide(Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env: {} })))
      )
      const error = yield* Layer.build(layer).pipe(Effect.flip)
      assert.instanceOf(error, Config.ConfigError, "a missing token fails construction, not on the wire")
    })
  )

  {
    const script = scriptedFetch([{ status: 200, body: {} }])
    const layer = GitHubClient.layerFromConfig({ name: "MY_TOKEN", fetch: script.fetch, retry: "Off" }).pipe(
      Layer.provide(
        Layer.succeed(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({ env: R.singleton("MY_TOKEN", "ghs_named") })
        )
      )
    )
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "reads a caller-named key",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubClient> {
          const client = yield* GitHubClient
          yield* client.request("GET /repos/{owner}/{repo}", params)
          const [call] = script.calls
          assert.strictEqual(call?.headers["authorization"], "token ghs_named")
        })
      )
    })
  }
})

describe("GitHubClient.makeTest", () => {
  it.layer(
    GitHubClient.layerFixture({
      request: { "GET /repos/{owner}/{repo}": Result.succeed(repositoryFixture({ default_branch: "trunk" })) }
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "answers a stubbed member",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubClient> {
        const fixture = yield* GitHubClient
        const double = GitHubClient.makeTest({ request: fixture.request })
        const repo = yield* double.request("GET /repos/{owner}/{repo}", params)
        assert.strictEqual(repo.default_branch, "trunk")
      })
    )
  })

  it.effect(
    "dies loudly on an unstubbed member rather than fabricating an answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Exit.Exit<ReadonlyArray<Rest.Item<"GET /repos/{owner}/{repo}/pulls">>, GitHubError> | S.SchemaError
    > {
      const double = GitHubClient.makeTest({})
      const message = yield* defectMessage(double.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.all))
      assert.match(message, /was called but not stubbed/)
    })
  )

  it.effect(
    "reports no rate-limit observation by default",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const rateLimit = yield* GitHubClient.makeTest({}).rateLimit
      assertNone(rateLimit)
    })
  )
})

describe("GitHubClient.layerFixture", () => {
  {
    const requested: Array<RecordedCall> = []
    const items = A.makeBy(250, (index) => ({ number: index }))
    const layer = GitHubClient.layerFixture({
      paginate: { "GET /repos/{owner}/{repo}/pulls": Result.succeed(A.map(items, (item) => pullFixture(item))) },
      record: appendTo(requested)
    })
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "pages a recorded collection through the live pagination engine",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubClient> {
          const client = yield* GitHubClient
          const pulls = yield* client.paginate(
            "GET /repos/{owner}/{repo}/pulls",
            params,
            PageOptions.make({ perPage: 100, maxPages: 2 })
          )
          assert.lengthOf(pulls, 200, "the fixture honours maxPages rather than returning every recorded page")
          assert.deepStrictEqual(requested, [
            RecordedCall.make({
              kind: "paginate",
              route: "GET /repos/{owner}/{repo}/pulls",
              params: { owner: "o", repo: "r" },
              perPage: 100
            })
          ])
        })
      )
    })
  }

  {
    const requested: Array<RecordedCall> = []
    const layer = GitHubClient.layerFixture({
      request: { "GET /repos/{owner}/{repo}": Result.succeed(repositoryFixture({ default_branch: "main" })) },
      record: appendTo(requested)
    })
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "records a request call with its params, not only paginated reads",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubClient> {
          const client = yield* GitHubClient
          yield* client.request("GET /repos/{owner}/{repo}", { owner: "acme", repo: "widgets" })
          assert.deepStrictEqual(requested, [
            RecordedCall.make({
              kind: "request",
              route: "GET /repos/{owner}/{repo}",
              params: { owner: "acme", repo: "widgets" }
            })
          ])
        })
      )
    })
  }

  it.layer(
    GitHubClient.layerFixture({
      request: { "GET /repos/{owner}/{repo}": Result.succeed(repositoryFixture({ default_branch: "main" })) }
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "answers a recorded single request",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubClient> {
        const client = yield* GitHubClient
        const repo = yield* client.request("GET /repos/{owner}/{repo}", params)
        assert.strictEqual(repo.default_branch, "main")
      })
    )
  })

  it.layer(GitHubClient.layerFixture({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "dies by default when a route has no recorded fixture",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Exit.Exit<Rest.Data<"GET /repos/{owner}/{repo}">, GitHubError>
        | Exit.Exit<Rest.Data<"GET /repos/{owner}/{repo}"> | string>
        | S.SchemaError,
        GitHubClient
      > {
        const client = yield* GitHubClient
        const missing = client.request("GET /repos/{owner}/{repo}", params)
        const message = yield* defectMessage(missing)
        assert.include(
          message,
          "no fixture for GET /repos/{owner}/{repo}",
          "a missing fixture is test wiring, kept out of the GitHubError channel"
        )
        const stillDies = yield* defectMessage(
          missing.pipe(Effect.catchTag("GitHubError", () => Effect.succeed("absorbed")))
        )
        assert.include(stillDies, "no fixture for GET /repos/{owner}/{repo}")
      })
    )
  })

  {
    const requested: Array<RecordedCall> = []
    const doc = GraphQLDocument.make({
      name: "ProbeDocument",
      document: "query ProbeDocument($login:String!){ user(login:$login){ id } }",
      response: S.Struct({ user: S.Struct({ id: S.String }) })
    })<{ readonly login: string }>()
    it.layer(
      GitHubClient.layerFixture({ graphql: { ProbeDocument: { user: { id: "U_1" } } }, record: appendTo(requested) }),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "records a graphql call under the document name, with its variables",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError, GitHubClient> {
          const client = yield* GitHubClient
          yield* client.graphql(doc, { login: "acme" })
          assert.deepStrictEqual(requested, [
            RecordedCall.make({ kind: "graphql", route: "ProbeDocument", params: { login: "acme" } })
          ])
        })
      )
    })
  }

  {
    const requested: Array<RecordedCall> = []
    it.layer(
      GitHubClient.layerFixture({
        paginate: { "GET /repos/{owner}/{repo}/pulls": Result.fail(GitHubError.notFound("read", "pulls")) },
        record: appendTo(requested)
      }),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "records a paginated read that fails, so a suite can tell it apart from one never made",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
          const client = yield* GitHubClient
          yield* Effect.flip(client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.all))
          assert.deepStrictEqual(
            A.map(requested, (call) => ({ kind: call.kind, params: call.params })),
            [{ kind: "paginate", params: { owner: "o", repo: "r" } }],
            "paginate records before its checks, like every other member"
          )
        })
      )
    })
  }

  it.layer(
    GitHubClient.layerFixture({
      request: { "GET /repos/{owner}/{repo}": Result.fail(GitHubError.notFound("read", "repo o/r")) }
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "a recorded GitHubError is the response, which is how a 404 is stubbed deliberately",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const error = yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
        assert.instanceOf(error, GitHubError)
        assert.strictEqual(error.kind, "NotFound", "absence means unwired; a recorded error means this route fails")
      })
    )
  })

  it.layer(GitHubClient.layerFixture({ unstubbed: "Fail" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      'unstubbed: "Fail" restores the typed NotFound, for a suite whose subject is 404 handling',
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const error = yield* Effect.flip(client.request("GET /repos/{owner}/{repo}", params))
        assert.instanceOf(error, GitHubError)
        assert.strictEqual(error.kind, "NotFound")
      })
    )
  })

  it.layer(GitHubClient.layerFixture({ unstubbed: "Empty" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      'unstubbed: "Empty" serves an empty value, for a suite whose subject is decisions',
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubClient> {
        const client = yield* GitHubClient
        const items = yield* client.paginate("GET /repos/{owner}/{repo}/pulls", params, PageOptions.all)
        assert.lengthOf(items, 0)
      })
    )
  })

  {
    const snapshot = RateLimitSnapshot.make({ remaining: 10, limit: 5000, resetEpochSeconds: 1 })
    it.layer(GitHubClient.layerFixture({ rateLimit: snapshot }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "serves a recorded rate-limit snapshot",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GitHubClient> {
          const client = yield* GitHubClient
          const observed = yield* client.rateLimit
          assertSome(observed, snapshot)
        })
      )
    })
  }
})
