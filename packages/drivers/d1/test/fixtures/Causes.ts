/**
 * Reading what a failed driver call ended with, for a test to compare.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"

/**
 * The defects and the failures a Cause holds, in order.
 *
 * @category getters
 */
export const reasonsOf = <E>(cause: Cause.Cause<E>) => ({
  defects: A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect),
  failures: A.map(A.filter(cause.reasons, Cause.isFailReason), (reason) => reason.error)
})
