/**
 * The one error of the Box driver: a redacted technical failure that says why the call failed, which SDK operation
 * it was, and what Box answered, without any name, path or provider text a caller did not ask for.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { BoxMethodName } from "./generated/BoxModels.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why a call through the Box driver failed, redacted to a closed set of reasons.
 *
 * **Example** (Recognise a refused status)
 *
 * ```ts
 * import { BoxErrorReason } from "@beep/box/BoxError"
 *
 * BoxErrorReason.is.ResponseStatus("ResponseStatus") // => true
 * ```
 *
 * @see {@link BoxErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BoxErrorReason = LiteralKit([
  "Config",
  "RequestEncoding",
  "ResponseDecoding",
  "ResponseStatus",
  "SdkShape",
  "SdkThrown",
  "Stream",
  "Transport"
]).pipe(
  $I.annotate("BoxErrorReason", {
    description: "Why a call through the Box driver failed, redacted to a closed set of reasons."
  })
)

export type BoxErrorReason = typeof BoxErrorReason.Type

export declare namespace BoxErrorReason {
  /**
   * Encoded representation of {@link BoxErrorReason}.
   *
   * @see {@link BoxErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Config"
    | "RequestEncoding"
    | "ResponseDecoding"
    | "ResponseStatus"
    | "SdkShape"
    | "SdkThrown"
    | "Stream"
    | "Transport"
}

/**
 * The kind of item a Box conflict names, kept from the conflict's details.
 *
 * @see {@link BoxConflictResourceType.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Box's own item types, read from its conflict details as written
export const BoxConflictResourceType = LiteralKit(["file", "folder", "web_link"]).pipe(
  $I.annotate("BoxConflictResourceType", {
    description: "The kind of item a Box conflict names, kept from the conflict's details."
  })
)

export type BoxConflictResourceType = typeof BoxConflictResourceType.Type

export declare namespace BoxConflictResourceType {
  /**
   * Encoded representation of {@link BoxConflictResourceType}.
   *
   * @see {@link BoxConflictResourceType} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "file" | "folder" | "web_link"
}

/**
 * The class of the value that caused a failure, kept without its message.
 *
 * @see {@link BoxErrorCause.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BoxErrorCause = LiteralKit([
  "AbortError",
  "BlockedHostError",
  "BoxApiError",
  "BoxSdkError",
  "ConfigError",
  "Error",
  "RangeError",
  "SchemaError",
  "String",
  "SyntaxError",
  "TypeError",
  "Unknown"
]).pipe(
  $I.annotate("BoxErrorCause", {
    description: "The class of the value that caused a failure, kept without its message."
  })
)

export type BoxErrorCause = typeof BoxErrorCause.Type

export declare namespace BoxErrorCause {
  /**
   * Encoded representation of {@link BoxErrorCause}.
   *
   * @see {@link BoxErrorCause} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "AbortError"
    | "BlockedHostError"
    | "BoxApiError"
    | "BoxSdkError"
    | "ConfigError"
    | "Error"
    | "RangeError"
    | "SchemaError"
    | "String"
    | "SyntaxError"
    | "TypeError"
    | "Unknown"
}

/** A Box item id: one to 32 digits, which never carries the item's name. */
const BoxItemId = S.String.check(S.isPattern(/^[0-9]{1,32}$/u, { description: "One to 32 decimal digits." })).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** A file's content hash as Box reports it: forty lowercase hexadecimal digits. */
const BoxContentSha1 = S.String.check(
  S.isPattern(/^[0-9a-f]{40}$/u, { description: "Forty lowercase hexadecimal digits." })
).pipe(withStatics((schema) => ({ is: S.is(schema) })))

/** One of Box's error codes: lowercase words joined by underscores. */
const BoxErrorCode = S.String.check(
  S.isPattern(/^[a-z][a-z0-9_]{0,127}$/u, { description: "A lowercase word of Box's error codes." })
).pipe(withStatics((schema) => ({ is: S.is(schema) })))

/** The id Box gives a request, kept to correlate a failure with Box's logs. */
const BoxRequestId = S.String.check(
  S.isPattern(/^[A-Za-z0-9._:-]{1,200}$/u, { description: "Box's technical id of one request." })
).pipe(withStatics((schema) => ({ is: S.is(schema) })))

/** An HTTP status code, from 100 to 599. */
const BoxHttpStatus = S.Int.check(S.isBetween({ minimum: 100, maximum: 599 })).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * The box-node-sdk version the driver is built and generated against, stamped on every error.
 *
 * **Example** (The version an error names)
 *
 * ```ts
 * import { BoxError, boxSdkVersion } from "@beep/box/BoxError"
 *
 * BoxError.fromReason("Config").sdkVersion === boxSdkVersion // => true
 * ```
 *
 * @category constants
 */
