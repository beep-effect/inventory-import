/**
 * The REST error taxonomy: one `GitHubError` for every resource, with a
 * structural `kind` to branch on and GitHub's validation entries preserved.
 *
 * **Details**
 *
 * Classification happens once, in `GitHubError.fromOctokit`, so the taxonomy
 * cannot drift between resources and no consumer string-matches a message.
 * The rate-limit header reader lives here too because the client reads the
 * same headers on the success path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { RateLimitSnapshot } from "./Resilience.service.ts"
import { GitHubRateLimitResource } from "./Resilience.service.ts"
import { ALREADY_EXISTS, asRecord, forbiddenKind, isServerFailure } from "./internal/failures.ts"
import { headerNumber, headerString, retryAfterMillisFrom } from "./internal/headers.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why a GitHub call failed, as a value you can branch on.
 *
 * **Details**
 *
 * Branch on this discriminant instead of string-matching an error message:
 * `AlreadyExists` tells "someone else created it" apart from "that failed", so
 * an upsert needs no follow-up existence check.
 *
 * - `NotFound`: the resource is not there (404). Often not an error at all; see
 *   the `*Option` reads.
 * - `AlreadyExists`: the resource already exists (a 422 or 409 saying so).
 * - `Rejected`: GitHub understood and refused: validation, policy, conflict.
 * - `Unauthorized`: credentials are missing, wrong, or lack the required scope.
 * - `RateLimited`: a primary or secondary rate limit. Retryable, usually with a
 *   server-advised delay.
 * - `Transport`: the request never got a usable answer: a 5xx, a network
 *   failure, an abort. Retryable.
 * - `Decode`: a response arrived but did not match the schema it was decoded
 *   against.
 *
 * **Example** (Validate a structural error kind)
 *
 * ```ts
 * import { GitHubErrorKind } from "@beep/github/GitHubError"
 *
 * GitHubErrorKind.is.NotFound("NotFound") // => true
 * ```
 *
 * @see {@link GitHubErrorKind.Encoded} for the input alternatives including `"NotFound"` and `"AlreadyExists"`
 * @category models
 */
export const GitHubErrorKind = LiteralKit([
  "NotFound",
  "AlreadyExists",
  "Rejected",
  "Unauthorized",
  "RateLimited",
  "Transport",
  "Decode"
]).pipe($I.annotate("GitHubErrorKind", { description: "Why a GitHub call failed, as a value you can branch on." }))

export type GitHubErrorKind = typeof GitHubErrorKind.Type

export declare namespace GitHubErrorKind {
  /**
   * {@link GitHubErrorKind} as it is encoded.
   *
   * @see {@link GitHubErrorKind} for the schema that distinguishes the cases including `"NotFound"` and `"AlreadyExists"`
   * @category models
   */
  export type Encoded =
    | "NotFound"
    | "AlreadyExists"
    | "Rejected"
    | "Unauthorized"
    | "RateLimited"
    | "Transport"
    | "Decode"
}

const isRetryableKind = GitHubErrorKind.anyOf(["Transport", "RateLimited"])

/**
 * The validation codes GitHub documents for a 422's `errors[].code`.
 *
 * **Details**
 *
 * - `missing`: a resource the request referred to does not exist.
 * - `missing_field`: a required parameter was not sent.
 * - `invalid`: a parameter is badly formatted.
 * - `already_exists`: another resource already has this value.
 * - `unprocessable`: the parameters were invalid.
 * - `custom`: no fixed meaning; read the entry's `message`.
 *
 * The complete documented set. Only `already_exists` earns its own
 * {@link GitHubErrorKind}; every other code classifies as `Rejected`, and a
 * caller that needs to tell them apart reads {@link GitHubError}'s `validation`
 * or uses {@link GitHubError.hasValidationCode}.
 *
 * `missing` is the one that looks like `NotFound` and is not: it names a
 * resource the request *referred to* (a commit sha, an assignee), not the one
 * it acted on. Routing it to `NotFound` would let every
 * `catchIf(GitHubError.hasKind("NotFound"), …)` recovery swallow a bad argument.
 *
 * **Example** (Recognize a documented validation code)
 *
 * ```ts
 * import { GitHubValidationCode } from "@beep/github/GitHubError"
 *
 * GitHubValidationCode.is.missing_field("missing_field") // => true
 * ```
 *
 * @see {@link GitHubValidationCode.Encoded} for the input alternatives including `"missing"` and `"missing_field"`
 * @category models
 */
