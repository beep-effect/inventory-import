/**
 * How a failed run of the ontology's CLI ends: one text on standard error, or nothing when the words are already
 * printed. `bin.main.ts` turns the runtime's own report off, so this is the only place a failure is said.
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

import { GateFailed } from "./Reason.service.ts"

/** A failure whose words are already on the screen: a gate's own lines, or the help the CLI printed. */
const alreadySaid = (error: unknown): boolean =>
  S.is(GateFailed)(error) ||
  S.is(CliError.ShowHelp)(error) ||
  (P.isObject(error) && P.isNotUndefined(CliError.getUserMessage(error)))

/** A reason of a cause with nothing left to say: no failure, or one already said. */
const said = (reason: Cause.Reason<unknown>): boolean => !Cause.isFailReason(reason) || alreadySaid(reason.error)

/**
 * The text a failed run ends with, or none when there is nothing left to say: an interrupt, or failures whose words
 * are already printed. Anything else is the whole cause, with every reason and its stack.
 *
 * @example endingText(Cause.fail(GateFailed.make({ gate: "reason" }))) // O.none()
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
 * @example program.pipe(Effect.tapCause(sayEnding), BunRuntime.runMain({ disableErrorReporting: true }))
 *
 * @category rules
 */
export const sayEnding: (cause: Cause.Cause<unknown>) => Effect.Effect<void> = flow(
  endingText,
  O.match({ onNone: () => Effect.void, onSome: Console.error })
)
