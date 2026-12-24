/**
 * Typed GitHub GraphQL: named documents whose response schema decides the
 * decoded type, and the error a failed GraphQL call raises.
 *
 * **Details**
 *
 * GraphQL answers differently from REST: a 200 response can still carry
 * failures, and it carries a list of them. `GitHubGraphQlError` keeps every
 * entry and shares `GitHubError`'s structural `kind`, while
 * `GraphQLDocument` ties a query to the schema its answer decodes against.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Effect from "effect/Effect"
import { dual, identity, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import * as O from "@beep/utils/Option"

import type { GitHubErrorDecodeDetails } from "./GitHubError.rules.ts"
import { GitHubErrorKind } from "./GitHubError.rules.ts"
import { ALREADY_EXISTS, asRecord, forbiddenKind, isServerFailure } from "./internal/failures.ts"
import { retryAfterMillisFrom } from "./internal/headers.ts"
import { $I } from "./internal/identity.ts"

/**
 * One entry from a GraphQL response's `errors` array.
 *
 * **Example** (Retain a GitHub error classification)
 *
 * ```ts
 * import { GraphQLErrorEntry } from "@beep/github/GraphQL"
 *
 * GraphQLErrorEntry.make({ message: "Missing repository", type: "NOT_FOUND" }).type // => "NOT_FOUND"
 * ```
 *
 * @see {@link GraphQLErrorEntry.Encoded} for the `message` and `type` fields
 * @category models
 */
export class GraphQLErrorEntry extends S.Opaque<GraphQLErrorEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    /** GitHub's prose. */
    message: S.String.pipe(S.annotateKey({ description: "GitHub's prose." })),
    /** GitHub's own classification, e.g. `"NOT_FOUND"` or `"FORBIDDEN"`. */
    type: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: 'GitHub\'s own classification, e.g. `"NOT_FOUND"` or `"FORBIDDEN"`.' })
    )
  }).pipe($I.annotate("GraphQLErrorEntry", { description: "One entry from a GraphQL response's `errors` array." }))
) {}

export declare namespace GraphQLErrorEntry {
  /**
   * {@link GraphQLErrorEntry} as it is encoded.
   *
   * @see {@link GraphQLErrorEntry} for the schema that checks the `message` and `type` fields
   * @category models
   */
  export interface Encoded {
    readonly message: string
    readonly type?: string
  }
}

const isRetryableKind = GitHubErrorKind.anyOf(["Transport", "RateLimited"])

/**
 * A GraphQL call failed.
 *
 * **Details**
 *
 * Separate from `GitHubError` because GraphQL genuinely answers differently:
 * a 200 response can still carry failures, and it carries a **list** of them.
 * `errors` carries every {@link GraphQLErrorEntry} GitHub reported, in order.
 *
 * **Example** (Classify a missing GraphQL resource)
 *
 * ```ts
 * import { GitHubGraphQlError } from "@beep/github/GraphQL"
 *
 * const thrown = { errors: [{ message: "Missing owner", type: "NOT_FOUND" }] }
 * GitHubGraphQlError.fromThrowable("ownerLogin", thrown, 0).kind // => "NotFound"
 * ```
 *
 * @see {@link GitHubGraphQlError.Encoded} for fields such as `_tag` and `kind`
 * @category errors
 */
