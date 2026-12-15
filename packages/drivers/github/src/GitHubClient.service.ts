/**
 * The typed GitHub transport service: one route-keyed request, paginated reads, owned GraphQL documents and rate-limit
 * observation, plus the layers and test doubles that provide it.
 *
 * **Details**
 *
 * This module imports `@octokit/core` and nothing heavier. Token and configuration layers live here; the GitHub App
 * layer lives in `GitHubApp`, so a consumer that only authenticates with a token never links the JWT signer.
 * `layerTest` and `layerFixture` are the in-memory doubles, and the fixture double pages through the same engine the
 * live client uses.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import { GitHubError } from "./GitHubError.rules.ts"
import type { GraphQLDocument } from "./GraphQL.schema.ts"
import { GitHubGraphQLError } from "./GraphQL.schema.ts"
import { RateLimitCredential, RateLimitSnapshot, RetryPolicy, RetryPolicySchema } from "./Resilience.service.ts"
import type * as Rest from "./Rest.schema.ts"
import type { PageOptions } from "./Rest.schema.ts"
import { FetchFunction } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { makeTransport } from "./internal/octokit.ts"
import * as Pages from "./internal/paginate.ts"
import { perPageOf } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

class FixtureError extends S.TaggedError<FixtureError, { readonly brand: unique symbol }>(
  $I.id("GitHubClientFixtureError")
)(
  "FixtureError",
  {
    message: S.String.pipe(
      S.annotateKey({ description: "The requested route or GraphQL document missing from the fixture." })
    )
  },
  { description: "A GitHubClient fixture has no response for the requested operation." }
) {}

/**
 * The typed GitHub transport: one request, one paginated read, one GraphQL document, and whatever the rate-limit
 * headers last said.
 *
 * **Details**
 *
 * Every member is an `Effect`, a `Stream`, or a function returning one, the rule that keeps `layerTest` useful. That
 * includes `rateLimit`, which is an `Effect`-valued property rather than a getter for exactly this reason.
 *
 * Every member that takes two values or more is dual: the data-first form takes the route (or the document) first as
 * `self`, the data-last form returns a function of it.
 *
 * @category services
 */