// literal-case: GitHub REST validation error codes (errors[].code of a 422)
export const GitHubValidationCode = LiteralKit([
  "missing",
  "missing_field",
  "invalid",
  "already_exists",
  "unprocessable",
  "custom"
]).pipe(
  $I.annotate("GitHubValidationCode", {
    description: "The validation codes GitHub documents for a 422's `errors[].code`."
  })
)

export type GitHubValidationCode = typeof GitHubValidationCode.Type

export declare namespace GitHubValidationCode {
  /**
   * {@link GitHubValidationCode} as it is encoded.
   *
   * @see {@link GitHubValidationCode} for the schema that distinguishes the cases including `"missing"` and `"missing_field"`
   * @category models
   */
  export type Encoded = "missing" | "missing_field" | "invalid" | "already_exists" | "unprocessable" | "custom"
}

/**
 * One entry from a failed response's `data.errors` array, as GitHub sent it.
 *
 * **Details**
 *
 * Every field is optional because GitHub's entries vary by endpoint: the
 * releases endpoint sends `resource`, `code` and `field` with no `message`,
 * while a `custom` entry may carry only a `message`. `code` is a plain string
 * rather than {@link GitHubValidationCode} so an unexpected code cannot make
 * the error itself fail to construct: a refused request must still surface as
 * a {@link GitHubError}, never as a defect.
 *
 * **Example** (Preserve an unfamiliar validation code)
 *
 * ```ts
 * import { GitHubValidationEntry } from "@beep/github/GitHubError"
 *
 * GitHubValidationEntry.make({ field: "tag_name", code: "future_code" }).code // => "future_code"
 * ```
 *
 * @see {@link GitHubValidationEntry.Encoded} for the `resource`, `field`, `code` and `message` fields
 * @category models
 */
export class GitHubValidationEntry extends S.Opaque<GitHubValidationEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The resource type GitHub validated, e.g. `"Release"`. */
    resource: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: 'The resource type GitHub validated, e.g. `"Release"`.' })
    ),
    /** The parameter at fault, e.g. `"tag_name"`. */
    field: S.optionalKey(S.String).pipe(S.annotateKey({ description: 'The parameter at fault, e.g. `"tag_name"`.' })),
    /** GitHub's validation code, one of {@link GitHubValidationCode} when documented. */
    code: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "GitHub's validation code, one of GitHubValidationCode when documented." })
    ),
    /** GitHub's prose, when it sent any. */
    message: S.optionalKey(S.String).pipe(S.annotateKey({ description: "GitHub's prose, when it sent any." }))
  }).pipe(
    $I.annotate("GitHubValidationEntry", {
      description: "One entry from a failed response's `data.errors` array, as GitHub sent it."
    })
  )
) {}