export const boxSdkVersion = "10.21.0"

/** The box-node-sdk version the driver is built against. */
const BoxSdkVersion = S.Literal(boxSdkVersion)

/**
 * One item of a Box conflict: its id, its kind and, for a file, its content hash and size.
 *
 * @see {@link BoxApiFailureConflict.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxApiFailureConflict extends S.Opaque<BoxApiFailureConflict, { readonly brand: unique symbol }>()(
  S.Struct({
    id: BoxItemId.pipe(S.annotateKey({ description: "The conflicting item's id." })),
    type: BoxConflictResourceType.pipe(S.annotateKey({ description: "The conflicting item's kind." })),
    sha1: S.OptionFromOptionalKey(BoxContentSha1).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The conflicting file's content hash, when Box gave it." })
    ),
    size: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The conflicting file's size in bytes, when Box gave it." })
    )
  }).pipe(
    $I.annotate("BoxApiFailureConflict", {
      description: "One item of a Box conflict: its id, its kind and, for a file, its content hash and size."
    })
  )
) {}

export declare namespace BoxApiFailureConflict {
  /**
   * Encoded representation of {@link BoxApiFailureConflict}.
   *
   * @see {@link BoxApiFailureConflict} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly type: BoxConflictResourceType.Encoded
    readonly sha1?: string
    readonly size?: number
  }
}

/**
 * The conflicts Box named in a failure, and how many there were.
 *
 * @see {@link BoxApiFailureContext.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxApiFailureContext extends S.Opaque<BoxApiFailureContext, { readonly brand: unique symbol }>()(
  S.Struct({
    conflictCount: S.Natural.pipe(S.annotateKey({ description: "How many conflicts Box named." })),
    conflicts: S.Array(BoxApiFailureConflict).pipe(
      S.annotateKey({ description: "The conflicts whose id and kind could be read." })
    )
  }).pipe(
    $I.annotate("BoxApiFailureContext", {
      description: "The conflicts Box named in a failure, and how many there were."
    })
  )
) {}

export declare namespace BoxApiFailureContext {
  /**
   * Encoded representation of {@link BoxApiFailureContext}.
   *
   * @see {@link BoxApiFailureContext} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly conflictCount: number
    readonly conflicts: ReadonlyArray<BoxApiFailureConflict.Encoded>
  }
}

/**
 * A failure as a serializer may keep it: the error's classifications and nothing else.
 *
 * @see {@link BoxErrorDiagnostic.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxErrorDiagnostic extends S.Opaque<BoxErrorDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the provider's name as diagnostics of every driver carry it
    provider: S.tag("box"),
    reason: BoxErrorReason.pipe(S.annotateKey({ description: "Why the call failed." })),
    cause: S.OptionFromOptionalKey(BoxErrorCause).pipe(
      S.annotateKey({ description: "The class of what caused the failure, when known." })
    ),
    code: S.OptionFromOptionalKey(BoxErrorCode).pipe(S.annotateKey({ description: "Box's error code, when given." })),
    context: S.OptionFromOptionalKey(BoxApiFailureContext).pipe(
      S.annotateKey({ description: "The conflicts Box named, when any." })
    ),
    method: S.OptionFromOptionalKey(BoxMethodName).pipe(
      S.annotateKey({ description: "The SDK operation that failed, when known." })
    ),
    requestId: S.OptionFromOptionalKey(BoxRequestId).pipe(
      S.annotateKey({ description: "Box's id of the request, when given." })
    ),
    sdkVersion: BoxSdkVersion.pipe(S.annotateKey({ description: "The box-node-sdk version of the driver." })),
    status: S.OptionFromOptionalKey(BoxHttpStatus).pipe(
      S.annotateKey({ description: "The HTTP status Box answered, when it answered." })
    )
  }).pipe(
    $I.annotate("BoxErrorDiagnostic", {
      description: "A failure as a serializer may keep it: the error's classifications and nothing else."
    })
  )
) {}

export declare namespace BoxErrorDiagnostic {
  /**
   * Encoded representation of {@link BoxErrorDiagnostic}.
   *
   * @see {@link BoxErrorDiagnostic} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly provider: "box"
    readonly reason: BoxErrorReason.Encoded
    readonly cause?: BoxErrorCause.Encoded
    readonly code?: string
    readonly context?: BoxApiFailureContext.Encoded
    readonly method?: BoxMethodName.Encoded
    readonly requestId?: string
    readonly sdkVersion: "10.21.0"
    readonly status?: number
  }
}

/**
 * What is known about a failure when the error is made: each part is kept only when it passes its check.
 *
 * @category models
 */
