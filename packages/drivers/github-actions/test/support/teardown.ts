/**
 * The process exit code a finished action would leave, for suites that run an action's main to its exit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Exit from "effect/Exit"
import * as Runtime from "effect/Runtime"

/**
 * The exit code Effect's default teardown reports for `exit`, or `-1` when the teardown reports none.
 *
 * @category getters
 */
export const exitCodeOf = (exit: Exit.Exit<unknown, unknown>): number => {
  const codes: Array<number> = []
  Runtime.defaultTeardown(exit, (code) => codes.push(code))
  return A.headNonEmpty(A.append(codes, -1))
}