export interface GitHubClientShape {
  /**
   * Run an owned GraphQL document and decode its answer.
   *
   * **Details**
   *
   * Data-first `graphql(document, variables)`; data-last `graphql(variables)(document)`.
   */
  readonly graphql: {
    /**
     * Data-last: the variables first, then the document.
     *
     * **Example** (Run a document given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     * import { GraphQLDocument } from "@beep/github/GraphQL"
     *
     * const viewer = GraphQLDocument.make({
     *   name: "viewer",
     *   document: "query { viewer { login } }",
     *   response: S.Struct({ viewer: S.Struct({ login: S.String }) })
     * })<Record<string, never>>()
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   return yield* client.graphql({})(viewer)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, V extends Record<string, unknown>>(
      variables: V
    ): (self: GraphQLDocument<A, V>) => Effect.Effect<A, GitHubGraphQLError>
    /**
     * Data-first: the document and its variables in one call.
     *
     * **Example** (Run an owned document)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     * import { GraphQLDocument } from "@beep/github/GraphQL"
     *
     * const viewer = GraphQLDocument.make({
     *   name: "viewer",
     *   document: "query { viewer { login } }",
     *   response: S.Struct({ viewer: S.Struct({ login: S.String }) })
     * })<Record<string, never>>()
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   const answer = yield* client.graphql(viewer, {})
     *   return answer.viewer.login
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, V extends Record<string, unknown>>(
      self: GraphQLDocument<A, V>,
      variables: V
    ): Effect.Effect<A, GitHubGraphQLError>
  }

  /**
   * Collect every page of a paginating route, as far as the page options say.
   *
   * **Details**
   *
   * Data-first `paginate(route, params, options)`; data-last `paginate(params, options)(route)`. `PageOptions.all`
   * reads every page 100 at a time; `PageOptions.first(n)` reads one page of `n`.
   *
   * **Gotchas**
   *
   * Handing this a non-paginating route is a compile error. A single `request` against a paginating route returns
   * its first page only, so a collection read that way looks complete and is silently truncated.
   *
   * The result is always the item array: octokit's paginator unwraps a `{ total_count, items }` envelope, and a
   * collection GitHub answers without its array key comes back empty.
   */
  readonly paginate: {
    /**
     * Data-last: the parameters and page options first, then the route.
     *
     * **Example** (Collect every open pull request, route given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     * import { PageOptions } from "@beep/github/Rest"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   const openPulls = client.paginate({ owner: "o", repo: "r", state: "open" }, PageOptions.all)
     *   return yield* openPulls("GET /repos/{owner}/{repo}/pulls")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <R extends Rest.PaginatingRoute>(
      params: Rest.Params<R>,
      options: PageOptions
    ): (self: R) => Effect.Effect<ReadonlyArray<Rest.Item<R>>, GitHubError>
    /**
     * Data-first: the route, its parameters and the page options in one call.
     *
     * **Example** (Collect every open pull request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     * import { PageOptions } from "@beep/github/Rest"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   return yield* client.paginate(
     *     "GET /repos/{owner}/{repo}/pulls",
     *     { owner: "o", repo: "r", state: "open" },
     *     PageOptions.all
     *   )
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <R extends Rest.PaginatingRoute>(
      self: R,
      params: Rest.Params<R>,
      options: PageOptions
    ): Effect.Effect<ReadonlyArray<Rest.Item<R>>, GitHubError>
  }

  /**
   * The same traversal as a `Stream`, for when the caller decides where to stop.
   *
   * **Details**
   *
   * Data-first `paginateStream(route, params, options)`; data-last `paginateStream(params, options)(route)`. Lazy in
   * requests: a downstream `Stream.take` stops the walk rather than filtering pages that were already fetched.
   */
  readonly paginateStream: {
    /**
     * Data-last: the parameters and page options first, then the route.
     *
     * **Example** (Stream the issues of a repository, route given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Stream from "effect/Stream"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     * import { PageOptions } from "@beep/github/Rest"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   const issues = client.paginateStream({ owner: "o", repo: "r" }, PageOptions.all)
     *   return yield* Stream.runCollect(Stream.take(issues("GET /repos/{owner}/{repo}/issues"), 5))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <R extends Rest.PaginatingRoute>(
      params: Rest.Params<R>,
      options: PageOptions
    ): (self: R) => Stream.Stream<Rest.Item<R>, GitHubError>
    /**
     * Data-first: the route, its parameters and the page options in one call.
     *
     * **Example** (Stream the first five issues of a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Stream from "effect/Stream"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     * import { PageOptions } from "@beep/github/Rest"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   const issues = client.paginateStream("GET /repos/{owner}/{repo}/issues", { owner: "o", repo: "r" }, PageOptions.all)
     *   return yield* Stream.runCollect(Stream.take(issues, 5))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <R extends Rest.PaginatingRoute>(
      self: R,
      params: Rest.Params<R>,
      options: PageOptions
    ): Stream.Stream<Rest.Item<R>, GitHubError>
  }

  /**
   * What GitHub's rate-limit headers said on the most recent response.
   *
   * **Gotchas**
   *
   * Observation, not policy: nothing here throttles on your behalf. The client retries a rate-limited failure with
   * GitHub's own advised delay, and a caller that wants to pace itself reads this.
   */
  readonly rateLimit: Effect.Effect<O.Option<RateLimitSnapshot>>

  /**
   * One request. The route types both the parameters and the returned `data`.
   *
   * **Details**
   *
   * Data-first `request(route, params)`; data-last `request(params)(route)`.
   */
  readonly request: {
    /**
     * Data-last: the parameters first, then the route.
     *
     * **Example** (Read a repository, route given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   const readRepo = client.request({ owner: "o", repo: "r" })
     *   const repo = yield* readRepo("GET /repos/{owner}/{repo}")
     *   return repo.default_branch
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <R extends Rest.Route>(params: Rest.Params<R>): (self: R) => Effect.Effect<Rest.Data<R>, GitHubError>
    /**
     * Data-first: the route and its parameters in one call.
     *
     * **Example** (Read the default branch with a typed request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   const repo = yield* client.request("GET /repos/{owner}/{repo}", { owner: "o", repo: "r" })
     *   return repo.default_branch
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <R extends Rest.Route>(self: R, params: Rest.Params<R>): Effect.Effect<Rest.Data<R>, GitHubError>
  }

  /**
   * A route GitHub does not describe in its OpenAPI schema, or one whose live shape differs from it.
   *
   * **Details**
   *
   * Data-first `requestDecoded(route, params, schema)`; data-last `requestDecoded(params, schema)(route)`.
   *
   * The `schema` is mandatory. This is an escape hatch from the route table, never from typing: the payload still
   * arrives decoded, and a shape mismatch fails as kind `Decode` rather than surfacing as a value nobody checked.
   */
  readonly requestDecoded: {
    /**
     * Data-last: the parameters and the schema first, then the route.
     *
     * **Example** (Decode an undescribed route, route given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   const readZen = client.requestDecoded({}, S.String)
     *   return yield* readZen("GET /zen")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(
      params: Record<string, unknown> & Rest.RequestExtras.Encoded,
      schema: S.Codec<A, I>
    ): (self: string) => Effect.Effect<A, GitHubError>
    /**
     * Data-first: the route, its parameters and the schema in one call.
     *
     * **Example** (Decode an undescribed route)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { GitHubClientShape } from "@beep/github/GitHubClient"
     * import { GitHubClient } from "@beep/github/GitHubClient"
     *
     * const program = Effect.gen(function* () {
     *   const client: GitHubClientShape = yield* GitHubClient
     *   return yield* client.requestDecoded("GET /zen", {}, S.String)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(
      self: string,
      params: Record<string, unknown> & Rest.RequestExtras.Encoded,
      schema: S.Codec<A, I>
    ): Effect.Effect<A, GitHubError>
  }
}

/**
 * How a GitHub client layer is built.
 *
 * **Details**
 *
 * Service options rather than wire data: `fetch` is a function and `token` a `Redacted`, so nothing here is ever
 * decoded from JSON. Every field's encoded side equals its decoded side, and the layers take
 * {@link GitHubClientOptions.Encoded} so a caller passes an object literal. `retry` defaults to
 * `RetryPolicy.default`; `"Off"` disables it.
 *
 * **Example** (Describe a token client without retries)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 *
 * import { GitHubClientOptions } from "@beep/github/GitHubClient"
 *
 * GitHubClientOptions.make({ token: Redacted.make("example-token"), retry: "Off" }).retry // => "Off"
 * ```
 *
 * @category models
 */
export class GitHubClientOptions extends S.Opaque<GitHubClientOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    baseUrl: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "A GitHub Enterprise API root, e.g. `https://github.acme.com/api/v3`." })
    ),
    /**
     * A replacement for the global `fetch`: octokit's own documented hook, and the seam a test drives the real request
     * path through.
     */
    fetch: S.optionalKey(FetchFunction).pipe(S.annotateKey({ description: "A replacement for the global fetch." })),
    retry: S.optionalKey(S.Union([RetryPolicySchema, S.Literal("Off")])).pipe(
      S.annotateKey({ description: 'Retry behavior. Defaults to RetryPolicy.default; "Off" disables it.' })
    ),
    token: S.Redacted(S.String).pipe(S.annotateKey({ description: "The token every request authenticates with." })),
    userAgent: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Appended to octokit's own user agent." })),
    /**
     * Carried verbatim on every rate-limit observation the transport hands to the sink. The driver never parses or
     * composes it and never sends it in a header. It must never be a token.
     */
    budgetLabel: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "An opaque, non-secret label naming whose rate-limit budget this client spends."
      })
    ),
    /**
     * Absent means derived: a non-empty token is `Token`, an empty one `Unauthenticated`. Only an App JWT client needs
     * to say `AppJwt`.
     */
    credential: S.optionalKey(RateLimitCredential).pipe(
      S.annotateKey({ description: "The kind of credential the token is, for rate-limit observations." })
    )
  }).pipe($I.annotate("GitHubClientOptions", { description: "How a GitHub client layer is built." }))
) {}