export type BoxErrorOptions = {
  readonly cause?: unknown
  readonly code?: string
  readonly context?: BoxApiFailureContext
  readonly method?: BoxMethodName
  readonly requestId?: string
  readonly status?: number
}

/** A property of an object, when the value is one and reading it does not throw. */
const readProperty =
  (key: PropertyKey) =>
  (value: unknown): O.Option<unknown> =>
    P.isObject(value)
      ? pipe(
          Result.try(() => Reflect.get(value, key)),
          Result.match({ onFailure: () => O.none<unknown>(), onSuccess: O.fromUndefinedOr })
        )
      : O.none()

/** A reader of one property of an object, kept when it passes `guard`. */
const readAs =
  <A>(guard: (value: unknown) => value is A) =>
  (key: PropertyKey) =>
  (value: unknown): O.Option<A> =>
    readProperty(key)(value).pipe(O.filter(guard))

const readString = readAs(P.isString)

const readNumber = readAs(S.is(S.Finite))

/** The class of a failure's cause: its tag, its name, or whether it is text at all. */
const causeLabel = (cause: unknown): BoxErrorCause =>
  A.headNonEmpty(
    A.append(
      A.getSomes([
        O.filter(O.liftPredicate(P.isString)(cause), BoxErrorCause.is),
        O.filter(readString("_tag")(cause), BoxErrorCause.is),
        O.filter(readString("name")(cause), BoxErrorCause.is)
      ]),
      P.isString(cause) ? BoxErrorCause.Enum.String : BoxErrorCause.Enum.Unknown
    )
  )

const readConflict = (conflict: unknown): O.Option<BoxApiFailureConflict> =>
  O.flatMap(
    O.all({
      id: O.filter(readString("id")(conflict), BoxItemId.is),
      type: O.filter(readString("type")(conflict), BoxConflictResourceType.is)
    }),
    ({ id, type }) =>
      O.some(
        BoxApiFailureConflict.make({
          id,
          type,
          sha1: O.filter(readString("sha1")(conflict), BoxContentSha1.is),
          size: O.filter(readNumber("size")(conflict), S.is(S.Natural))
        })
      )
  )

const conflictList = (conflicts: unknown): O.Option<ReadonlyArray<unknown>> =>
  A.isArray(conflicts) ? O.some(conflicts) : P.isObject(conflicts) ? O.some([conflicts]) : O.none()

/** The conflicts named in a failure's context, as one object or a list. */
const readContext = (responseInfo: unknown): O.Option<BoxApiFailureContext> =>
  pipe(
    readProperty("contextInfo")(responseInfo),
    O.flatMap(readProperty("conflicts")),
    O.flatMap(conflictList),
    O.map((conflicts) =>
      BoxApiFailureContext.make({
        conflictCount: conflicts.length,
        conflicts: A.getSomes(A.map(conflicts, readConflict))
      })
    )
  )

/** Why the SDK failed: Box answered with a status, or it threw. */
const reasonOf = (cause: unknown): BoxErrorReason =>
  O.isSome(readProperty("responseInfo")(cause)) ? BoxErrorReason.Enum.ResponseStatus : BoxErrorReason.Enum.SdkThrown

