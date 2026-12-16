/**
 * The live cases' reading of a failed spawn: whether the platform reported that the executable does not exist, which
 * is the one failure that skips a case instead of failing it.
 *
 * @packageDocumentation
 */

import * as Match from "effect/Match"
import type * as PlatformError from "effect/PlatformError"

/** Whether a failure is the platform's report that the executable does not exist. */
export const isNotFound = (error: PlatformError.PlatformError): boolean =>
  Match.value(error.reason).pipe(
    Match.tag("NotFound", () => true),
    Match.orElse(() => false)
  )