export declare namespace GitHubClientOptions {
  /**
   * {@link GitHubClientOptions} as it is encoded: the plain, unbranded options the client layers accept.
   *
   * @category models
   */
  export interface Encoded {
    readonly baseUrl?: string
    readonly fetch?: FetchFunction.Encoded
    readonly retry?: RetryPolicySchema.Encoded | "Off"
    readonly token: Redacted.Redacted<string>
    readonly userAgent?: string
    readonly budgetLabel?: string
    readonly credential?: RateLimitCredential.Encoded
  }
}

/**
 * Which GitHubClient member a fixture call used.
 *
 * **Example** (Recognise a recorded call kind)
 *
 * ```ts
 * import { RecordedCallKind } from "@beep/github/GitHubClient"
 *
 * RecordedCallKind.is.paginate("paginate") // => true
 * ```
 *
 * @category models
 */
// literal-case: each word is the name of the GitHubClientShape member the call used
export const RecordedCallKind = LiteralKit(["request", "requestDecoded", "paginate", "graphql"]).pipe(
  $I.annotate("RecordedCallKind", { description: "Which GitHubClient member a fixture call used." })
)

export type RecordedCallKind = typeof RecordedCallKind.Type

export declare namespace RecordedCallKind {
  /**
   * {@link RecordedCallKind} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "request" | "requestDecoded" | "paginate" | "graphql"
}

/**
 * One call served by GitHubClient.layerFixture.
 *
 * **Example** (Record a request call)
 *
 * ```ts
 * import { RecordedCall } from "@beep/github/GitHubClient"
 *
 * RecordedCall.make({ kind: "request", route: "GET /repos/{owner}/{repo}", params: { owner: "o" } }).kind // => "request"
 * ```
 *
 * @category models
 */
export class RecordedCall extends S.Opaque<RecordedCall, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: RecordedCallKind.pipe(S.annotateKey({ description: "Which client member was called." })),
    params: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "The params (or GraphQL variables) the call was made with." })
    ),
    perPage: S.optionalKey(S.Int).pipe(
      S.annotateKey({ description: "The page size asked for; paginated reads only." })
    ),
    route: S.String.pipe(S.annotateKey({ description: "The route literal, or the document name for graphql." }))
  }).pipe($I.annotate("RecordedCall", { description: "One call served by GitHubClient.layerFixture." }))
) {}

