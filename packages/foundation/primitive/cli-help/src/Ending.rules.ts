/**
 * How a failed run of a CLI ends: one text on standard error, or nothing when the words are already printed. The CLI's
 * entry turns the runtime's own report off, so this is the only place a failure is said. The one thing not to break:
 * every failure that reaches the entry is said exactly once.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

/**
 * How one CLI's failed run ends.
 *
 * @category models
 */
export interface Ending {
  /**
   * The text a failed run ends with, or none when there is nothing left to say: an interrupt, or failures whose
   * words are already printed. Anything else is the whole cause, with every reason and its stack.
   */
  readonly endingText: (cause: Cause.Cause<unknown>) => O.Option<string>
  /** Prints how a failed run ended, on standard error, once: `endingText`'s text, or nothing. */
  readonly sayEnding: (cause: Cause.Cause<unknown>) => Effect.Effect<void>
}

/**
 * The ending of a CLI whose own failures, named by `alsoSaid`, print their words before they reach the entry. The
 * help the CLI printed and a failure carrying its own message for the person are always taken as said.
 *
 * **Example** (Avoiding a second report for a failure already printed)
 *
 * ```ts
 * import * as Cause from "effect/Cause"
 * import * as O from "effect/Option"
 * import { makeEnding } from "@beep/cli-help/Ending"
 *
 * const ending = makeEnding({ alsoSaid: (error) => error === "Gate failed" })
 * const reported = ending.endingText(Cause.fail("Gate failed"))
 * const unexpected = ending.endingText(Cause.fail("Unknown command"))
 * O.isNone(reported) // => true
 * O.isSome(unexpected) // => true
 * ```
 *
 * @category constructors
 */
export const makeEnding = (options: {
  /** Whether a failure of this CLI has already printed its words. */
  readonly alsoSaid: (error: unknown) => boolean
}): Ending => {
  const alreadySaid = (error: unknown): boolean =>
    options.alsoSaid(error) ||
    S.is(CliError.ShowHelp)(error) ||
    (P.isObject(error) && P.isNotUndefined(CliError.getUserMessage(error)))
  const said = (reason: Cause.Reason<unknown>): boolean => !Cause.isFailReason(reason) || alreadySaid(reason.error)
  const endingText: Ending["endingText"] = (cause) =>
    Cause.hasInterruptsOnly(cause) || (!Cause.hasDies(cause) && A.every(cause.reasons, said))
      ? O.none()
      : cause.pipe(Cause.pretty, O.some)
  const sayEnding: Ending["sayEnding"] = flow(endingText, O.match({ onNone: () => Effect.void, onSome: Console.error }))
  return { endingText, sayEnding }
}
