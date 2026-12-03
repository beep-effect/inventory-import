/**
 * What the agent record's CLI prints when a run ends in failure, once, at its entry. The one thing a reader must not
 * break: a failure whose words are already on the screen (one carrying its own sentence, or the help) is not said
 * again; anything else prints its whole cause.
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

/** A failure whose words are already on the screen: one with its own sentence, or the help the CLI printed. */
const alreadySaid = (error: unknown): boolean =>
  S.is(CliError.ShowHelp)(error) || (P.isObject(error) && P.isNotUndefined(CliError.getUserMessage(error)))

/** A reason of a cause with nothing left to say: no failure, or one already said. */
const said = (reason: Cause.Reason<unknown>): boolean => !Cause.isFailReason(reason) || alreadySaid(reason.error)

/**
 * The text a failed run ends with, or none when there is nothing left to say.
 *
 * @category rules
 */
export const endingText = (cause: Cause.Cause<unknown>): O.Option<string> =>
  Cause.hasInterruptsOnly(cause) || (!Cause.hasDies(cause) && A.every(cause.reasons, said))
    ? O.none()
    : cause.pipe(Cause.pretty, O.some)

/**
 * Prints how a failed run ended, on standard error, once: `endingText`'s text, or nothing.
 *
 * @category rules
 */
export const sayEnding: (cause: Cause.Cause<unknown>) => Effect.Effect<void> = flow(
  endingText,
  O.match({ onNone: () => Effect.void, onSome: Console.error })
)