export class GitHubGraphQlError extends S.TaggedError<GitHubGraphQlError, { readonly brand: unique symbol }>(
  $I.id("GitHubGraphQlError")
)(
  "GitHubGraphQlError",
  {
    /**
     * Structural routing, the same kinds as `GitHubError`'s.
     *
     * **Details**
     *
     * `AlreadyExists` exists here for the same reason it exists on the REST
     * error: it lets a caller make a create idempotent without lowercasing the
     * message and grepping it.
     */
    kind: GitHubErrorKind.pipe(
      S.annotateKey({ description: "Structural routing, the same kinds as `GitHubError`'s." })
    ),
    /** The document's name, e.g. `"linkedIssues"`, never the literal `"graphql"`. */
    operation: S.String.pipe(
      S.annotateKey({ description: 'The document\'s name, e.g. `"linkedIssues"`, never the literal `"graphql"`.' })
    ),
    /** Human-readable cause, for logs. */
    reason: S.String.pipe(S.annotateKey({ description: "Human-readable cause, for logs." })),
    /** Everything GitHub reported, in order. */
    errors: S.Array(GraphQLErrorEntry).pipe(S.annotateKey({ description: "Everything GitHub reported, in order." })),
    /** A server-advised delay in milliseconds, read only by the retry schedule. */
    retryAfterMillis: S.optionalKey(S.Int).pipe(
      S.annotateKey({ description: "A server-advised delay in milliseconds, read only by the retry schedule." })
    ),
    /** The underlying throwable, when one exists. */
    cause: S.optionalKey(S.Defect()).pipe(S.annotateKey({ description: "The underlying throwable, when one exists." }))
  },
  { description: "A GraphQL call failed." }
) {
  /**
   * Guards whether an unknown value is a {@link GitHubGraphQlError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Formats the operation and human-readable cause for logs.
   *
   * **Example** (Read a decode failure message)
   *
   * ```ts
   * import { GitHubGraphQlError } from "@beep/github/GraphQL"
   *
   * const error: GitHubGraphQlError = GitHubGraphQlError.decode("ownerLogin", { reason: "Invalid response" })
   * error.message // => "ownerLogin failed: Invalid response"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `${this.operation} failed: ${this.reason}`
  }

  /**
   * Whether retrying could plausibly succeed. Derived, like the REST error's.
   *
   * **Example** (Check a transport failure for retry)
   *
   * ```ts
   * import { GitHubGraphQlError } from "@beep/github/GraphQL"
   *
   * const error: GitHubGraphQlError = GitHubGraphQlError.fromThrowable("ownerLogin", "Offline", 0)
   * error.retryable // => true
   * ```
   *
   * @category predicates
   */
  get retryable(): boolean {
    return isRetryableKind(this.kind)
  }

  /**
   * A response arrived but did not match the document's declared schema.
   *
   * @category constructors
   */
  static readonly decode: {
    /**
     * Data-first: the document's name and what went wrong.
     *
     * **Example** (Build a response decoding failure)
     *
     * ```ts
     * import { GitHubGraphQlError } from "@beep/github/GraphQL"
     *
     * GitHubGraphQlError.decode("ownerLogin", { reason: "Invalid response" }).kind // => "Decode"
     * ```
     */
    (operation: string, details: GitHubErrorDecodeDetails): GitHubGraphQlError
    /**
     * Data-last: what went wrong, giving a function over the document's name.
     *
     * **Example** (Build a response decoding failure in a pipe)
     *
     * ```ts
     * import { GitHubGraphQlError } from "@beep/github/GraphQL"
     *
     * GitHubGraphQlError.decode({ reason: "Invalid response" })("ownerLogin").retryable // => false
     * ```
     */
    (details: GitHubErrorDecodeDetails): (operation: string) => GitHubGraphQlError
  } = dual(2, (operation: string, details: GitHubErrorDecodeDetails): GitHubGraphQlError =>
    GitHubGraphQlError.make({
      kind: "Decode",
      operation,
      reason: details.reason,
      errors: [],
      ...O.getSomesStruct({ cause: O.fromUndefinedOr(details.cause) })
    })
  )

  /**
   * Classify anything the GraphQL transport threw.
   *
   * **Details**
   *
   * octokit surfaces two different failures here: a `GraphqlResponseError`,
   * which is an HTTP 200 whose body carries `errors`, and an ordinary HTTP
   * failure with a `status`. Both arrive as throwables and both are read
   * structurally, for the same reason the REST classifier does it: the error
   * classes live in packages this one does not declare.
   *
   * @category constructors
   */
  static readonly fromThrowable: {
    /**
     * Data-first: the document's name, the throwable and the current time in milliseconds.
     *
     * **Example** (Classify an unauthorized HTTP response)
     *
     * ```ts
     * import { GitHubGraphQlError } from "@beep/github/GraphQL"
     *
     * GitHubGraphQlError.fromThrowable("ownerLogin", { status: 401, message: "Bad credentials" }, 0).kind
     * // => "Unauthorized"
     * ```
     */
    (operation: string, error: unknown, nowMillis: number): GitHubGraphQlError
    /**
     * Data-last: the throwable and the current time, giving a function over the document's name.
     *
     * **Example** (Classify a rate limit in a pipe)
     *
     * ```ts
     * import { GitHubGraphQlError } from "@beep/github/GraphQL"
     *
     * GitHubGraphQlError.fromThrowable({ status: 429, message: "Slow down" }, 0)("ownerLogin").kind // => "RateLimited"
     * ```
     */
    (error: unknown, nowMillis: number): (operation: string) => GitHubGraphQlError
  } = dual(3, (operation: string, error: unknown, nowMillis: number): GitHubGraphQlError => {
    const record = asRecord(error)
    const entries = readEntries(record?.errors)
    const reason = reasonOf(entries, record, error)
    const retryAfterMillis = retryAfterMillisFrom(headersOf(record), nowMillis)
    return GitHubGraphQlError.make({
      kind: classify(statusOf(record), entries, reason, retryAfterMillis),
      operation,
      reason,
      errors: entries,
      ...O.getSomesStruct({ retryAfterMillis: O.fromUndefinedOr(retryAfterMillis) }),
      cause: error
    })
  })
}