export declare namespace GitHubValidationEntry {
  /**
   * {@link GitHubValidationEntry} as it is encoded.
   *
   * @see {@link GitHubValidationEntry} for the schema that checks the `resource`, `field`, `code` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly resource?: string
    readonly field?: string
    readonly code?: string
    readonly message?: string
  }
}

/**
 * What `GitHubError.decode` records besides the operation: the reason, and the failure behind it when there is one.
 *
 * @category models
 */
export interface GitHubErrorDecodeDetails {
  /** Human-readable cause, for logs and messages. */
  readonly reason: string
  /** The underlying failure, usually the schema error. */
  readonly cause?: unknown
}

/**
 * Every REST failure this package produces, from every resource.
 *
 * **Details**
 *
 * One error class, not one per resource: {@link GitHubErrorKind} routes and
 * `operation` identifies what was attempted. Classification happens once, so no
 * consumer string-matches a message.
 *
 * **Example** (Route a missing resource)
 *
 * ```ts
 * import { GitHubError } from "@beep/github/GitHubError"
 *
 * GitHubError.notFound("GitBranch.get", "main").kind // => "NotFound"
 * ```
 *
 * @see {@link GitHubError.Encoded} for fields such as `_tag` and `kind`
 * @category errors
 */
export class GitHubError extends S.TaggedError<GitHubError, { readonly brand: unique symbol }>($I.id("GitHubError"))(
  "GitHubError",
  {
    /** Structural routing. Branch on this, never on the rendered message. */
    kind: GitHubErrorKind.pipe(
      S.annotateKey({ description: "Structural routing. Branch on this, never on the rendered message." })
    ),
    /** What was attempted: a resource method (`"GitBranch.upsert"`) or a raw route. */
    operation: S.String.pipe(
      S.annotateKey({ description: 'What was attempted: a resource method (`"GitBranch.upsert"`) or a raw route.' })
    ),
    /** Human-readable cause, for logs and messages. Never a routing surface. */
    reason: S.String.pipe(
      S.annotateKey({ description: "Human-readable cause, for logs and messages. Never a routing surface." })
    ),
    /** GitHub's HTTP status, when the request reached GitHub at all. */
    status: S.optionalKey(S.Int).pipe(
      S.annotateKey({ description: "GitHub's HTTP status, when the request reached GitHub at all." })
    ),
    /**
     * A server-advised delay before retrying, in milliseconds.
     *
     * **Details**
     *
     * Written by the client from `retry-after` or the rate-limit reset, and read
     * by exactly one thing: the retry `Schedule`. It is a policy input, not
     * information for a caller. Whether a failure is worth retrying at all is the
     * derived `retryable` getter.
     */
    retryAfterMillis: S.optionalKey(S.Int).pipe(
      S.annotateKey({ description: "A server-advised delay before retrying, in milliseconds." })
    ),
    /**
     * GitHub's validation entries, when the failed response carried any.
     *
     * **Details**
     *
     * The structured half of a 422: branch on an entry's `code` and `field`
     * rather than on `reason`. Absent when GitHub sent no `errors` array: some
     * 422s ("Update is not a fast forward") are prose only.
     */
    validation: GitHubValidationEntry.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "GitHub's validation entries, when the failed response carried any." })
    ),
    /** The underlying throwable, when one exists. */
    cause: S.optionalKey(S.Defect()).pipe(S.annotateKey({ description: "The underlying throwable, when one exists." }))
  },
  { description: "Every REST failure this package produces, from every resource." }
) {
  /**
   * Guards whether an unknown value is a {@link GitHubError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Renders the operation, optional HTTP status and reason for logs and messages.
   *
   * **Example** (Render a failed branch upsert)
   *
   * ```ts
   * import { GitHubError } from "@beep/github/GitHubError"
   *
   * const error: GitHubError = GitHubError.alreadyExists("GitBranch.upsert", "Reference")
   * error.message // => "GitBranch.upsert failed (422): Reference already exists"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return P.isUndefined(this.status)
      ? `${this.operation} failed: ${this.reason}`
      : `${this.operation} failed (${this.status}): ${this.reason}`
  }

  /**
   * Whether retrying could plausibly succeed.
   *
   * **Details**
   *
   * Derived from `kind` rather than stored. A 404 or a validation rejection
   * will fail identically on every attempt; only a transport failure or a rate
   * limit can change its mind.
   *
   * **Example** (Distinguish a permanent failure)
   *
   * ```ts
   * import { GitHubError } from "@beep/github/GitHubError"
   *
   * const error: GitHubError = GitHubError.notFound("GitBranch.get", "main")
   * error.retryable // => false
   * ```
   *
   * @category predicates
   */
  get retryable(): boolean {
    return isRetryableKind(this.kind)
  }

  /**
   * The requested thing is not there.
   *
   * @category constructors
   */
  static readonly notFound: {
    /**
     * Data-first: the operation and the missing subject.
     *
     * **Example** (Describe an absent branch)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.notFound("GitBranch.get", "main").message // => "GitBranch.get failed (404): main not found"
     * ```
     */
    (operation: string, subject: string): GitHubError
    /**
     * Data-last: the missing subject, giving a function over the operation.
     *
     * **Example** (Describe an absent branch in a pipe)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.notFound("main")("GitBranch.get").status // => 404
     * ```
     */
    (subject: string): (operation: string) => GitHubError
  } = dual(2, (operation: string, subject: string): GitHubError =>
    GitHubError.make({ kind: "NotFound", operation, reason: `${subject} not found`, status: 404 })
  )

  /**
   * The thing you asked to create is already there.
   *
   * @category constructors
   */
  static readonly alreadyExists: {
    /**
     * Data-first: the operation and the duplicate subject.
     *
     * **Example** (Describe a duplicate branch)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.alreadyExists("GitBranch.create", "main").kind // => "AlreadyExists"
     * ```
     */
    (operation: string, subject: string): GitHubError
    /**
     * Data-last: the duplicate subject, giving a function over the operation.
     *
     * **Example** (Describe a duplicate branch in a pipe)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.alreadyExists("main")("GitBranch.create").reason // => "main already exists"
     * ```
     */
    (subject: string): (operation: string) => GitHubError
  } = dual(2, (operation: string, subject: string): GitHubError =>
    GitHubError.make({ kind: "AlreadyExists", operation, reason: `${subject} already exists`, status: 422 })
  )

  /**
   * GitHub understood the request and refused it.
   *
   * @category constructors
   */
  static readonly rejected: {
    /**
     * Data-first: the operation, the status and the reason.
     *
     * **Example** (Describe a refused update)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.rejected("GitBranch.update", 422, "Not a fast forward").retryable // => false
     * ```
     */
    (operation: string, status: number, reason: string): GitHubError
    /**
     * Data-last: the status and the reason, giving a function over the operation.
     *
     * **Example** (Describe a refused update in a pipe)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.rejected(422, "Not a fast forward")("GitBranch.update").status // => 422
     * ```
     */
    (status: number, reason: string): (operation: string) => GitHubError
  } = dual(3, (operation: string, status: number, reason: string): GitHubError =>
    GitHubError.make({ kind: "Rejected", operation, reason, status })
  )

  /**
   * A response did not match the schema it was decoded against.
   *
   * @category constructors
   */
  static readonly decode: {
    /**
     * Data-first: the operation and what went wrong.
     *
     * **Example** (Describe an invalid response)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.decode("GitBranch.get", { reason: "Expected a ref" }).kind // => "Decode"
     * ```
     */
    (operation: string, details: GitHubErrorDecodeDetails): GitHubError
    /**
     * Data-last: what went wrong, giving a function over the operation.
     *
     * **Example** (Describe an invalid response in a pipe)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.decode({ reason: "Expected a ref" })("GitBranch.get").message // => "GitBranch.get failed: Expected a ref"
     * ```
     */
    (details: GitHubErrorDecodeDetails): (operation: string) => GitHubError
  } = dual(2, (operation: string, details: GitHubErrorDecodeDetails): GitHubError =>
    GitHubError.make({
      kind: "Decode",
      operation,
      reason: details.reason,
      ...O.getSomesStruct({ cause: O.fromUndefinedOr(details.cause) })
    })
  )

  /**
   * Classify anything octokit threw.
   *
   * **Details**
   *
   * The single classification step for the whole package: every resource
   * method's failures come through here, so the taxonomy cannot drift between
   * resources.
   *
   * `nowMillis` is passed in rather than read from the wall clock so the
   * function stays pure and total: the rate-limit reset header is an absolute
   * epoch second, and turning it into a delay needs a "now" the caller controls.
   * The client supplies `Clock.currentTimeMillis`, which is the `TestClock`
   * under test.
   *
   * octokit's error classes live in packages this one does not declare, so the
   * throwable is read structurally: its `status`, `message` and
   * `response.headers` and `response.data.errors`, each only when it has the
   * expected type.
   *
   * **Gotchas**
   *
   * A 403 is GitHub's answer both to "you may not" and to "you have asked too
   * often". Only the headers tell them apart: it classifies as `RateLimited`
   * when they yield a delay (an exhausted budget's reset or a `retry-after`),
   * and as `Unauthorized` otherwise.
   *
   * @category constructors
   */
  static readonly fromOctokit: {
    /**
     * Data-first: the operation, the throwable and the current time in milliseconds.
     *
     * **Example** (Classify a server retry delay)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * const thrown = { status: 429, message: "Too many requests", response: { headers: { "retry-after": "2" } } }
     * GitHubError.fromOctokit("GitBranch.get", thrown, 0).retryAfterMillis // => 2000
     * ```
     */
    (operation: string, error: unknown, nowMillis: number): GitHubError
    /**
     * Data-last: the throwable and the current time, giving a function over the operation.
     *
     * **Example** (Classify a network failure in a pipe)
     *
     * ```ts
     * import { GitHubError } from "@beep/github/GitHubError"
     *
     * GitHubError.fromOctokit("Network unavailable", 0)("GitBranch.get").kind // => "Transport"
     * ```
     */
    (error: unknown, nowMillis: number): (operation: string) => GitHubError
  } = dual(3, (operation: string, error: unknown, nowMillis: number): GitHubError => {
    const facts = readThrowable(error)
    const retryAfterMillis = retryAfterMillisFrom(facts.headers, nowMillis)
    return GitHubError.make({
      kind: classify(facts, retryAfterMillis),
      operation,
      reason: P.isObject(error) ? sanitizeReason(facts.reason) : facts.reason,
      ...O.getSomesStruct({
        status: O.fromUndefinedOr(facts.status),
        retryAfterMillis: O.fromUndefinedOr(retryAfterMillis)
      }),
      ...(A.isReadonlyArrayNonEmpty(facts.validation) ? { validation: facts.validation } : {}),
      cause: error
    })
  })

  /**
   * A predicate over one or more kinds, for `Effect.catchIf`.
   *
   * **Example** (Recover from a missing resource with an empty string)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitHubError } from "@beep/github/GitHubError"
   *
   * const read = Effect.fail(GitHubError.notFound("GitBranch.get", "main"))
   * Effect.runSync(read.pipe(Effect.catchIf(GitHubError.hasKind("NotFound"), () => Effect.succeed("")))) // => ""
   * ```
   *
   * @category predicates
   */
  static hasKind(...kinds: ReadonlyArray<GitHubErrorKind>): (error: GitHubError) => boolean {
    const set = HashSet.fromIterable<string>(kinds)
    return (error) => HashSet.has(set, error.kind)
  }

  /**
   * A predicate over GitHub's validation codes, for `Effect.catchIf`.
   *
   * **Details**
   *
   * Matches when any entry in {@link GitHubError}'s `validation` carries one of
   * the codes. Use it for the distinctions {@link GitHubErrorKind} deliberately
   * does not draw, such as a `missing_field` against an `invalid`.
   *
   * **Example** (Ignore a missing resource validation error)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitHubError, GitHubValidationEntry } from "@beep/github/GitHubError"
   *
   * const create = Effect.fail(
   *   GitHubError.make({
   *     kind: "Rejected",
   *     operation: "GitBranch.create",
   *     reason: "Commit is missing",
   *     validation: [GitHubValidationEntry.make({ code: "missing", field: "sha" })]
   *   })
   * )
   * Effect.runSync(create.pipe(Effect.catchIf(GitHubError.hasValidationCode("missing"), () => Effect.succeed("kept"))))
   * // => "kept"
   * ```
   *
   * @category predicates
   */
  static hasValidationCode(...codes: ReadonlyArray<GitHubValidationCode>): (error: GitHubError) => boolean {
    const set = HashSet.fromIterable<string>(codes)
    return (error) =>
      P.isNotUndefined(error.validation) &&
      A.some(error.validation, (entry) => P.isNotUndefined(entry.code) && HashSet.has(set, entry.code))
  }
}

