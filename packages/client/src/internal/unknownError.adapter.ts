/**
 * The guard used to decide which failures can be tracked in a WeakSet. The one thing a reader must not break:
 * primitive failures must be logged on each occurrence.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"

/** WeakSet accepts object failures only; null and primitive failures are logged on each occurrence. */
export const UnknownError = { isWeakKey: (error: unknown): error is object => P.isObjectOrArray(error) }
