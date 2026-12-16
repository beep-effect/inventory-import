/**
 * Typed technical errors for the Microsoft 365 (Graph) driver boundary: why a Graph call or a settings load failed,
 * in words that never hold a token, a mail body or a setting's value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpStatus from "effect/http/HttpStatus"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const M365HttpStatus = S.Literals([
  ...A.map(
    [
      "Continue",
      "SwitchingProtocols",
      "Processing",
      "EarlyHints",
      "Ok",
      "Created",
      "Accepted",
      "NonAuthoritativeInformation",
      "NoContent",
      "ResetContent",
      "PartialContent",
      "MultiStatus",
      "AlreadyReported",
      "ImUsed",
      "MultipleChoices",
      "MovedPermanently",
      "Found",
      "SeeOther",
      "NotModified",
      "TemporaryRedirect",
      "PermanentRedirect",
      "BadRequest",
      "Unauthorized",
      "PaymentRequired",
      "Forbidden",
      "NotFound",
      "MethodNotAllowed",
      "NotAcceptable",
      "ProxyAuthenticationRequired",
      "RequestTimeout",
      "Conflict",
      "Gone",
      "LengthRequired",
      "PreconditionFailed",
      "PayloadTooLarge",
      "UriTooLong",
      "UnsupportedMediaType",
      "RangeNotSatisfiable",
      "ExpectationFailed",
      "ImATeapot",
      "MisdirectedRequest",
      "UnprocessableEntity",
      "Locked",
      "FailedDependency",
      "TooEarly",
      "UpgradeRequired",
      "PreconditionRequired",
      "TooManyRequests",
      "RequestHeaderFieldsTooLarge",
      "UnavailableForLegalReasons",
      "InternalServerError",
      "NotImplemented",
      "BadGateway",
      "ServiceUnavailable",
      "GatewayTimeout",
      "HttpVersionNotSupported",
      "VariantAlsoNegotiates",
      "InsufficientStorage",
      "LoopDetected",
      "NotExtended",
      "NetworkAuthenticationRequired"
    ] satisfies ReadonlyArray<HttpStatus.Literal>,
    HttpStatus.fromLiteral
  ),
  305,
  306,
  430,
  440,
  494,
  495,
  496,
  499,
  520,
  521,
  525,
  526
]).pipe(
  $I.annotate("M365HttpStatus", {
    description: "Numeric HTTP status code carried by Microsoft 365 driver errors."
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)
type M365HttpStatus = typeof M365HttpStatus.Type

/**
 * Redacted technical error reasons emitted by the Microsoft 365 Graph driver.
 *
 * **Details**
 *
 * `Config` is a setting the driver could not use; `Auth` a token it could not acquire; `RequestEncoding` and
 * `ResponseDecoding` a body it could not write or read; `ResponseStatus` a Graph answer outside 2xx; `Transport` a
 * request that broke; `Throttled` a 429 or 503 the retries did not outlast; `EncryptedItem` a file Graph will not
 * serve decrypted; `AmbiguousWrite` a write whose outcome is unknown, so it must not be replayed.
 *
 * **Example** (Recognise a throttled failure)
 *
 * ```ts
 * import { M365ErrorReason } from "@beep/m365/M365Error"
 *
 * M365ErrorReason.is.Throttled("Throttled") // => true
 * ```
 *
 * @see {@link M365ErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365ErrorReason = LiteralKit([
  "Config",
  "Auth",
  "RequestEncoding",
  "ResponseDecoding",
  "ResponseStatus",
  "Transport",
  "Throttled",
  "EncryptedItem",
  "AmbiguousWrite"
]).pipe(
  $I.annotate("M365ErrorReason", {
    description: "Redacted technical error reasons emitted by the Microsoft 365 Graph driver."
  })
)

export type M365ErrorReason = typeof M365ErrorReason.Type

export declare namespace M365ErrorReason {
  /**
   * {@link M365ErrorReason} as it is encoded.
   *
   * @see {@link M365ErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Config"
    | "Auth"
    | "RequestEncoding"
    | "ResponseDecoding"
    | "ResponseStatus"
    | "Transport"
    | "Throttled"
    | "EncryptedItem"
    | "AmbiguousWrite"
}

/**
 * The context a caller may give when it builds an {@link M365Error}, each part left out when it is unknown.
 *
 * **Details**
 *
 * `cause` is the native or third-party failure, reduced to a label (its tag or name) and never kept whole;
 * `retryAfterSeconds` is kept only when it is a whole number of seconds; a `status` Microsoft 365 does not use reads
 * as 500.
 *
 * @category models
 */