export declare namespace RecordedCall {
  /**
   * {@link RecordedCall} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: RecordedCallKind.Encoded
    readonly params: { readonly [x: string]: unknown }
    readonly perPage?: number
    readonly route: string
  }
}

type PaginateFixtures = {
  readonly [R in Rest.PaginatingRoute]?: Result.Result<ReadonlyArray<Rest.Item<R>>, GitHubError>
}

type RequestFixtures = { readonly [R in Rest.Route]?: Result.Result<Rest.Data<R>, GitHubError> }

const PaginateFixturesSchema = S.declare((u: unknown): u is PaginateFixtures => P.isObject(u)).pipe(
  $I.annotate("PaginateFixtures", { description: "Recorded paginated collections, keyed by route." })
)

const RequestFixturesSchema = S.declare((u: unknown): u is RequestFixtures => P.isObject(u)).pipe(
  $I.annotate("RequestFixtures", { description: "Recorded request payloads, keyed by route." })
)

const RateLimitSnapshotValue = S.declare((u: unknown): u is RateLimitSnapshot => u instanceof RateLimitSnapshot).pipe(
  $I.annotate("RateLimitSnapshotValue", { description: "A constructed RateLimitSnapshot, kept as is." })
)

const RecordedCalls = S.declare((u: unknown): u is Array<RecordedCall> => A.isArray(u)).pipe(
  $I.annotate("RecordedCalls", { description: "The mutable log a fixture appends each served call to." })
)

/**
 * What a fixture does for an operation it has no entry for.
 *
 * **Details**
 *
 * `Die` (the default) is a defect naming the route, loud in every consumer. `Fail` fails with
 * `GitHubError.notFound`. `Empty` serves no items for a paginated read; single requests fail with
 * `GitHubError.notFound`, since no value is empty for every response type.
 *
 * **Example** (Pick the forgiving policy)
 *
 * ```ts
 * import { UnstubbedPolicy } from "@beep/github/GitHubClient"
 *
 * UnstubbedPolicy.Enum.Empty // => "Empty"
 * ```
 *
 * @category models
 */
export const UnstubbedPolicy = LiteralKit(["Die", "Fail", "Empty"]).pipe(
  $I.annotate("UnstubbedPolicy", { description: "What a fixture does for an operation it has no entry for." })
)

export type UnstubbedPolicy = typeof UnstubbedPolicy.Type

export declare namespace UnstubbedPolicy {
  /**
   * {@link UnstubbedPolicy} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Die" | "Fail" | "Empty"
}

/**
 * A recorded response table for GitHubClient.layerFixture.
 *
 * **Details**
 *
 * A test-double table rather than wire data: the route-keyed entries hold `Result` values and `requested` is a
 * mutable log the fixture appends to. Every field's encoded side equals its decoded side, and
 * {@link GitHubClient.layerFixture} takes {@link GitHubFixtures.Encoded}, so a suite passes an object literal and
 * keeps its own reference to `requested`.
 *
 * A recorded `Result.fail(GitHubError)` is the response: the call fails with it. That is how a suite stubs a 404 or a
 * rate limit deliberately, rather than relying on a route's absence; absence is a wiring mistake and `unstubbed`
 * treats it as such (`Die` unless it says otherwise). `graphql` ignores `unstubbed` and always dies: its payload is
 * decoded against the document's schema, so there is no empty value that would satisfy it.
 *
 * A call is recorded before its fixture is looked up, so a call that finds no entry or a recorded failure still
 * appears in `requested`: a suite can tell "never called" from "called and failed".
 *
 * **Example** (Describe an empty fixture table)
 *
 * ```ts
 * import { GitHubFixtures } from "@beep/github/GitHubClient"
 *
 * GitHubFixtures.make({ unstubbed: "Empty" }).unstubbed // => "Empty"
 * ```
 *
 * @category models
 */
export class GitHubFixtures extends S.Opaque<GitHubFixtures, { readonly brand: unique symbol }>()(
  S.Struct({
    graphql: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({ description: "Keyed by document name; the value is the raw payload to decode." })
    ),
    paginate: S.optionalKey(PaginateFixturesSchema).pipe(
      S.annotateKey({
        description: "Keyed by route; each entry is the whole collection or the failure the read fails with."
      })
    ),
    rateLimit: S.optionalKey(RateLimitSnapshotValue).pipe(S.annotateKey({ description: "What rateLimit answers." })),
    request: S.optionalKey(RequestFixturesSchema).pipe(
      S.annotateKey({
        description: "Keyed by route; each entry is the route's complete data payload or the failure it answers."
      })
    ),
    requestDecoded: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({ description: "Raw responses for schema-decoded routes, keyed by route." })
    ),
    requested: S.optionalKey(RecordedCalls).pipe(
      S.annotateKey({ description: "Every call the fixture served, in order. Populated as the test runs." })
    ),
    unstubbed: S.optionalKey(UnstubbedPolicy).pipe(
      S.annotateKey({ description: 'What a route with no fixture entry does. Defaults to "Die".' })
    )
  }).pipe($I.annotate("GitHubFixtures", { description: "A recorded response table for GitHubClient.layerFixture." }))
) {}

