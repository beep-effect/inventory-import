/**
 * The reads of a thrown failure that the REST and the GraphQL classification share.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"

/**
 * The prose GitHub writes when a create met a resource that already exists.
 *
 * **Example** (Recognize a duplicate in prose)
 *
 * ```ts
 * import { ALREADY_EXISTS } from "./failures.ts"
 *
 * ALREADY_EXISTS.test("Reference already exists") // => true
 * ```
 *
 * @category constants
 */
export const ALREADY_EXISTS = /already exists/i

/**
 * A thrown value read as a record of its own fields, or `undefined` when it is not an object.
 *
 * **Example** (Read a thrown value)
 *
 * ```ts
 * import { asRecord } from "./failures.ts"
 *
 * asRecord({ status: 404 }) // => { status: 404 }
 * asRecord("boom") // => undefined
 * ```
 *
 * @category converting
 */
export const asRecord = (value: unknown): Record<string, unknown> | undefined => (P.isObject(value) ? value : undefined)

/**
 * Whether an HTTP status is a server-side failure.
 *
 * **Example** (Classify statuses)
 *
 * ```ts
 * import { isServerFailure } from "./failures.ts"
 *
 * isServerFailure(502) // => true
 * isServerFailure(404) // => false
 * ```
 *
 * @category predicates
 */
export const isServerFailure = (status: number): boolean => status >= 500

/**
 * The kind of a 403: a rate limit when GitHub advised a delay, otherwise a refused credential.
 *
 * **Example** (Read a 403)
 *
 * ```ts
 * import { forbiddenKind } from "./failures.ts"
 *
 * forbiddenKind(undefined) // => "Unauthorized"
 * forbiddenKind(1000) // => "RateLimited"
 * ```
 *
 * @category converting
 */
export const forbiddenKind = (retryAfterMillis: number | undefined): "Unauthorized" | "RateLimited" =>
  P.isUndefined(retryAfterMillis) ? "Unauthorized" : "RateLimited"
