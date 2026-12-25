/**
 * The lines that one effect of a test prints, told apart from those of the tests that share its console.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as TestConsole from "effect/testing/TestConsole"

/**
 * Run `effect`, and give what it returned with the lines it printed.
 *
 * The tests of one `layer` block share one console, so every line there says nothing about who printed it.
 *
 * @category testing
 */
export const withLines = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<{ readonly value: A; readonly lines: ReadonlyArray<string> }, E, R> =>
  TestConsole.logLines.pipe(
    Effect.flatMap((before) =>
      Effect.zipWith(effect, TestConsole.logLines, (value, after) => ({
        value,
        lines: A.filter(A.drop(after, before.length), P.isString)
      }))
    )
  )