export type M365ErrorOptions = {
  readonly cause?: unknown
  readonly itemId?: string
  readonly resource?: string
  readonly retryAfterSeconds?: number
  readonly status?: number
  readonly url?: string
}

const decodeRetryAfterSecondsOption = S.decodeUnknownOption(S.Natural)

const internalServerError: M365HttpStatus = HttpStatus.fromLiteral("InternalServerError")

// A status Microsoft 365 does not use reads as 500.
const makeHttpStatus = (status: number): O.Option<M365HttpStatus> =>
  O.orElseSome(M365HttpStatus.decodeUnknownOption(status), () => internalServerError)

const readProperty: {
  (key: PropertyKey): (self: unknown) => O.Option<unknown>
  (self: unknown, key: PropertyKey): O.Option<unknown>
} = dual(2, (self: unknown, key: PropertyKey): O.Option<unknown> =>
  pipe(
    O.fromNullishOr(self),
    O.filter(P.isObject),
    O.flatMap((object) =>
      Result.match(
        Result.try(() => Reflect.get(object, key)),
        {
          onFailure: O.none,
          onSuccess: O.fromUndefinedOr
        }
      )
    )
  )
)

const readString =
  (key: PropertyKey) =>
  (value: unknown): O.Option<string> =>
    pipe(readProperty(value, key), O.filter(P.isString))

const safeBoolean = (evaluate: () => boolean): boolean =>
  Result.match(Result.try(evaluate), { onFailure: () => false, onSuccess: (value) => value })

const httpClientCauseLabel: (cause: unknown) => O.Option<string> = flow(
  O.fromNullishOr,
  O.filter((value) => safeBoolean(() => HttpClientError.isHttpClientError(value))),
  O.flatMap((value) => readProperty(value, "reason")),
  O.flatMap(readString("_tag")),
  O.map((tag) => `HttpClientError:${tag}`)
)

const stringCauseLabel = (cause: unknown): O.Option<string> => (P.isString(cause) ? O.some("String") : O.none())

const causeLabelReaders: ReadonlyArray<(cause: unknown) => O.Option<string>> = [
  httpClientCauseLabel,
  readString("_tag"),
  readString("name"),
  stringCauseLabel
]

const causeFromUnknown = (cause: unknown): O.Option<string> => A.findFirst(causeLabelReaders, (reader) => reader(cause))

