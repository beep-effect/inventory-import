/**
 * Defensive reads of GitHub's response headers.
 *
 * **Details**
 *
 * octokit hands headers back as a plain object whose values may be `string`,
 * `number` or absent depending on the fetch implementation, so every read here
 * is defensive about both. Header names are already lowercased by octokit.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Str from "effect/String"

/**
 * Reads a present, non-empty header value as a string.
 *
 * **Details**
 *
 * Numeric values are converted to strings; missing headers, empty strings and
 * values of other types yield `undefined`.
 *
 * @category getters
 */
export const headerString: {
  /**
   * Data-first: the headers and the header's name.
   *
   * **Example** (Read numeric and empty headers)
   *
   * ```ts
   * import { headerString } from "./headers.ts"
   *
   * headerString({ "x-ratelimit-remaining": 5 }, "x-ratelimit-remaining") // => "5"
   * ```
   */
  (headers: R.ReadonlyRecord<string, unknown> | undefined, name: string): string | undefined
  /**
   * Data-last: the header's name, giving a reader of headers.
   *
   * **Example** (Read an empty header in a pipe)
   *
   * ```ts
   * import { headerString } from "./headers.ts"
   *
   * headerString("retry-after")({ "retry-after": "" }) // => undefined
   * ```
   */
  (name: string): (headers: R.ReadonlyRecord<string, unknown> | undefined) => string | undefined
} = dual(2, (headers: R.ReadonlyRecord<string, unknown> | undefined, name: string): string | undefined => {
  const value = headers?.[name]
  if (P.isString(value)) return Str.isNonEmpty(value) ? value : undefined
  if (P.isNumber(value)) return String(value)
  return undefined
})

/**
 * Parses a header value as a finite integer.
 *
 * **Details**
 *
 * Finite numeric input is truncated toward zero. Missing or non-finite values
 * yield `undefined`.
 *
 * @category getters
 */
export const headerNumber: {
  /**
   * Data-first: the headers and the header's name.
   *
   * **Example** (Truncate a delay)
   *
   * ```ts
   * import { headerNumber } from "./headers.ts"
   *
   * headerNumber({ "retry-after": "2.9" }, "retry-after") // => 2
   * ```
   */
  (headers: R.ReadonlyRecord<string, unknown> | undefined, name: string): number | undefined
  /**
   * Data-last: the header's name, giving a reader of headers.
   *
   * **Example** (Reject a non-finite value in a pipe)
   *
   * ```ts
   * import { headerNumber } from "./headers.ts"
   *
   * headerNumber("retry-after")({ "retry-after": "Infinity" }) // => undefined
   * ```
   */
  (name: string): (headers: R.ReadonlyRecord<string, unknown> | undefined) => number | undefined
} = dual(2, (headers: R.ReadonlyRecord<string, unknown> | undefined, name: string): number | undefined => {
  const raw = headerString(headers, name)
  if (P.isUndefined(raw)) return undefined
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined
})

const atMostSafe = (millis: number): number => Math.min(Number.MAX_SAFE_INTEGER, millis)

/**
 * How long GitHub asked us to wait, in milliseconds, or `undefined` when it
 * did not ask.
 *
 * **Details**
 *
 * Two mechanisms, checked in GitHub's own order of specificity:
 *
 * 1. `retry-after`: whole seconds, sent for secondary rate limits and abuse
 *    detection. Authoritative when present.
 * 2. `x-ratelimit-remaining: 0` plus `x-ratelimit-reset`: the primary rate
 *    limit, where the reset is an absolute epoch **second**. Only meaningful
 *    when the budget is actually exhausted: every successful response carries a
 *    reset header too, and treating that as a delay would make every call look
 *    rate-limited.
 *
 * `nowMillis` is a parameter rather than a wall-clock read so this stays pure
 * and so a test can pin it.
 *
 * @category getters
 */
export const retryAfterMillisFrom: {
  /**
   * Data-first: the headers and the current time in milliseconds.
   *
   * **Example** (Prefer retry-after over the primary reset)
   *
   * ```ts
   * import { retryAfterMillisFrom } from "./headers.ts"
   *
   * retryAfterMillisFrom({ "retry-after": "2", "x-ratelimit-remaining": "0", "x-ratelimit-reset": "60" }, 59000)
   * // => 2000
   * ```
   */
  (headers: R.ReadonlyRecord<string, unknown> | undefined, nowMillis: number): number | undefined
  /**
   * Data-last: the current time in milliseconds, giving a reader of headers.
   *
   * **Example** (Ignore a reset while budget remains)
   *
   * ```ts
   * import { retryAfterMillisFrom } from "./headers.ts"
   *
   * retryAfterMillisFrom(59000)({ "x-ratelimit-remaining": "1", "x-ratelimit-reset": "60" }) // => undefined
   * ```
   */
  (nowMillis: number): (headers: R.ReadonlyRecord<string, unknown> | undefined) => number | undefined
} = dual(2, (headers: R.ReadonlyRecord<string, unknown> | undefined, nowMillis: number): number | undefined => {
  const retryAfterSeconds = headerNumber(headers, "retry-after")
  if (P.isNotUndefined(retryAfterSeconds) && retryAfterSeconds >= 0) {
    return atMostSafe(retryAfterSeconds * 1000)
  }
  const remaining = headerNumber(headers, "x-ratelimit-remaining")
  const reset = headerNumber(headers, "x-ratelimit-reset")
  if (P.isNotUndefined(remaining) && remaining <= 0 && P.isNotUndefined(reset)) {
    return atMostSafe(Math.max(0, reset * 1000 - nowMillis))
  }
  return undefined
})
