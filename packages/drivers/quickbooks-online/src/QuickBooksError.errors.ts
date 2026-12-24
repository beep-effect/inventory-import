/**
 * Typed failure hierarchy for QuickBooks Online Accounting API calls, Intuit faults, OAuth lifecycle and transport retries.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { SyncRevision } from "./QuickBooksConfig.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * One error entry inside an Intuit Fault envelope
 *
 * @see {@link QuickBooksFaultItem.Encoded} for fields such as `code` and `message`
 * @category models
 */
export class QuickBooksFaultItem extends S.Opaque<QuickBooksFaultItem, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String.pipe(
      S.annotateKey({ description: "Intuit numeric or string fault code such as 5010 or 6240" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    message: S.String.pipe(
      S.annotateKey({ description: "Short Intuit fault message" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    detail: S.String.pipe(
      S.annotateKey({ description: "Detailed Intuit fault explanation" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    element: S.String.pipe(
      S.annotateKey({ description: "Field or element name reported by Intuit" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("QuickBooksFaultItem", { description: "One error entry inside an Intuit Fault envelope" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksFaultItem {
  /**
   * Encoded Intuit fault item.
   *
   * @see {@link QuickBooksFaultItem} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code?: string
    readonly message?: string
    readonly detail?: string
    readonly element?: string
  }
}

const emptyFaultItemsEffect = Effect.succeed<ReadonlyArray<QuickBooksFaultItem>>([])

/**
 * Decoded Intuit Fault payload preserving fault type, codes, field elements, HTTP status and transaction identifier
 *
 * @see {@link QuickBooksFault.Encoded} for fields such as `faultType` and `status`
 * @category models
 */
export class QuickBooksFault extends S.Opaque<QuickBooksFault, { readonly brand: unique symbol }>()(
  S.Struct({
    faultType: S.String.pipe(
      S.annotateKey({ description: "Intuit fault classification such as ValidationFault or SystemFault" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    status: S.Int.check(S.isBetween({ minimum: 100, maximum: 599 })).pipe(
      S.annotateKey({ description: "HTTP status code returned by Intuit" })
    ),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier from the intuit_tid response header" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    errors: S.Array(QuickBooksFaultItem.pipe(S.annotateKey({ description: "One Intuit fault entry" }))).pipe(
      S.annotateKey({ description: "Ordered list of Intuit error entries in the fault envelope" }),
      S.withConstructorDefault(emptyFaultItemsEffect),
      S.withDecodingDefaultTypeKey(emptyFaultItemsEffect)
    )
  }).pipe(
    $I.annotate("QuickBooksFault", {
      description:
        "Decoded Intuit Fault payload preserving fault type, codes, field elements, HTTP status and transaction identifier"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksFault {
  /**
   * Encoded Intuit fault payload.
   *
   * @see {@link QuickBooksFault} for the schema that checks fields such as `faultType` and `status`
   * @category models
   */
  export interface Encoded {
    readonly faultType?: string
    readonly status: number
    readonly intuitTid?: string
    readonly errors?: ReadonlyArray<QuickBooksFaultItem.Encoded>
  }
}

const sharedFaultFields = {
  operationId: S.String.pipe(S.annotateKey({ description: "QuickBooks Online operation identifier" })),
  message: S.String.pipe(S.annotateKey({ description: "Redacted human-readable failure summary" })),
  fault: QuickBooksFault.pipe(S.annotateKey({ description: "Structured Intuit fault details" }))
} as const

/**
 * QuickBooks Online rejected the request due to invalid input or business validation rules
 *
 * @see {@link QuickBooksValidationError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksValidationError extends S.TaggedError<
  QuickBooksValidationError,
  { readonly brand: unique symbol }
>($I.id("QuickBooksValidationError"))("QuickBooksValidationError", sharedFaultFields, {
  description: "QuickBooks Online rejected the request due to invalid input or business validation rules"
}) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksValidationError {
  /**
   * Encoded validation error.
   *
   * @see {@link QuickBooksValidationError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksValidationError"
    readonly operationId: string
    readonly message: string
    readonly fault: QuickBooksFault.Encoded
  }
}

/**
 * QuickBooks Online rejected authentication credentials on an API call
 *
 * @see {@link QuickBooksAuthError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksAuthError extends S.TaggedError<QuickBooksAuthError, { readonly brand: unique symbol }>(
  $I.id("QuickBooksAuthError")
)("QuickBooksAuthError", sharedFaultFields, {
  description: "QuickBooks Online rejected authentication credentials on an API call"
}) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksAuthError {
  /**
   * Encoded authentication error.
   *
   * @see {@link QuickBooksAuthError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksAuthError"
    readonly operationId: string
    readonly message: string
    readonly fault: QuickBooksFault.Encoded
  }
}

/**
 * Reasons a QuickBooks Online connection requires re-authorization
 *
 * @see {@link ReconnectReason.Encoded} for the input alternatives including `"RefreshTokenRevoked"` and `"RefreshTokenExpired"`
 * @category models
 */
export const ReconnectReason = LiteralKit([
  "RefreshTokenRevoked",
  "RefreshTokenExpired",
  "ConnectionRevoked",
  "ConnectionMissing"
]).pipe(
  $I.annotate("ReconnectReason", {
    description: "Reasons a QuickBooks Online connection requires re-authorization"
  })
)

export type ReconnectReason = typeof ReconnectReason.Type

export declare namespace ReconnectReason {
  /**
   * Encoded reconnect reason literal.
   *
   * @see {@link ReconnectReason} for the schema that distinguishes the cases including `"RefreshTokenRevoked"` and `"RefreshTokenExpired"`
   * @category models
   */
  export type Encoded = "RefreshTokenRevoked" | "RefreshTokenExpired" | "ConnectionRevoked" | "ConnectionMissing"
}

/**
 * The authorized QuickBooks Online grant is revoked or expired and the user must reconnect
 *
 * @see {@link QuickBooksReconnectRequired.Encoded} for fields such as `_tag` and `reason`
 * @category errors
 */
export class QuickBooksReconnectRequired extends S.TaggedError<
  QuickBooksReconnectRequired,
  { readonly brand: unique symbol }
>($I.id("QuickBooksReconnectRequired"))(
  "QuickBooksReconnectRequired",
  {
    reason: ReconnectReason.pipe(S.annotateKey({ description: "Why reconnection is required" })),
    tenantId: S.String.pipe(S.annotateKey({ description: "Tenant identifier for the connection" })),
    realmId: S.String.pipe(S.annotateKey({ description: "Realm identifier for the connection" })),
    message: S.String.pipe(S.annotateKey({ description: "Redacted explanation of the reconnect requirement" })),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier when returned by the token endpoint" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "The authorized QuickBooks Online grant is revoked or expired and the user must reconnect"
  }
) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksReconnectRequired {
  /**
   * Encoded reconnect-required error.
   *
   * @see {@link QuickBooksReconnectRequired} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksReconnectRequired"
    readonly reason: ReconnectReason.Encoded
    readonly tenantId: string
    readonly realmId: string
    readonly message: string
    readonly intuitTid?: string
  }
}

/**
 * QuickBooks Online refused access to the requested resource or feature
 *
 * @see {@link QuickBooksForbiddenError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksForbiddenError extends S.TaggedError<
  QuickBooksForbiddenError,
  { readonly brand: unique symbol }
>($I.id("QuickBooksForbiddenError"))("QuickBooksForbiddenError", sharedFaultFields, {
  description: "QuickBooks Online refused access to the requested resource or feature"
}) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksForbiddenError {
  /**
   * Encoded forbidden error.
   *
   * @see {@link QuickBooksForbiddenError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksForbiddenError"
    readonly operationId: string
    readonly message: string
    readonly fault: QuickBooksFault.Encoded
  }
}

/**
 * QuickBooks Online could not locate the requested entity or endpoint
 *
 * @see {@link QuickBooksNotFoundError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksNotFoundError extends S.TaggedError<QuickBooksNotFoundError, { readonly brand: unique symbol }>(
  $I.id("QuickBooksNotFoundError")
)("QuickBooksNotFoundError", sharedFaultFields, {
  description: "QuickBooks Online could not locate the requested entity or endpoint"
}) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksNotFoundError {
  /**
   * Encoded not-found error.
   *
   * @see {@link QuickBooksNotFoundError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksNotFoundError"
    readonly operationId: string
    readonly message: string
    readonly fault: QuickBooksFault.Encoded
  }
}

/**
 * Optimistic concurrency conflict caused by a stale SyncToken (Intuit fault code 5010)
 *
 * @see {@link QuickBooksStaleSyncTokenError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksStaleSyncTokenError extends S.TaggedError<
  QuickBooksStaleSyncTokenError,
  { readonly brand: unique symbol }
>($I.id("QuickBooksStaleSyncTokenError"))(
  "QuickBooksStaleSyncTokenError",
  {
    ...sharedFaultFields,
    entityId: S.String.pipe(
      S.annotateKey({ description: "Entity identifier involved in the stale update when known" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    syncToken: SyncRevision.pipe(
      S.annotateKey({ description: "Stale SyncToken submitted with the update when known" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "Optimistic concurrency conflict caused by a stale SyncToken (Intuit fault code 5010)"
  }
) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksStaleSyncTokenError {
  /**
   * Encoded stale SyncToken conflict error.
   *
   * @see {@link QuickBooksStaleSyncTokenError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksStaleSyncTokenError"
    readonly operationId: string
    readonly message: string
    readonly fault: QuickBooksFault.Encoded
    readonly entityId?: string
    readonly syncToken?: string
  }
}

/**
 * Conflict reported by QuickBooks Online such as duplicate name or document number
 *
 * @see {@link QuickBooksConflictError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksConflictError extends S.TaggedError<QuickBooksConflictError, { readonly brand: unique symbol }>(
  $I.id("QuickBooksConflictError")
)("QuickBooksConflictError", sharedFaultFields, {
  description: "Conflict reported by QuickBooks Online such as duplicate name or document number"
}) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksConflictError {
  /**
   * Encoded conflict error.
   *
   * @see {@link QuickBooksConflictError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksConflictError"
    readonly operationId: string
    readonly message: string
    readonly fault: QuickBooksFault.Encoded
  }
}

/**
 * QuickBooks Online throttled the request with HTTP 429
 *
 * @see {@link QuickBooksRateLimitError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksRateLimitError extends S.TaggedError<
  QuickBooksRateLimitError,
  { readonly brand: unique symbol }
>($I.id("QuickBooksRateLimitError"))(
  "QuickBooksRateLimitError",
  {
    ...sharedFaultFields,
    retryAfter: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "Retry delay parsed from Retry-After header when supplied" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "QuickBooks Online throttled the request with HTTP 429"
  }
) {
  static readonly is = S.is(this)

  static readonly effectiveDelay = (input: {
    readonly error: QuickBooksRateLimitError
    readonly fallback: Duration.Duration
  }): Duration.Duration => (O.isSome(input.error.retryAfter) ? input.error.retryAfter.value : input.fallback)
}

export declare namespace QuickBooksRateLimitError {
  /**
   * Encoded rate-limit error.
   *
   * @see {@link QuickBooksRateLimitError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksRateLimitError"
    readonly operationId: string
    readonly message: string
    readonly fault: QuickBooksFault.Encoded
    readonly retryAfter?: number
  }
}

/**
 * Transient QuickBooks Online server failure or dropped network transport
 *
 * @see {@link QuickBooksTransientError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksTransientError extends S.TaggedError<
  QuickBooksTransientError,
  { readonly brand: unique symbol }
>($I.id("QuickBooksTransientError"))(
  "QuickBooksTransientError",
  {
    operationId: S.String.pipe(S.annotateKey({ description: "QuickBooks Online operation identifier" })),
    message: S.String.pipe(S.annotateKey({ description: "Redacted transport or server failure summary" })),
    status: S.Int.check(S.isBetween({ minimum: 100, maximum: 599 })).pipe(
      S.annotateKey({ description: "HTTP status code when a response was received" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier when a response header was received" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    responseLost: S.Boolean.pipe(
      S.annotateKey({ description: "True when the request may have reached Intuit before the transport failed" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    retryAfter: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "Retry delay parsed from Retry-After header when supplied" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "Transient QuickBooks Online server failure or dropped network transport"
  }
) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksTransientError {
  /**
   * Encoded transient transport error.
   *
   * @see {@link QuickBooksTransientError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksTransientError"
    readonly operationId: string
    readonly message: string
    readonly status?: number
    readonly intuitTid?: string
    readonly responseLost?: boolean
    readonly retryAfter?: number
  }
}

/**
 * Boundary decoding failure when an Intuit response did not match the expected schema
 *
 * @see {@link QuickBooksDecodeError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksDecodeError extends S.TaggedError<QuickBooksDecodeError, { readonly brand: unique symbol }>(
  $I.id("QuickBooksDecodeError")
)(
  "QuickBooksDecodeError",
  {
    operationId: S.String.pipe(S.annotateKey({ description: "QuickBooks Online operation identifier" })),
    message: S.String.pipe(S.annotateKey({ description: "Redacted decode failure description without payload data" })),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier when present" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "Boundary decoding failure when an Intuit response did not match the expected schema"
  }
) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksDecodeError {
  /**
   * Encoded boundary decode error.
   *
   * @see {@link QuickBooksDecodeError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksDecodeError"
    readonly operationId: string
    readonly message: string
    readonly intuitTid?: string
  }
}

/**
 * Failure reason kinds for the QuickBooks Online OAuth 2.0 flow
 *
 * @see {@link OAuthFailureKind.Encoded} for the input alternatives including `"AccessDenied"` and `"StateMismatch"`
 * @category models
 */
export const OAuthFailureKind = LiteralKit([
  "AccessDenied",
  "StateMismatch",
  "StateExpired",
  "StateReplayed",
  "InvalidCallback",
  "InvalidRealmId",
  "TokenExchangeFailed",
  "TokenRefreshFailed",
  "TokenRevokeFailed",
  "StoreConflict"
]).pipe(
  $I.annotate("OAuthFailureKind", {
    description: "Failure reason kinds for the QuickBooks Online OAuth 2.0 flow"
  })
)

export type OAuthFailureKind = typeof OAuthFailureKind.Type

export declare namespace OAuthFailureKind {
  /**
   * Encoded OAuth failure kind literal.
   *
   * @see {@link OAuthFailureKind} for the schema that distinguishes the cases including `"AccessDenied"` and `"StateMismatch"`
   * @category models
   */
  export type Encoded =
    | "AccessDenied"
    | "StateMismatch"
    | "StateExpired"
    | "StateReplayed"
    | "InvalidCallback"
    | "InvalidRealmId"
    | "TokenExchangeFailed"
    | "TokenRefreshFailed"
    | "TokenRevokeFailed"
    | "StoreConflict"
}

/**
 * Failure during QuickBooks Online OAuth authorization, callback verification, exchange, refresh or revocation
 *
 * @see {@link QuickBooksOAuthError.Encoded} for fields such as `_tag` and `kind`
 * @category errors
 */
export class QuickBooksOAuthError extends S.TaggedError<QuickBooksOAuthError, { readonly brand: unique symbol }>(
  $I.id("QuickBooksOAuthError")
)(
  "QuickBooksOAuthError",
  {
    kind: OAuthFailureKind.pipe(S.annotateKey({ description: "Structured OAuth failure category" })),
    message: S.String.pipe(S.annotateKey({ description: "Redacted OAuth failure description" })),
    providerError: S.String.pipe(
      S.annotateKey({ description: "OAuth error code returned by Intuit when available" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    status: S.Int.check(S.isBetween({ minimum: 100, maximum: 599 })).pipe(
      S.annotateKey({ description: "HTTP status code when the failure came from an Intuit OAuth endpoint" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    intuitTid: S.String.pipe(
      S.annotateKey({ description: "Intuit transaction identifier when present" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description:
      "Failure during QuickBooks Online OAuth authorization, callback verification, exchange, refresh or revocation"
  }
) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksOAuthError {
  /**
   * Encoded OAuth error.
   *
   * @see {@link QuickBooksOAuthError} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksOAuthError"
    readonly kind: OAuthFailureKind.Encoded
    readonly message: string
    readonly providerError?: string
    readonly status?: number
    readonly intuitTid?: string
  }
}

/**
 * Invalid or missing QuickBooks Online driver configuration
 *
 * @see {@link QuickBooksConfigError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class QuickBooksConfigError extends S.TaggedError<QuickBooksConfigError, { readonly brand: unique symbol }>(
  $I.id("QuickBooksConfigError")
)(
  "QuickBooksConfigError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Redacted configuration problem description" }))
  },
  {
    description: "Invalid or missing QuickBooks Online driver configuration"
  }
) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksConfigError {
  /**
   * Encoded configuration error.
   *
   * @see {@link QuickBooksConfigError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksConfigError"
    readonly message: string
  }
}

/**
 * Idempotency rule violation such as an oversized requestid or refusing an unsafe retry on a write operation
 *
 * @see {@link QuickBooksIdempotencyError.Encoded} for fields such as `_tag` and `operationId`
 * @category errors
 */
export class QuickBooksIdempotencyError extends S.TaggedError<
  QuickBooksIdempotencyError,
  { readonly brand: unique symbol }
>($I.id("QuickBooksIdempotencyError"))(
  "QuickBooksIdempotencyError",
  {
    operationId: S.String.pipe(S.annotateKey({ description: "QuickBooks Online operation identifier" })),
    message: S.String.pipe(S.annotateKey({ description: "Explanation of the idempotency refusal" }))
  },
  {
    description:
      "Idempotency rule violation such as an oversized requestid or refusing an unsafe retry on a write operation"
  }
) {
  static readonly is = S.is(this)
}

export declare namespace QuickBooksIdempotencyError {
  /**
   * Encoded idempotency error.
   *
   * @see {@link QuickBooksIdempotencyError} for the schema that checks fields such as `_tag` and `operationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QuickBooksIdempotencyError"
    readonly operationId: string
    readonly message: string
  }
}

/**
 * Union of all typed failures raised by QuickBooks Online Accounting API operations
 *
 * @category errors
 */
export type QuickBooksApiError =
  | QuickBooksValidationError
  | QuickBooksAuthError
  | QuickBooksReconnectRequired
  | QuickBooksForbiddenError
  | QuickBooksNotFoundError
  | QuickBooksStaleSyncTokenError
  | QuickBooksConflictError
  | QuickBooksRateLimitError
  | QuickBooksTransientError
  | QuickBooksDecodeError
  | QuickBooksOAuthError
  | QuickBooksConfigError
  | QuickBooksIdempotencyError