/**
 * Redacted technical failure raised by the Microsoft 365 Graph driver boundary.
 *
 * **Details**
 *
 * Carries only sanitized, technical context (reason, HTTP status, requested resource, item id, throttle hint), each
 * an `Option`. Never raw file content, mail bodies or tokens.
 *
 * **Example** (A throttled failure)
 *
 * ```ts
 * import { M365Error } from "@beep/m365/M365Error"
 *
 * const error = M365Error.fromReason("Throttled", { resource: "drives", status: 429, retryAfterSeconds: 12 })
 * error.reason // => "Throttled"
 * ```
 *
 * @see {@link M365Error.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class M365Error extends S.TaggedError<M365Error, { readonly brand: unique symbol }>($I.id("M365Error"))(
  "M365Error",
  {
    reason: M365ErrorReason.pipe(S.annotateKey({ description: "Redacted technical failure reason." })),
    cause: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Sanitized cause label (tag/name), if any." })
    ),
    itemId: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Graph item id involved, if any." })
    ),
    resource: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Graph resource family (drives/sites/messages/events), if any." })
    ),
    retryAfterSeconds: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Honored Retry-After delay in seconds, if the response was throttled." })
    ),
    status: S.OptionFromOptionalKey(M365HttpStatus).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "HTTP status code, if any." })
    ),
    url: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Request URL involved, if any." })
    )
  },
  { description: "Redacted technical failure raised by the Microsoft 365 Graph driver boundary." }
) {
  /**
   * Guards whether an unknown value is an {@link M365Error}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Encodes an {@link M365Error} to its wire shape, as a `Result`.
   *
   * @category converting
   */
  static readonly encodeResult = S.encodeResult(this)

  /**
   * Builds the error for a reason and the context known about the failure.
   *
   * **Details**
   *
   * The options may be left out of the data-first form. A cause is reduced to its label.
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-last: the context first, for a pipe.
     *
     * **Example** (A transport failure on the drives)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { M365ErrorReason } from "@beep/m365/M365Error"
     * import { M365Error } from "@beep/m365/M365Error"
     *
     * const reason: M365ErrorReason = "Transport"
     * const error = pipe(reason, M365Error.fromReason({ resource: "drives" }))
     * error.reason // => "Transport"
     * ```
     */
    (options: M365ErrorOptions): (self: M365ErrorReason) => M365Error
    /**
     * Data-first: the reason and, when known, its context.
     *
     * **Example** (A refused status)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { M365Error } from "@beep/m365/M365Error"
     *
     * O.contains(M365Error.fromReason("ResponseStatus", { status: 401, resource: "messages" }).status, 401) // => true
     * ```
     */
    (self: M365ErrorReason, options?: M365ErrorOptions): M365Error
  } = dual(
    (args) => P.isString(args[0]),
    (self: M365ErrorReason, options?: M365ErrorOptions): M365Error =>
      pipe(O.fromUndefinedOr(options), (given) =>
        M365Error.make({
          reason: self,
          cause: pipe(
            given,
            O.flatMap((value) => O.fromUndefinedOr(value.cause)),
            O.flatMap(causeFromUnknown)
          ),
          itemId: O.flatMap(given, (value) => O.fromUndefinedOr(value.itemId)),
          resource: O.flatMap(given, (value) => O.fromUndefinedOr(value.resource)),
          retryAfterSeconds: pipe(
            given,
            O.flatMap((value) => O.fromUndefinedOr(value.retryAfterSeconds)),
            O.flatMap(decodeRetryAfterSecondsOption)
          ),
          status: pipe(
            given,
            O.flatMap((value) => O.fromUndefinedOr(value.status)),
            O.flatMap(makeHttpStatus)
          ),
          url: O.flatMap(given, (value) => O.fromUndefinedOr(value.url))
        })
      )
  )

  /**
   * A failed Effect holding the error for a reason and its context.
   *
   * @category constructors
   */
  static readonly failEffectFromReason: {
    /**
     * Data-last: the context first, for a pipe.
     *
     * **Example** (Fail with a throttled failure)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import type { M365ErrorReason } from "@beep/m365/M365Error"
     * import { M365Error } from "@beep/m365/M365Error"
     *
     * const reason: M365ErrorReason = "Throttled"
     * const failed = pipe(reason, M365Error.failEffectFromReason({ resource: "messages", status: 429 }))
     * Effect.isEffect(failed) // => true
     * ```
     */
    (options: M365ErrorOptions): (self: M365ErrorReason) => Effect.Effect<never, M365Error>
    /**
     * Data-first: the reason and, when known, its context.
     *
     * **Example** (Fail with a transport failure)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { M365Error } from "@beep/m365/M365Error"
     *
     * Effect.isEffect(M365Error.failEffectFromReason("Transport", { resource: "messages" })) // => true
     * ```
     */
    (self: M365ErrorReason, options?: M365ErrorOptions): Effect.Effect<never, M365Error>
  } = dual(
    (args) => P.isString(args[0]),
    (self: M365ErrorReason, options?: M365ErrorOptions): Effect.Effect<never, M365Error> =>
      Effect.fail(M365Error.fromReason(self, options))
  )

  /**
   * A thunk that returns the failed Effect, for an `orElse` or a `fromOption` that asks for one.
   *
   * @category constructors
   */
  static readonly failEffectFromReasonThunk: {
    /**
     * Data-last: the context first, for a pipe.
     *
     * **Example** (A thunk for a missing contacts verb)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import type { M365ErrorReason } from "@beep/m365/M365Error"
     * import { M365Error } from "@beep/m365/M365Error"
     *
     * const reason: M365ErrorReason = "RequestEncoding"
     * const later = pipe(reason, M365Error.failEffectFromReasonThunk({ resource: "contacts" }))
     * Effect.isEffect(later()) // => true
     * ```
     */
    (options: M365ErrorOptions): (self: M365ErrorReason) => () => Effect.Effect<never, M365Error>
    /**
     * Data-first: the reason and, when known, its context.
     *
     * **Example** (A thunk for a transport failure)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { M365Error } from "@beep/m365/M365Error"
     *
     * const later = M365Error.failEffectFromReasonThunk("Transport", { resource: "messages" })
     * Effect.isEffect(later()) // => true
     * ```
     */
    (self: M365ErrorReason, options?: M365ErrorOptions): () => Effect.Effect<never, M365Error>
  } = dual(
    (args) => P.isString(args[0]),
    (self: M365ErrorReason, options?: M365ErrorOptions): (() => Effect.Effect<never, M365Error>) => {
      const effect = M365Error.failEffectFromReason(self, options)
      return () => effect
    }
  )
}