export declare namespace GitHubFixtures {
  /**
   * {@link GitHubFixtures} as it is encoded: the plain, unbranded table {@link GitHubClient.layerFixture} accepts.
   *
   * @category models
   */
  export interface Encoded {
    readonly graphql?: { readonly [x: string]: unknown }
    readonly paginate?: PaginateFixtures
    readonly rateLimit?: RateLimitSnapshot
    readonly request?: RequestFixtures
    readonly requestDecoded?: { readonly [x: string]: unknown }
    readonly requested?: Array<RecordedCall>
    readonly unstubbed?: UnstubbedPolicy.Encoded
  }
}

type ClientShapeOptions = Omit<GitHubClientOptions.Encoded, "token"> & {
  readonly token?: Redacted.Redacted<string> | undefined
}

type ConfigOptions = Omit<GitHubClientOptions.Encoded, "token"> & { readonly name?: string | undefined }

const resolvePolicy = (retry: RetryPolicy | "Off" | undefined): RetryPolicy =>
  P.isUndefined(retry) ? RetryPolicy.default : P.isString(retry) ? RetryPolicy.none : retry

const unstubbed = unstubbedFor(
  UnstubbedTarget.make({
    service: "GitHubClient",
    hint: "pass an override, or use GitHubClient.layerFixture for recorded responses"
  })
)

/**
 * The typed GitHub API client.
 *
 * **Details**
 *
 * The route is the key. `@octokit/types` generates a map from GitHub's OpenAPI description that carries every
 * endpoint's parameter and response shapes, and `@octokit/core`'s `request` already consumes it, so a caller writes a
 * route literal and gets both sides typed, with no callback, no type parameter to invent, and no cast.
 *
 * **Example** (Read the latest release tag with token authentication)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Redacted from "effect/Redacted"
 *
 * import { GitHubClient } from "@beep/github/GitHubClient"
 *
 * const program = Effect.gen(function* () {
 *   const client = yield* GitHubClient
 *   const release = yield* client.request("GET /repos/{owner}/{repo}/releases/latest", {
 *     owner: "effect-ts",
 *     repo: "effect"
 *   })
 *   return release.tag_name
 * })
 *
 * const layer = GitHubClient.layerFromToken({ token: Redacted.make("ghp_example") })
 * Effect.isEffect(program.pipe(Effect.provide(layer))) // => true
 * ```
 *
 * @category services
 */
