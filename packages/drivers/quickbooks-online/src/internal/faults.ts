/**
 * Pure Intuit Fault extraction, Retry-After parsing and HTTP-to-typed-error classification.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"

import { UnknownValue } from "@beep/schema/Wire"

import type { QuickBooksApiError } from "../QuickBooksError.errors.ts"
import {
  QuickBooksAuthError,
  QuickBooksConflictError,
  QuickBooksFault,
  QuickBooksFaultItem,
  QuickBooksForbiddenError,
  QuickBooksNotFoundError,
  QuickBooksRateLimitError,
  QuickBooksStaleSyncTokenError,
  QuickBooksTransientError,
  QuickBooksValidationError
} from "../QuickBooksError.errors.ts"

/**
 * Narrows an unknown value to a plain string-keyed JSON object record.
 *
 * @category converting
 */
export const asRecord = (value: unknown): O.Option<Readonly<Record<string, unknown>>> =>
  P.isObject(value) ? O.some(value) : O.none()

/**
 * Trims surrounding whitespace from a wire string using Effect Schema's Trim codec.
 *
 * @category converting
 */
export const trimText = (raw: string): string => {
  const trimmed = S.decodeOption(S.Trim)(raw)
  return O.isSome(trimmed) ? trimmed.value : raw
}

const readStringField = (input: {
  readonly record: Readonly<Record<string, unknown>>
  readonly keys: ReadonlyArray<string>
}): O.Option<string> =>
  A.findFirst(input.keys, (key) => {
    const entry = R.get(input.record, key)
    return O.isSome(entry) && P.isString(entry.value) && Str.isNonEmpty(entry.value)
  }).pipe(
    O.flatMap((key) => R.get(input.record, key)),
    O.filter(P.isString)
  )

const decodeFaultItem = (raw: unknown): O.Option<QuickBooksFaultItem> =>
  O.map(asRecord(raw), (record) =>
    QuickBooksFaultItem.make({
      code: readStringField({ record, keys: ["code", "Code"] }),
      message: readStringField({ record, keys: ["Message", "message"] }),
      detail: readStringField({ record, keys: ["Detail", "detail"] }),
      element: readStringField({ record, keys: ["element", "Element"] })
    })
  )

const extractFaultArray = (faultObj: Readonly<Record<string, unknown>>): ReadonlyArray<QuickBooksFaultItem> => {
  const rawErrors = O.orElse(R.get(faultObj, "Error"), () => R.get(faultObj, "error"))
  if (O.isNone(rawErrors)) return []
  if (A.isArray(rawErrors.value)) {
    return A.getSomes(A.map(rawErrors.value, decodeFaultItem))
  }
  return O.match(decodeFaultItem(rawErrors.value), {
    onNone: () => [],
    onSome: (item) => [item]
  })
}

/**
 * Extracts a structured QuickBooksFault from a decoded JSON object when it contains a top-level or nested Fault node.
 *
 * @category converting
 */
export const extractJsonFault = (input: {
  readonly payload: unknown
  readonly status: number
  readonly intuitTid: O.Option<string>
}): O.Option<QuickBooksFault> => {
  const root = asRecord(input.payload)
  if (O.isNone(root)) return O.none()
  const direct = O.orElse(R.get(root.value, "Fault"), () => R.get(root.value, "fault"))
  const fromQuery = O.flatMap(R.get(root.value, "QueryResponse"), (qr) =>
    O.flatMap(asRecord(qr), (qrObj) => O.orElse(R.get(qrObj, "Fault"), () => R.get(qrObj, "fault")))
  )
  const faultNode = direct.pipe(
    O.orElse(() => fromQuery),
    O.flatMap(asRecord)
  )
  if (O.isNone(faultNode)) return O.none()
  return O.some(
    QuickBooksFault.make({
      faultType: readStringField({ record: faultNode.value, keys: ["type", "Type"] }),
      status: input.status,
      intuitTid: input.intuitTid,
      errors: extractFaultArray(faultNode.value)
    })
  )
}

/**
 * Parses an HTTP Retry-After header (seconds or HTTP-date) into an Effect Duration.
 *
 * @category converting
 */
export const parseRetryAfter = (input: {
  readonly headers: Headers.Headers
  readonly nowMillis: number
}): O.Option<Duration.Duration> =>
  O.flatMap(Headers.get(input.headers, "retry-after"), (raw) => {
    const trimmed = trimText(raw)
    if (/^\d+$/.test(trimmed)) {
      const seconds = Number(trimmed)
      return seconds >= 0 ? O.some(Duration.seconds(seconds)) : O.none()
    }
    const parsedDate = Date.parse(trimmed)
    if (Number.isNaN(parsedDate)) return O.none()
    const deltaMs = parsedDate - input.nowMillis
    return O.some(Duration.millis(deltaMs > 0 ? deltaMs : 0))
  })

/**
 * Reads Intuit's intuit_tid correlation header from response headers.
 *
 * @category getters
 */