export declare namespace GitHubGraphQlError {
  /**
   * {@link GitHubGraphQlError} as it is encoded.
   *
   * @see {@link GitHubGraphQlError} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitHubGraphQlError"
    readonly kind: GitHubErrorKind.Encoded
    readonly operation: string
    readonly reason: string
    readonly errors: ReadonlyArray<GraphQLErrorEntry.Encoded>
    readonly retryAfterMillis?: number
    readonly cause?: S.Json
  }
}

type ThrownRecord = Record<string, unknown> | undefined

const describeThrowable = (value: unknown): string =>
  Result.try({ try: () => String(value), catch: () => "Unable to describe GitHub GraphQL failure" }).pipe(Result.merge)

const statusOf = (record: ThrownRecord): number | undefined => {
  const status = record?.status
  return P.isNumber(status) ? status : undefined
}

const headersOf = (record: ThrownRecord): ThrownRecord => {
  const topLevel = asRecord(record?.headers)
  return P.isUndefined(topLevel) ? asRecord(asRecord(record?.response)?.headers) : topLevel
}

const messageOf: {
  (record: ThrownRecord, thrown: unknown): string
  (thrown: unknown): (record: ThrownRecord) => string
} = dual(2, (record: ThrownRecord, thrown: unknown): string => {
  const message = record?.message
  return P.isString(message) ? message : describeThrowable(thrown)
})

const reasonOf: {
  (entries: ReadonlyArray<GraphQLErrorEntry>, record: ThrownRecord, thrown: unknown): string
  (record: ThrownRecord, thrown: unknown): (entries: ReadonlyArray<GraphQLErrorEntry>) => string
} = dual(3, (entries: ReadonlyArray<GraphQLErrorEntry>, record: ThrownRecord, thrown: unknown): string =>
  A.isReadonlyArrayNonEmpty(entries)
    ? pipe(
        entries,
        A.map((entry) => entry.message),
        A.join("; ")
      )
    : messageOf(record, thrown)
)

const readEntry = (raw: unknown): O.Option<GraphQLErrorEntry> => {
  const record = asRecord(raw)
  if (P.isUndefined(record)) return O.none()
  const message = record.message
  return O.some(
    GraphQLErrorEntry.make({
      message: P.isString(message) ? message : describeThrowable(raw),
      ...O.getSomesStruct({ type: O.liftPredicate(record.type, P.isString) })
    })
  )
}

const readEntries = (value: unknown): ReadonlyArray<GraphQLErrorEntry> => {
  if (!A.isArray(value)) return []
  const entries = A.map(value, readEntry)
  return A.getSomes(entries)
}

const ENTRY_KINDS_BY_PRECEDENCE: ReadonlyArray<readonly [ReadonlyArray<string>, GitHubErrorKind]> = [
  [["NOT_FOUND"], "NotFound"],
  [["FORBIDDEN", "UNAUTHORIZED"], "Unauthorized"],
  [["RATE_LIMITED"], "RateLimited"]
]

const hasEntryOfType: {
  (entries: ReadonlyArray<GraphQLErrorEntry>, types: ReadonlyArray<string>): boolean
  (types: ReadonlyArray<string>): (entries: ReadonlyArray<GraphQLErrorEntry>) => boolean
} = dual(2, (entries: ReadonlyArray<GraphQLErrorEntry>, types: ReadonlyArray<string>): boolean =>
  A.some(entries, (entry) => P.isNotUndefined(entry.type) && A.contains(types, entry.type))
)

const statusKind: {
  (status: number, retryAfterMillis: number | undefined): GitHubErrorKind
  (retryAfterMillis: number | undefined): (status: number) => GitHubErrorKind
} = dual(2, (status: number, retryAfterMillis: number | undefined): GitHubErrorKind =>
  Match.value(status).pipe(
    Match.when(404, (): GitHubErrorKind => "NotFound"),
    Match.when(401, (): GitHubErrorKind => "Unauthorized"),
    Match.when(429, (): GitHubErrorKind => "RateLimited"),
    Match.when(403, (): GitHubErrorKind => forbiddenKind(retryAfterMillis)),
    Match.when(isServerFailure, (): GitHubErrorKind => "Transport"),
    Match.orElse((): GitHubErrorKind => "Rejected")
  )
)

const statuslessKind = (entries: ReadonlyArray<GraphQLErrorEntry>): GitHubErrorKind =>
  A.isReadonlyArrayNonEmpty(entries) ? "Rejected" : "Transport"

const classify: {
  (
    status: number | undefined,
    entries: ReadonlyArray<GraphQLErrorEntry>,
    reason: string,
    retryAfterMillis: number | undefined
  ): GitHubErrorKind
  (
    entries: ReadonlyArray<GraphQLErrorEntry>,
    reason: string,
    retryAfterMillis: number | undefined
  ): (status: number | undefined) => GitHubErrorKind
} = dual(
  4,
  (
    status: number | undefined,
    entries: ReadonlyArray<GraphQLErrorEntry>,
    reason: string,
    retryAfterMillis: number | undefined
  ): GitHubErrorKind => {
    if (ALREADY_EXISTS.test(reason)) return "AlreadyExists"
    const byEntry = A.findFirst(ENTRY_KINDS_BY_PRECEDENCE, ([types]) => hasEntryOfType(entries, types))
    return O.match(byEntry, {
      onNone: () => (P.isUndefined(status) ? statuslessKind(entries) : statusKind(status, retryAfterMillis)),
      onSome: ([, kind]) => kind
    })
  }
)

interface GraphQLDocumentParts<A, V> {
  readonly name: string
  readonly document: string
  readonly decode: (raw: unknown) => Effect.Effect<A, S.SchemaError>
  readonly encodeVariables: (variables: V) => Record<string, unknown>
}

/**
 * A named GraphQL document, its variables, and how to read its answer.
 *
 * **Details**
 *
 * This is the mechanism that makes `client.graphql` return a **domain value**
 * rather than an `unknown` the caller casts: the response schema ties the
 * query to its decoded type.
 *
 * This package owns the documents its resource services need; a consumer with a
 * domain of its own (GitHub Projects, say) builds its own `GraphQLDocument` and
 * gets the same typing and the same error taxonomy.
 *
 * **Example** (Build an owner-login document)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { GraphQLDocument } from "@beep/github/GraphQL"
 *
 * const OwnerLogin = GraphQLDocument.make({
 *   name: "ownerLogin",
 *   document: "query ($owner: String!) { repositoryOwner(login: $owner) { login } }",
 *   response: S.Struct({ repositoryOwner: S.NullOr(S.Struct({ login: S.String })) })
 * })<{ readonly owner: string }>()
 * OwnerLogin.encodeVariables({ owner: "effect-ts" }) // => { owner: "effect-ts" }
 * ```
 *
 * @category models
 */
export class GraphQLDocument<A, V extends Record<string, unknown>> {
  /**
   * Names the span and the error's `operation`.
   *
   * **Example** (Read the operation name)
   *
   * ```ts
   * import * as S from "effect/Schema"
   *
   * import { GraphQLDocument } from "@beep/github/GraphQL"
   *
   * const document: GraphQLDocument<{ readonly viewer: { readonly login: string } }, { readonly owner: string }> =
   *   GraphQLDocument.make({
   *     name: "ownerLogin",
   *     document: "query { viewer { login } }",
   *     response: S.Struct({ viewer: S.Struct({ login: S.String }) })
   *   })<{ readonly owner: string }>()
   * document.name // => "ownerLogin"
   * ```
   *
   * @category getters
   */
  readonly name: string
  /**
   * The document text sent to GitHub.
   *
   * **Example** (Read the query text)
   *
   * ```ts
   * import * as S from "effect/Schema"
   *
   * import { GraphQLDocument } from "@beep/github/GraphQL"
   *
   * const document: GraphQLDocument<{ readonly viewer: { readonly login: string } }, { readonly owner: string }> =
   *   GraphQLDocument.make({
   *     name: "ownerLogin",
   *     document: "query { viewer { login } }",
   *     response: S.Struct({ viewer: S.Struct({ login: S.String }) })
   *   })<{ readonly owner: string }>()
   * document.document // => "query { viewer { login } }"
   * ```
   *
   * @category getters
   */
  readonly document: string
  /**
   * Decodes the raw `data` payload into the domain value.
   *
   * **Example** (Decode a viewer login)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { GraphQLDocument } from "@beep/github/GraphQL"
   *
   * const document: GraphQLDocument<{ readonly viewer: { readonly login: string } }, { readonly owner: string }> =
   *   GraphQLDocument.make({
   *     name: "ownerLogin",
   *     document: "query { viewer { login } }",
   *     response: S.Struct({ viewer: S.Struct({ login: S.String }) })
   *   })<{ readonly owner: string }>()
   * Effect.runSync(document.decode({ viewer: { login: "octocat" } })).viewer.login // => "octocat"
   * ```
   *
   * @category converting
   */
  readonly decode: (raw: unknown) => Effect.Effect<A, S.SchemaError>
  /**
   * Turns the caller's variables into the wire object.
   *
   * **Details**
   *
   * Identity by default. It exists so `V` is genuinely load-bearing: without
   * a member mentioning it, TypeScript's structural typing would make
   * documents with different variable shapes interchangeable and the
   * call-site checking would be decorative.
   *
   * **Example** (Encode owner variables)
   *
   * ```ts
   * import * as S from "effect/Schema"
   *
   * import { GraphQLDocument } from "@beep/github/GraphQL"
   *
   * const document: GraphQLDocument<{ readonly viewer: { readonly login: string } }, { readonly owner: string }> =
   *   GraphQLDocument.make({
   *     name: "ownerLogin",
   *     document: "query { viewer { login } }",
   *     response: S.Struct({ viewer: S.Struct({ login: S.String }) })
   *   })<{ readonly owner: string }>()
   * document.encodeVariables({ owner: "effect-ts" }) // => { owner: "effect-ts" }
   * ```
   *
   * @category converting
   */
  readonly encodeVariables: (variables: V) => Record<string, unknown>