/**
 * A redacted technical failure of the Box driver.
 *
 * **Details**
 *
 * The message is the reason alone. A cause is kept as its class, an error code and a request id only when they match
 * Box's forms, and a status only when it is an HTTP status, so no text Box or a caller wrote reaches a log.
 *
 * **Example** (A failure of the configuration)
 *
 * ```ts
 * import { BoxError } from "@beep/box/BoxError"
 *
 * BoxError.fromReason("Config").message // => "Config"
 * ```
 *
 * @see {@link BoxError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class BoxError extends S.TaggedError<BoxError, { readonly brand: unique symbol }>($I.id("BoxError"))(
  "BoxError",
  {
    reason: BoxErrorReason.pipe(S.annotateKey({ description: "Why the call failed." })),
    cause: S.OptionFromOptionalKey(BoxErrorCause).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The class of what caused the failure, when known." })
    ),
    code: S.OptionFromOptionalKey(BoxErrorCode).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Box's error code, when given." })
    ),
    context: S.OptionFromOptionalKey(BoxApiFailureContext).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The conflicts Box named, when any." })
    ),
    method: S.OptionFromOptionalKey(BoxMethodName).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The SDK operation that failed, when known." })
    ),
    requestId: S.OptionFromOptionalKey(BoxRequestId).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Box's id of the request, when given." })
    ),
    sdkVersion: BoxSdkVersion.pipe(
      S.withConstructorDefault(Effect.succeed(boxSdkVersion)),
      S.annotateKey({ description: "The box-node-sdk version of the driver." })
    ),
    status: S.OptionFromOptionalKey(BoxHttpStatus).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The HTTP status Box answered, when it answered." })
    )
  },
  { description: "A redacted technical failure of the Box driver." }
) {
  /**
   * Guards whether an unknown value is a {@link BoxError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Whether two errors have equal declared fields.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Encodes an error to its encoded form.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Decodes an encoded error, refusing what is not one.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  /**
   * The error as JSON text, the form a log or a test reads.
   *
   * @category converting
   */
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )

  /**
   * Builds the error for a reason and what is known about the failure, each part kept only when it passes its check.
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-last: what is known first, for a pipe.
     *
     * **Example** (A transport failure of one operation)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { BoxError, type BoxErrorReason } from "@beep/box/BoxError"
     *
     * const reason: BoxErrorReason = "Transport"
     * pipe(reason, BoxError.fromReason({ method: "files.getFileById" })).reason // => "Transport"
     * ```
     */
    (options: BoxErrorOptions): (self: BoxErrorReason) => BoxError
    /**
     * Data-first: the reason and, when known, what else is known.
     *
     * **Example** (A refused status)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { BoxError } from "@beep/box/BoxError"
     *
     * O.contains(BoxError.fromReason("ResponseStatus", { status: 404 }).status, 404) // => true
     * ```
     */
    (self: BoxErrorReason, options?: BoxErrorOptions): BoxError
  } = dual(
    (args) => P.isString(args[0]),
    (self: BoxErrorReason, options?: BoxErrorOptions): BoxError => {
      const known = <K extends keyof BoxErrorOptions>(key: K): O.Option<Exclude<BoxErrorOptions[K], undefined>> =>
        O.fromUndefinedOr(options).pipe(O.flatMap((given) => O.fromUndefinedOr(given[key])))
      return BoxError.make({
        reason: self,
        cause: known("cause").pipe(O.map(causeLabel)),
        code: known("code").pipe(O.filter(BoxErrorCode.is)),
        context: known("context"),
        method: known("method"),
        requestId: known("requestId").pipe(O.filter(BoxRequestId.is)),
        status: known("status").pipe(O.filter(BoxHttpStatus.is))
      })
    }
  )

  /**
   * Builds the error for anything an SDK call failed with: what Box answered, when it answered, and the class of the
   * failure.
   *
   * **Example** (A value the SDK threw)
   *
   * ```ts
   * import { BoxError } from "@beep/box/BoxError"
   *
   * BoxError.fromUnknown({ method: "files.getFileById", cause: new TypeError("no") }).reason // => "SdkThrown"
   * ```
   *
   * @category constructors
   */
  static readonly fromUnknown = (failure: { readonly method: BoxMethodName; readonly cause: unknown }): BoxError => {
    const responseInfo = readProperty("responseInfo")(failure.cause)
    return BoxError.make({
      reason: reasonOf(failure.cause),
      cause: O.some(causeLabel(failure.cause)),
      code: responseInfo.pipe(O.flatMap(readString("code")), O.filter(BoxErrorCode.is)),
      context: responseInfo.pipe(O.flatMap(readContext)),
      method: O.some(failure.method),
      requestId: responseInfo.pipe(O.flatMap(readString("requestId")), O.filter(BoxRequestId.is)),
      status: responseInfo.pipe(O.flatMap(readNumber("statusCode")), O.filter(BoxHttpStatus.is))
    })
  }

  /**
   * The error as a serializer may keep it.
   *
   * **Example** (The diagnostic of a configuration failure)
   *
   * ```ts
   * import { BoxError } from "@beep/box/BoxError"
   *
   * BoxError.toDiagnostic(BoxError.fromReason("Config")).provider // => "box"
   * ```
   *
   * @category converting
   */
  static readonly toDiagnostic = (error: BoxError): BoxErrorDiagnostic =>
    BoxErrorDiagnostic.make({
      provider: "box",
      reason: error.reason,
      cause: error.cause,
      code: error.code,
      context: error.context,
      method: error.method,
      requestId: error.requestId,
      sdkVersion: error.sdkVersion,
      status: error.status
    })

  override get message(): string {
    return this.reason
  }

  override toString(): string {
    return `${this._tag}: ${this.message}`
  }

  override toJSON(): BoxErrorDiagnostic {
    return BoxError.toDiagnostic(this)
  }
}

export declare namespace BoxError {
  /**
   * Encoded representation of {@link BoxError}.
   *
   * @see {@link BoxError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BoxError"
    readonly reason: BoxErrorReason.Encoded
    readonly cause?: BoxErrorCause.Encoded
    readonly code?: string
    readonly context?: BoxApiFailureContext.Encoded
    readonly method?: BoxMethodName.Encoded
    readonly requestId?: string
    readonly sdkVersion: "10.21.0"
    readonly status?: number
  }
}