export declare namespace M365Error {
  /**
   * Encoded representation of {@link M365Error}.
   *
   * @see {@link M365Error} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "M365Error"
    readonly reason: M365ErrorReason.Encoded
    readonly cause?: string
    readonly itemId?: string
    readonly resource?: string
    readonly retryAfterSeconds?: number
    readonly status?: M365HttpStatus
    readonly url?: string
  }
}

/**
 * Why an app-only environment setting of the Microsoft 365 driver was refused.
 *
 * **Details**
 *
 * `UnresolvedReference` means the value still starts with `op://`: the process was started without `op run`, so the
 * reference was never resolved.
 *
 * **Example** (Recognise an unresolved reference)
 *
 * ```ts
 * import { M365EnvProblem } from "@beep/m365/M365Error"
 *
 * M365EnvProblem.is.UnresolvedReference("UnresolvedReference") // => true
 * ```
 *
 * @see {@link M365EnvProblem.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365EnvProblem = LiteralKit(["Missing", "UnresolvedReference", "Unreadable", "Invalid"]).pipe(
  $I.annotate("M365EnvProblem", {
    description: "Why an app-only environment setting of the Microsoft 365 driver was refused."
  })
)

export type M365EnvProblem = typeof M365EnvProblem.Type

export declare namespace M365EnvProblem {
  /**
   * {@link M365EnvProblem} as it is encoded.
   *
   * @see {@link M365EnvProblem} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Missing" | "UnresolvedReference" | "Unreadable" | "Invalid"
}

const envProblemText = (problem: M365EnvProblem): string =>
  M365EnvProblem.match(problem, {
    Missing: () => "is not set. Run the command through op run with an env file of op:// references",
    UnresolvedReference: () => "is an unresolved 1Password reference. Run the command through op run",
    Unreadable: () => "could not be read",
    Invalid: () => "does not hold a valid value"
  })

/**
 * Failure to load the Microsoft 365 app-only lane settings from the environment.
 *
 * **Details**
 *
 * The message names the setting and never its value, so the error is safe to print even when the value is a private
 * key.
 *
 * **Example** (Refuse an unresolved reference)
 *
 * ```ts
 * import { M365EnvError } from "@beep/m365/M365Error"
 *
 * M365EnvError.of("M365_OUTBOX_CLIENT_ID", "UnresolvedReference").message
 * // => "M365_OUTBOX_CLIENT_ID is an unresolved 1Password reference. Run the command through op run."
 * ```
 *
 * @see {@link M365EnvError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class M365EnvError extends S.TaggedError<M365EnvError, { readonly brand: unique symbol }>($I.id("M365EnvError"))(
  "M365EnvError",
  {
    setting: S.String.pipe(
      S.annotateKey({ description: "Name of the environment variable at fault; never its value." })
    ),
    problem: M365EnvProblem.pipe(S.annotateKey({ description: "Why the setting was refused." })),
    message: S.String.pipe(S.annotateKey({ description: "Operator-facing message naming the setting only." }))
  },
  { description: "Failure to load the Microsoft 365 app-only lane settings from the environment." }
) {
  /**
   * Guards whether an unknown value is an {@link M365EnvError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Builds the error for one setting and problem, its message naming the setting only.
   *
   * @category constructors
   */
  static readonly of: {
    /**
     * Data-last: the problem first, for a pipe over the setting's name.
     *
     * **Example** (An invalid setting)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { M365EnvError } from "@beep/m365/M365Error"
     *
     * pipe("M365_OUTBOX_MAILBOX", M365EnvError.of("Invalid")).problem // => "Invalid"
     * ```
     */
    (problem: M365EnvProblem): (self: string) => M365EnvError
    /**
     * Data-first: the setting's name and the problem.
     *
     * **Example** (A missing setting)
     *
     * ```ts
     * import { M365EnvError } from "@beep/m365/M365Error"
     *
     * M365EnvError.of("M365_OUTBOX_MAILBOX", "Missing").problem // => "Missing"
     * ```
     */
    (self: string, problem: M365EnvProblem): M365EnvError
  } = dual(2, (self: string, problem: M365EnvProblem): M365EnvError =>
    M365EnvError.make({ setting: self, problem, message: `${self} ${envProblemText(problem)}.` })
  )
}

export declare namespace M365EnvError {
  /**
   * Encoded representation of {@link M365EnvError}.
   *
   * @see {@link M365EnvError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "M365EnvError"
    readonly setting: string
    readonly problem: M365EnvProblem.Encoded
    readonly message: string
  }
}