export class GitHubClient extends Context.Service<GitHubClient, GitHubClientShape>()($I.id("GitHubClient")) {
  /**
   * A client authenticated with a token you already hold.
   *
   * **Details**
   *
   * A consumer that only ever authenticates with a token never links the GitHub App JWT signer, because the
   * App-authenticated layer lives in `GitHubApp` rather than as a third static here.
   *
   * **Example** (Construct a token client layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as Redacted from "effect/Redacted"
   *
   * import { GitHubClient } from "@beep/github/GitHubClient"
   *
   * Layer.isLayer(GitHubClient.layerFromToken({ token: Redacted.make("example-token") })) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerFromToken = (options: GitHubClientOptions.Encoded): Layer.Layer<GitHubClient> =>
    Layer.effect(GitHubClient, makeClientShape(options))

  /**
   * A client authenticated from configuration, `GITHUB_TOKEN` unless `options.name` names another key.
   *
   * **Details**
   *
   * Reads through the ambient `ConfigProvider`, not the process environment, so a test provides a provider instead
   * of mutating the environment. Construction fails with `ConfigError` when no token is configured.
   *
   * **Example** (Construct a configured client layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubClient } from "@beep/github/GitHubClient"
   *
   * Layer.isLayer(GitHubClient.layerFromConfig({ name: "MY_TOKEN" })) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerFromConfig = (options?: ConfigOptions): Layer.Layer<GitHubClient, Config.ConfigError> =>
    Layer.effect(GitHubClient, makeFromConfig(P.isUndefined(options) ? {} : options))

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Gotchas**
   *
   * No member but `rateLimit` (which answers none) has an honest default. A fabricated response, an empty list or a
   * made-up sha, would leak into the code under test as fact, so the double fails loudly instead. For recorded
   * responses that page for real, use {@link GitHubClient.layerFixture}.
   *
   * **Example** (Read test-double rate-limit observation)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import { GitHubClient } from "@beep/github/GitHubClient"
   *
   * O.isNone(Effect.runSync(GitHubClient.makeTest().rateLimit)) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitHubClientShape>): GitHubClientShape => {
    const given: Partial<GitHubClientShape> = P.isUndefined(overrides) ? {} : overrides
    const graphql: GitHubClientShape["graphql"] = P.isUndefined(given.graphql)
      ? dual(2, (_document: unknown, _variables: unknown) => Effect.die(unstubbed("graphql")))
      : given.graphql
    const paginate: GitHubClientShape["paginate"] = P.isUndefined(given.paginate)
      ? dual(3, (_route: string, _params: unknown, _options: PageOptions) => Effect.die(unstubbed("paginate")))
      : given.paginate
    const paginateStream: GitHubClientShape["paginateStream"] = P.isUndefined(given.paginateStream)
      ? dual(3, (_route: string, _params: unknown, _options: PageOptions) => Stream.die(unstubbed("paginateStream")))
      : given.paginateStream
    const rateLimit: GitHubClientShape["rateLimit"] = P.isUndefined(given.rateLimit)
      ? Effect.succeedNone
      : given.rateLimit
    const request: GitHubClientShape["request"] = P.isUndefined(given.request)
      ? dual(2, (_route: string, _params: unknown) => Effect.die(unstubbed("request")))
      : given.request
    const requestDecoded: GitHubClientShape["requestDecoded"] = P.isUndefined(given.requestDecoded)
      ? dual(3, (_route: string, _params: unknown, _schema: unknown) => Effect.die(unstubbed("requestDecoded")))
      : given.requestDecoded
    return { graphql, paginate, paginateStream, rateLimit, request, requestDecoded }
  }

  /**
   * {@link GitHubClient.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a client test double)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubClient } from "@beep/github/GitHubClient"
   *
   * Layer.isLayer(GitHubClient.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitHubClientShape>): Layer.Layer<GitHubClient> =>
    Layer.sync(GitHubClient, () => {
      const shape = GitHubClient.makeTest(overrides)
      const graphql: GitHubClientShape["graphql"] = shape.graphql
      const paginate: GitHubClientShape["paginate"] = shape.paginate
      const paginateStream: GitHubClientShape["paginateStream"] = shape.paginateStream
      const rateLimit: GitHubClientShape["rateLimit"] = shape.rateLimit
      const request: GitHubClientShape["request"] = shape.request
      const requestDecoded: GitHubClientShape["requestDecoded"] = shape.requestDecoded
      return GitHubClient.of({ graphql, paginate, paginateStream, rateLimit, request, requestDecoded })
    })

  /**
   * A double over recorded responses that pages them for real.
   *
   * **Details**
   *
   * It reimplements no behavior: it builds a page source over the recorded array and hands it to the same pagination
   * engine the live client uses, so `perPage` and `maxPages` cannot behave differently here than in production.
   * `fixtures.requested` is appended to as the test runs, so a suite can assert which routes were walked and at what
   * page size.
   *
   * **Example** (Provide recorded client responses)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubClient } from "@beep/github/GitHubClient"
   *
   * Layer.isLayer(GitHubClient.layerFixture({ paginate: {}, unstubbed: "Empty" })) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerFixture = (fixtures: GitHubFixtures.Encoded): Layer.Layer<GitHubClient> =>
    Layer.sync(GitHubClient, () => {
      const shape = makeFixture(fixtures)
      const graphql: GitHubClientShape["graphql"] = shape.graphql
      const paginate: GitHubClientShape["paginate"] = shape.paginate
      const paginateStream: GitHubClientShape["paginateStream"] = shape.paginateStream
      const rateLimit: GitHubClientShape["rateLimit"] = shape.rateLimit
      const request: GitHubClientShape["request"] = shape.request
      const requestDecoded: GitHubClientShape["requestDecoded"] = shape.requestDecoded
      return GitHubClient.of({ graphql, paginate, paginateStream, rateLimit, request, requestDecoded })
    })
}

/**
 * Builds the live shape over a constructed transport.
 *
 * **Details**
 *
 * Exported for `GitHubApp`, which builds clients of its own: one speaking as the app (JWT), one as an installation,
 * and one unauthenticated for the bot-user lookup that rejects an app JWT. The token is optional here for that last
 * one; the public layers always pass one.
 *
 * **Example** (Construct a live client shape)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { makeClientShape } from "@beep/github/GitHubClient"
 *
 * Effect.isEffect(makeClientShape({ retry: "Off" })) // => true
 * ```
 *
 * @category constructors
 */
export const makeClientShape = Effect.fn("GitHubClient.makeClientShape")(function* (
  options: ClientShapeOptions
): Effect.fn.Return<GitHubClientShape> {
  const transport = yield* makeTransport({
    retry: resolvePolicy(options.retry),
    ...O.getSomesStruct({
      token: O.fromUndefinedOr(options.token),
      baseUrl: O.fromUndefinedOr(options.baseUrl),
      userAgent: O.fromUndefinedOr(options.userAgent),
      fetch: O.fromUndefinedOr(options.fetch),
      budgetLabel: O.fromUndefinedOr(options.budgetLabel),
      credential: O.fromUndefinedOr(options.credential)
    })
  })

  const request: GitHubClientShape["request"] = dual(
    2,
    Effect.fn("GitHubClient.request")(function* <R extends Rest.Route>(
      route: R,
      params: Rest.Params<R>
    ): Effect.fn.Return<Rest.Data<R>, GitHubError> {
      const response = yield* transport.request<Rest.Data<R>>(route, route, { ...params })
      return response.data
    })
  )

  const requestDecoded: GitHubClientShape["requestDecoded"] = dual(
    3,
    Effect.fn("GitHubClient.requestDecoded")(function* <A, I>(
      route: string,
      params: Record<string, unknown> & Rest.RequestExtras.Encoded,
      schema: S.Codec<A, I>
    ): Effect.fn.Return<A, GitHubError> {
      const response = yield* transport.request<unknown>(route, route, params)
      return yield* S.decodeUnknownEffect(schema)(response.data).pipe(
        Effect.mapError((cause) => GitHubError.decode(route, { reason: "response did not match its schema", cause }))
      )
    })
  )

  const paginateStream: GitHubClientShape["paginateStream"] = dual(
    3,
    <R extends Rest.PaginatingRoute>(
      route: R,
      params: Rest.Params<R>,
      options: PageOptions
    ): Stream.Stream<Rest.Item<R>, GitHubError> =>
      Pages.paginate(
        () => transport.pageSource<Rest.Item<R>>(route, route, { per_page: perPageOf(options), ...params }),
        options.maxPages
      )
  )

  const paginate: GitHubClientShape["paginate"] = dual(
    3,
    Effect.fn("GitHubClient.paginate")(function* <R extends Rest.PaginatingRoute>(
      route: R,
      params: Rest.Params<R>,
      options: PageOptions
    ): Effect.fn.Return<ReadonlyArray<Rest.Item<R>>, GitHubError> {
      return yield* Stream.runCollect(paginateStream(route, params, options))
    })
  )

  const graphql: GitHubClientShape["graphql"] = dual(
    2,
    Effect.fn("GitHubClient.graphql")(function* <A, V extends Record<string, unknown>>(
      document: GraphQLDocument<A, V>,
      variables: V
    ): Effect.fn.Return<A, GitHubGraphQLError> {
      const raw = yield* transport.graphql(document.name, document.document, document.encodeVariables(variables))
      return yield* document
        .decode(raw)
        .pipe(
          Effect.mapError((cause) =>
            GitHubGraphQLError.decode(document.name, { reason: "response did not match its schema", cause })
          )
        )
    })
  )

  const rateLimit: GitHubClientShape["rateLimit"] = transport.rateLimit

  return { graphql, paginate, paginateStream, rateLimit, request, requestDecoded }
})

const makeFromConfig = Effect.fn("GitHubClient.layerFromConfig")(function* (
  options: ConfigOptions
): Effect.fn.Return<GitHubClientShape, Config.ConfigError> {
  const token = yield* Config.Redacted(P.isUndefined(options.name) ? "GITHUB_TOKEN" : options.name)
  return yield* makeClientShape({ ...options, token })
})

const policyOf = (fixtures: GitHubFixtures.Encoded): UnstubbedPolicy =>
  P.isUndefined(fixtures.unstubbed) ? UnstubbedPolicy.Enum.Die : fixtures.unstubbed

const makeFixture = (fixtures: GitHubFixtures.Encoded): GitHubClientShape => {
  const requested = fixtures.requested
  const policy = policyOf(fixtures)

  const missing: {
    (route: string): (method: string) => Effect.Effect<never, GitHubError>
    (method: string, route: string): Effect.Effect<never, GitHubError>
  } = dual(2, (method: string, route: string): Effect.Effect<never, GitHubError> =>
    UnstubbedPolicy.match(policy, {
      Die: () => Effect.die(FixtureError.make({ message: `${method}: no fixture for ${route}` })),
      Empty: () => Effect.fail(GitHubError.notFound(method, `fixture for ${route}`)),
      Fail: () => Effect.fail(GitHubError.notFound(method, `fixture for ${route}`))
    })
  )

  const paginateStream: GitHubClientShape["paginateStream"] = dual(
    3,
    <R extends Rest.PaginatingRoute>(
      route: R,
      params: Rest.Params<R>,
      options: PageOptions
    ): Stream.Stream<Rest.Item<R>, GitHubError> => {
      const perPage = perPageOf(options)
      requested?.push(RecordedCall.make({ kind: "paginate", route, params: { ...params }, perPage }))
      const recorded: Result.Result<ReadonlyArray<Rest.Item<R>>, GitHubError> | undefined = fixtures.paginate?.[route]
      if (P.isUndefined(recorded)) {
        return UnstubbedPolicy.match(policy, {
          Die: (): Stream.Stream<Rest.Item<R>, GitHubError> =>
            Stream.die(FixtureError.make({ message: `GitHubClient.paginate: no fixture for ${route}` })),
          Empty: (): Stream.Stream<Rest.Item<R>, GitHubError> => Stream.empty,
          Fail: (): Stream.Stream<Rest.Item<R>, GitHubError> =>
            Stream.fail(GitHubError.notFound("GitHubClient.paginate", `fixture for ${route}`))
        })
      }
      if (Result.isFailure(recorded)) return Stream.fail(recorded.failure)
      return Pages.paginate(() => Pages.fromArray(recorded.success, perPage), options.maxPages)
    }
  )

  const paginate: GitHubClientShape["paginate"] = dual(
    3,
    <R extends Rest.PaginatingRoute>(
      route: R,
      params: Rest.Params<R>,
      options: PageOptions
    ): Effect.Effect<ReadonlyArray<Rest.Item<R>>, GitHubError> =>
      Stream.runCollect(paginateStream(route, params, options))
  )

  const request: GitHubClientShape["request"] = dual(
    2,
    <R extends Rest.Route>(route: R, params: Rest.Params<R>): Effect.Effect<Rest.Data<R>, GitHubError> => {
      requested?.push(RecordedCall.make({ kind: "request", route, params: { ...params } }))
      const data: Result.Result<Rest.Data<R>, GitHubError> | undefined = fixtures.request?.[route]
      return P.isUndefined(data) ? missing("GitHubClient.request", route) : Effect.fromResult(data)
    }
  )

  const requestDecoded: GitHubClientShape["requestDecoded"] = dual(
    3,
    <A, I>(route: string, params: Record<string, unknown>, schema: S.Codec<A, I>): Effect.Effect<A, GitHubError> => {
      requested?.push(RecordedCall.make({ kind: "requestDecoded", route, params }))
      const data = fixtures.requestDecoded?.[route]
      if (P.isUndefined(data)) return missing("GitHubClient.requestDecoded", route)
      if (GitHubError.is(data)) return Effect.fail(data)
      return S.decodeUnknownEffect(schema)(data).pipe(
        Effect.mapError((cause) => GitHubError.decode(route, { reason: "fixture did not match its schema", cause }))
      )
    }
  )

  const graphql: GitHubClientShape["graphql"] = dual(
    2,
    <A, V extends Record<string, unknown>>(
      document: GraphQLDocument<A, V>,
      variables: V
    ): Effect.Effect<A, GitHubGraphQLError> => {
      requested?.push(RecordedCall.make({ kind: "graphql", route: document.name, params: variables }))
      const raw = fixtures.graphql?.[document.name]
      return P.isUndefined(raw)
        ? Effect.die(
            FixtureError.make({ message: `GitHubClient.layerFixture: no graphql fixture for ${document.name}` })
          )
        : document
            .decode(raw)
            .pipe(
              Effect.mapError((cause) =>
                GitHubGraphQLError.decode(document.name, { reason: "fixture did not match its schema", cause })
              )
            )
    }
  )

  const rateLimit: GitHubClientShape["rateLimit"] = Effect.succeed(O.fromUndefinedOr(fixtures.rateLimit))

  return { graphql, paginate, paginateStream, rateLimit, request, requestDecoded }
}
