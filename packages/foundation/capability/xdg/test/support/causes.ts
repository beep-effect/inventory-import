/**
 * A failure with a stack, to carry as an error's `cause` in this package's tests.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"

/**
 * A failure raised by a test, carrying a stack like any thrown error.
 *
 * @category errors
 */
export class FixtureFailure extends Data.TaggedError("FixtureFailure")<{ readonly detail: string }> {}