export const readIntuitTid = (headers: Headers.Headers): O.Option<string> => Headers.get(headers, "intuit_tid")

const firstErrorCode = (fault: QuickBooksFault): O.Option<string> =>
  O.flatMap(A.head(fault.errors), (item) => item.code)

const summaryFromFault = (input: { readonly fault: QuickBooksFault; readonly fallback: string }): string => {
  const summary = A.head(input.fault.errors).pipe(O.flatMap((item) => O.orElse(item.message, () => item.detail)))
  return O.isSome(summary) ? summary.value : input.fallback
}

const isStaleObjectFault = (fault: QuickBooksFault): boolean =>
  A.some(fault.errors, (item) => O.exists(item.code, (code) => code === "5010"))

const isConflictFault = (fault: QuickBooksFault): boolean =>
  fault.status === 409 ||
  A.some(fault.errors, (item) => O.exists(item.code, (code) => code === "6140" || code === "6240" || code === "630"))

const isAuthFault = (fault: QuickBooksFault): boolean =>
  fault.status === 401 ||
  O.exists(fault.faultType, (kind) => kind === "AuthenticationFault" || kind === "AUTHENTICATION") ||
  A.some(fault.errors, (item) => O.exists(item.code, (code) => code === "100" || code === "110" || code === "3200"))

const isNotFoundFault = (fault: QuickBooksFault): boolean =>
  fault.status === 404 || A.some(fault.errors, (item) => O.exists(item.code, (code) => code === "610"))

const isForbiddenFault = (fault: QuickBooksFault): boolean =>
  fault.status === 403 ||
  O.exists(fault.faultType, (kind) => kind === "AuthorizationFault" || kind === "AUTHORIZATION") ||
  A.some(fault.errors, (item) => O.exists(item.code, (code) => code === "5020" || code === "120"))

const isTransientStatus = (status: number): boolean =>
  status === 500 || status === 502 || status === 503 || status === 504 || status === 408

/**
 * Maps a decoded Intuit Fault and HTTP metadata into the most specific typed QuickBooksApiError.
 *
 * @category converting
 */
export const classifyFault = (input: {
  readonly operationId: string
  readonly fault: QuickBooksFault
  readonly headers: Headers.Headers
  readonly nowMillis: number
  readonly entityId: O.Option<string>
  readonly syncToken: O.Option<string>
}): QuickBooksApiError => {
  const { fault, operationId } = input
  const message = summaryFromFault({
    fault,
    fallback: `QuickBooks Online operation ${operationId} failed with HTTP ${fault.status}`
  })
  if (fault.status === 429) {
    return QuickBooksRateLimitError.make({
      operationId,
      message,
      fault,
      retryAfter: parseRetryAfter({ headers: input.headers, nowMillis: input.nowMillis })
    })
  }
  if (isStaleObjectFault(fault)) {
    return QuickBooksStaleSyncTokenError.make({
      operationId,
      message,
      fault,
      entityId: input.entityId,
      syncToken: input.syncToken
    })
  }
  if (isAuthFault(fault)) {
    return QuickBooksAuthError.make({ operationId, message, fault })
  }
  if (isForbiddenFault(fault)) {
    return QuickBooksForbiddenError.make({ operationId, message, fault })
  }
  if (isNotFoundFault(fault)) {
    return QuickBooksNotFoundError.make({ operationId, message, fault })
  }
  if (isConflictFault(fault)) {
    return QuickBooksConflictError.make({ operationId, message, fault })
  }
  if (isTransientStatus(fault.status) || O.exists(fault.faultType, (kind) => kind === "SystemFault")) {
    return QuickBooksTransientError.make({
      operationId,
      message,
      status: O.some(fault.status),
      intuitTid: fault.intuitTid,
      responseLost: fault.status >= 500,
      retryAfter: parseRetryAfter({ headers: input.headers, nowMillis: input.nowMillis })
    })
  }
  return QuickBooksValidationError.make({ operationId, message, fault })
}

/**
 * Parses raw error response text as JSON when possible and returns a structured QuickBooksFault.
 *
 * @category converting
 */
export const faultFromResponseText = (input: {
  readonly text: string
  readonly status: number
  readonly intuitTid: O.Option<string>
}): QuickBooksFault => {
  const decoded = UnknownValue.FromJson.decodeOption(input.text)
  const fromJson = O.flatMap(decoded, (payload) =>
    extractJsonFault({ payload, status: input.status, intuitTid: input.intuitTid })
  )
  if (O.isSome(fromJson)) return fromJson.value
  return QuickBooksFault.make({
    status: input.status,
    intuitTid: input.intuitTid,
    errors: [
      QuickBooksFaultItem.make({
        code: O.some(String(input.status)),
        message: O.some(`HTTP ${input.status} response from QuickBooks Online`)
      })
    ]
  })
}

/**
 * Returns the first Intuit error code on a fault when available.
 *
 * @category getters
 */
export const primaryFaultCode = firstErrorCode