  private constructor(parts: GraphQLDocumentParts<A, V>) {
    this.name = parts.name
    this.document = parts.document
    this.decode = parts.decode
    this.encodeVariables = parts.encodeVariables
  }

  /**
   * Build a document from a response schema.
   *
   * **Details**
   *
   * Curried, because `A` is inferred from `response` while `V` is stated:
   * TypeScript takes explicit type arguments all-or-nothing, so a single call
   * would force the caller to spell out the decoded type as well.
   *
   * **Example** (Build a document with inferred response typing)
   *
   * ```ts
   * import * as S from "effect/Schema"
   *
   * import { GraphQLDocument } from "@beep/github/GraphQL"
   *
   * const document = GraphQLDocument.make({
   *   name: "ownerLogin",
   *   document: "query { viewer { login } }",
   *   response: S.Struct({ viewer: S.Struct({ login: S.String }) })
   * })<{ readonly owner: string }>()
   * document.name // => "ownerLogin"
   * ```
   *
   * @category constructors
   */
  static make<A, I>(options: {
    readonly name: string
    readonly document: string
    readonly response: S.ConstraintCodec<A, I>
  }): <V extends Record<string, unknown>>(
    encodeVariables?: (variables: V) => Record<string, unknown>
  ) => GraphQLDocument<A, V> {
    const decode = S.decodeUnknownEffect(options.response)
    return <V extends Record<string, unknown>>(
      encodeVariables?: (variables: V) => Record<string, unknown>
    ): GraphQLDocument<A, V> => {
      const encode: (variables: V) => Record<string, unknown> = P.isUndefined(encodeVariables)
        ? identity
        : encodeVariables
      return new GraphQLDocument<A, V>({
        name: options.name,
        document: options.document,
        decode,
        encodeVariables: encode
      })
    }
  }
}
