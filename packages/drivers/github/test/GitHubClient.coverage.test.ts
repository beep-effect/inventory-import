import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import { GitHubClient, makeClientShape } from "@beep/github/GitHubClient"
import { GitHubError } from "@beep/github/GitHubError"
import { GitHubGraphQlError, GraphQLDocument } from "@beep/github/GraphQL"
import { RateLimitSnapshot } from "@beep/github/Resilience"
import { PageOptions } from "@beep/github/Rest"

import { defectMessage, scriptedFetch } from "./support/fixtures.ts"

const doc = GraphQLDocument.make({ name: "probe", document: "query { viewer { login } }", response: S.String })<
  Record<string, never>
>()
const denied = GitHubError.notFound("probe", "missing")
const params = { owner: "o", repo: "r" }

describe("GitHubClient coverage", () => {
  it.effect(
    "every unstubbed function identifies itself when it runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const client = GitHubClient.makeTest()
      const request = yield* client.request("GET /repos/{owner}/{repo}", params).pipe(defectMessage)
      assert.match(request, /request\(\) was called but not stubbed/)
      const requestDecoded = yield* client.requestDecoded("GET /probe", {}, S.String).pipe(defectMessage)
      assert.match(requestDecoded, /requestDecoded\(\) was called but not stubbed/)
      const paginate = yield* client
        .paginate("GET /repos/{owner}/{repo}/commits", params, PageOptions.all)
        .pipe(defectMessage)
      assert.match(paginate, /paginate\(\) was called but not stubbed/)
      const paginateStream = yield* client
        .paginateStream("GET /repos/{owner}/{repo}/commits", params, PageOptions.all)
        .pipe(Stream.runDrain, defectMessage)
      assert.match(paginateStream, /paginateStream\(\) was called but not stubbed/)
      const graphql = yield* client.graphql(doc, {}).pipe(defectMessage)
      assert.match(graphql, /graphql\(\) was called but not stubbed/)
    })
  )

  it.layer(GitHubClient.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "test layer defaults to no rate-limit snapshot",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GitHubClient> {
        const client = yield* GitHubClient
        const rateLimit = yield* client.rateLimit
        assertNone(rateLimit)
      })
    )
  })

  const snapshot = RateLimitSnapshot.make({ limit: 100, remaining: 99, resetEpochSeconds: 10 })
  it.layer(
    GitHubClient.layerTest({
      request: dual(2, (_route: string, _params: unknown) => Effect.fail(denied)),
      requestDecoded: dual(3, <A, I>(_route: string, _params: unknown, schema: S.Codec<A, I>) =>
        S.decodeUnknownEffect(schema)("decoded").pipe(
          Effect.mapError((cause) => GitHubError.decode("probe", { reason: "stub did not decode", cause }))
        )
      ),
      paginate: dual(3, (_route: string, _params: unknown, _options: PageOptions) => Effect.succeed([])),
      paginateStream: dual(3, (_route: string, _params: unknown, _options: PageOptions) => Stream.empty),
      graphql: dual(2, <A, V extends Record<string, unknown>>(document: GraphQLDocument<A, V>, _variables: V) =>
        document
          .decode("graphql")
          .pipe(
            Effect.mapError((cause) =>
              GitHubGraphQlError.decode(document.name, { reason: "stub did not decode", cause })
            )
          )
      ),
      rateLimit: Effect.succeedSome(snapshot)
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "test layer preserves all provided members",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError | GitHubGraphQlError, GitHubClient> {
        const client = yield* GitHubClient
        const refused = yield* client.request("DELETE /repos/{owner}/{repo}", params).pipe(Effect.result)
        assertFailure(refused, denied)
        const decoded = yield* client.requestDecoded("GET /probe", {}, S.String)
        assert.strictEqual(decoded, "decoded")
        const commits = yield* client.paginate("GET /repos/{owner}/{repo}/commits", params, PageOptions.all)
        assert.deepStrictEqual(commits, [])
        const streamed = yield* Stream.runCollect(
          client.paginateStream("GET /repos/{owner}/{repo}/commits", params, PageOptions.all)
        )
        assert.deepStrictEqual(streamed, [])
        const answer = yield* client.graphql(doc, {})
        assert.strictEqual(answer, "graphql")
        const rateLimit = yield* client.rateLimit
        assertSome(rateLimit, snapshot)
      })
    )
  })

  it.layer(GitHubClient.layerFixture({ requestDecoded: { "GET /probe": denied } }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "decoded fixtures return recorded errors unchanged",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const error = yield* Effect.flip(client.requestDecoded("GET /probe", {}, S.String))
        assert.strictEqual(error, denied)
      })
    )
  })

  it.layer(GitHubClient.layerFixture({ unstubbed: "Empty" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "missing decoded fixture fails in Empty mode",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const error = yield* Effect.flip(client.requestDecoded("GET /probe", {}, S.String))
        assert.strictEqual(error.kind, "NotFound")
        assert.strictEqual(error.operation, "GitHubClient.requestDecoded")
        assert.include(error.reason, "GET /probe")
      })
    )
  })
})

describe("GitHubClient remaining fixture paths", () => {
  it.effect(
    "omitting retry constructs a working default-policy client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([{ status: 200, body: "ok" }])
      const client = yield* makeClientShape({ fetch: script.fetch })
      const decoded = yield* client.requestDecoded("GET /probe", {}, S.String)
      assert.strictEqual(decoded, "ok")
      assert.strictEqual(script.count(), 1)
    })
  )

  it.layer(GitHubClient.layerFixture({ unstubbed: "Fail" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "missing pagination in Fail mode is a typed NotFound",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const error = yield* Effect.flip(client.paginate("GET /repos/{owner}/{repo}/commits", params, PageOptions.all))
        assert.strictEqual(error.kind, "NotFound")
        assert.strictEqual(error.operation, "GitHubClient.paginate")
      })
    )
  })

  it.layer(GitHubClient.layerFixture({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "missing pagination and GraphQL fixtures die naming their operations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const paginate = yield* client
          .paginate("GET /repos/{owner}/{repo}/commits", params, PageOptions.all)
          .pipe(defectMessage)
        assert.include(paginate, "GitHubClient.paginate")
        assert.include(paginate, "no")
        const graphql = yield* client.graphql(doc, {}).pipe(defectMessage)
        assert.include(graphql, "GitHubClient.layerFixture")
        assert.include(graphql, "no")
      })
    )
  })

  it.layer(GitHubClient.layerFixture({ requestDecoded: { "GET /probe": 42 }, graphql: { probe: 42 } }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "malformed REST and GraphQL fixtures become operation-specific decode failures",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
        const client = yield* GitHubClient
        const rest = yield* Effect.flip(client.requestDecoded("GET /probe", {}, S.String))
        assert.strictEqual(rest.kind, "Decode")
        assert.strictEqual(rest.operation, "GET /probe")
        assert.strictEqual(rest.reason, "fixture did not match its schema")
        const graphql = yield* Effect.flip(client.graphql(doc, {}))
        assert.strictEqual(graphql.kind, "Decode")
        assert.strictEqual(graphql.operation, "probe")
        assert.strictEqual(graphql.reason, "fixture did not match its schema")
      })
    )
  })
})
