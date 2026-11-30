/**
 * What a run printed, read from `TestConsole`, which `it.effect` and `layer(...)` provide. A `layer(...)` block builds
 * its context, and so its console, once for all its tests, so its lines carry over between them: a test marks the
 * counts before a run and reads only what that run printed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as TestConsole from "effect/testing/TestConsole"

/** What standard output and standard error hold now, in that order: for a test that has the console to itself. */
export const consoleLines = Effect.all([TestConsole.logLines, TestConsole.errorLines], { concurrency: 1 })

/** How many lines standard output and standard error hold now: the mark `linesSince` and `printedSince` read from. */
export const consoleMark = Effect.map(consoleLines, ([logs, errors]) => [A.length(logs), A.length(errors)] as const)

/** What standard output and standard error were given since `mark`, each as its lines, in that order. */
export const linesSince = Effect.fn("linesSince")(function* ([logMark, errorMark]: readonly [
  number,
  number
]): Effect.fn.Return<readonly [ReadonlyArray<unknown>, ReadonlyArray<unknown>]> {
  const [logs, errors] = yield* consoleLines
  return [A.drop(logs, logMark), A.drop(errors, errorMark)] as const
})

/** What was printed since `mark`: standard output's lines, then standard error's, one string a line. */
export const printedSince = Effect.fn("printedSince")(function* (
  mark: readonly [number, number]
): Effect.fn.Return<string> {
  const [logs, errors] = yield* linesSince(mark)
  return A.join(A.map(A.appendAll(logs, errors), String), "\n")
})