export declare namespace GitHubError {
  /**
   * {@link GitHubError} as it is encoded.
   *
   * @see {@link GitHubError} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitHubError"
    readonly kind: GitHubErrorKind.Encoded
    readonly operation: string
    readonly reason: string
    readonly status?: number
    readonly retryAfterMillis?: number
    readonly validation?: ReadonlyArray<GitHubValidationEntry.Encoded>
    readonly cause?: S.Json
  }
}

interface Throwable {
  readonly headers: R.ReadonlyRecord<string, unknown> | undefined
  readonly reason: string
  readonly status: number | undefined
  readonly validation: ReadonlyArray<GitHubValidationEntry>
}

const describeThrowable = (value: unknown): string =>
  Result.try({ try: () => String(value), catch: () => "Unable to describe GitHub REST failure" }).pipe(Result.merge)

const isStatus = (value: unknown): value is number => Number.isSafeInteger(value)

const readThrowable = (error: unknown): Throwable => {
  if (!P.isObject(error)) {
    return { status: undefined, headers: undefined, reason: describeThrowable(error), validation: [] }
  }
  const response = asRecord(error.response)
  return {
    status: isStatus(error.status) ? error.status : undefined,
    headers: asRecord(response?.headers),
    reason: P.isString(error.message) ? error.message : describeThrowable(error),
    validation: readValidation(asRecord(response?.data))
  }
}

const MAX_REASON_LENGTH = 500

const HTML_PAGE_REASON = "GitHub returned an HTML error page instead of a JSON response"

const sanitizeReason = (message: string): string => {
  const trimmed = pipe(message, Str.replace(/^\s+|\s+$/g, ""))
  if (Str.startsWith("<")(trimmed)) return HTML_PAGE_REASON
  return trimmed.length > MAX_REASON_LENGTH ? `${pipe(trimmed, Str.slice(0, MAX_REASON_LENGTH))}…` : trimmed
}

const stringField: {
  (record: Record<string, unknown>, key: string): O.Option<string>
  (key: string): (record: Record<string, unknown>) => O.Option<string>
} = dual(2, (record: Record<string, unknown>, key: string): O.Option<string> => {
  const value = record[key]
  return P.isString(value) ? O.some(value) : O.none()
})

const readValidationEntry = (raw: unknown): O.Option<GitHubValidationEntry> => {
  const record = asRecord(raw)
  if (P.isUndefined(record)) return O.none()
  const fields = {
    resource: stringField(record, "resource"),
    field: stringField(record, "field"),
    code: stringField(record, "code"),
    message: stringField(record, "message")
  }
  return R.some(fields, (field) => O.isSome(field))
    ? O.some(GitHubValidationEntry.make(O.getSomesStruct(fields)))
    : O.none()
}

const readValidation = (data: Record<string, unknown> | undefined): ReadonlyArray<GitHubValidationEntry> => {
  const errors = data?.errors
  if (!A.isArray(errors)) return []
  const entries = A.map(errors, readValidationEntry)
  return A.getSomes(entries)
}

/**
 * Recognizes duplicate-resource failures from structured validation codes or prose.
 *
 * **Details**
 *
 * The structured code is the authority: the releases endpoint sends it with
 * no message at all. The prose checks cover endpoints that say so only in
 * words, such as `/git/refs` answering "Reference already exists".
 */
const saysAlreadyExists = (facts: Throwable): boolean =>
  A.some(facts.validation, (entry) => GitHubValidationCode.is.already_exists(entry.code)) ||
  ALREADY_EXISTS.test(facts.reason) ||
  A.some(facts.validation, (entry) => P.isNotUndefined(entry.message) && ALREADY_EXISTS.test(entry.message))

const statusKind: {
  (facts: Throwable, status: number, retryAfterMillis: number | undefined): GitHubErrorKind
  (status: number, retryAfterMillis: number | undefined): (facts: Throwable) => GitHubErrorKind
} = dual(3, (facts: Throwable, status: number, retryAfterMillis: number | undefined): GitHubErrorKind =>
  Match.value(status).pipe(
    Match.when(404, (): GitHubErrorKind => "NotFound"),
    Match.when(429, (): GitHubErrorKind => "RateLimited"),
    Match.when(403, (): GitHubErrorKind => forbiddenKind(retryAfterMillis)),
    Match.when(401, (): GitHubErrorKind => "Unauthorized"),
    Match.when(Match.is(422, 409), (): GitHubErrorKind => (saysAlreadyExists(facts) ? "AlreadyExists" : "Rejected")),
    Match.when(isServerFailure, (): GitHubErrorKind => "Transport"),
    Match.orElse((): GitHubErrorKind => "Rejected")
  )
)

const classify: {
  (facts: Throwable, retryAfterMillis: number | undefined): GitHubErrorKind
  (retryAfterMillis: number | undefined): (facts: Throwable) => GitHubErrorKind
} = dual(2, (facts: Throwable, retryAfterMillis: number | undefined): GitHubErrorKind =>
  P.isUndefined(facts.status) ? "Transport" : statusKind(facts, facts.status, retryAfterMillis)
)

/**
 * Reads GitHub's rate-limit headers into the encoded form of a {@link RateLimitSnapshot}.
 *
 * **Details**
 *
 * The client reads the same headers on the **success** path to keep its
 * rate-limit snapshot current. Answers `Option.none()` unless all three
 * required headers are present and numeric: a partial snapshot is never
 * reported. `x-ratelimit-used` and `x-ratelimit-resource` are optional and
 * appear only when present; a resource GitHub names but
 * {@link GitHubRateLimitResource} does not list is dropped, so it can never
 * fail the snapshot decode.
 *
 * **Example** (Read a complete rate-limit snapshot)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { readRateLimitHeaders } from "@beep/github/GitHubError"
 *
 * const snapshot = readRateLimitHeaders({
 *   "x-ratelimit-remaining": "42",
 *   "x-ratelimit-limit": "5000",
 *   "x-ratelimit-reset": "100",
 *   "x-ratelimit-resource": "core"
 * })
 * O.isSome(snapshot) // => true
 * ```
 *
 * @category converting
 */
export const readRateLimitHeaders = (
  headers: R.ReadonlyRecord<string, unknown> | undefined
): O.Option<RateLimitSnapshot.Encoded> =>
  O.all({
    remaining: O.fromUndefinedOr(headerNumber(headers, "x-ratelimit-remaining")),
    limit: O.fromUndefinedOr(headerNumber(headers, "x-ratelimit-limit")),
    resetEpochSeconds: O.fromUndefinedOr(headerNumber(headers, "x-ratelimit-reset"))
  }).pipe(
    O.map((required) => ({
      ...required,
      ...O.getSomesStruct({
        used: O.fromUndefinedOr(headerNumber(headers, "x-ratelimit-used")),
        resource: O.fromUndefinedOr(headerString(headers, "x-ratelimit-resource")).pipe(
          O.filter((resource): resource is GitHubRateLimitResource => GitHubRateLimitResource.is(resource))
        )
      })
    }))
  )
