/**
 * What the CLI prints when a run ends in failure, once, at its root (`bin.main.ts`, before `runMain`, which is told not
 * to print). The one thing a reader must not break: every failure that reaches the root is said exactly once. What was
 * already said is not said again: a rule's findings (`CheckFailed`), a rule that stopped (`CheckStopped`), an edit hook's refusal (`HookRefused`), a Turbo
 * run that printed its own failures (`CheckRunFailed`), a forwarded CLI or a tool that did (`ForwardFailed`, `ToolFailed`), the help
 * shown for a command typed wrong and a message the command line printed itself. A command that could not do its work
 * (`RepoError`) prints its one sentence. Anything else, a defect or a failure no command names, prints its whole cause,
 * `Cause.pretty`, with every reason and its stack.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CheckFailed, CheckStopped, HookRefused, RepoError } from "./Cli.errors.ts"
import { ToolFailed } from "./Tool.schema.ts"
import { CheckRunFailed } from "./commands/Check/CheckSummary.schema.ts"
import { ForwardFailed } from "./commands/Forward/Forward.schema.ts"

/**
 * The repository's failures whose words are already on the screen: the exit code is all that is left of them. Turbo
 * printed what failed for a `CheckRunFailed`, a forwarded CLI for a `ForwardFailed`, and a tool for a `ToolFailed`: each only carries its exit code.
 */
const AlreadySaid = S.Union([CheckFailed, CheckStopped, HookRefused, CheckRunFailed, ForwardFailed, ToolFailed]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A failure whose words are already on the screen: one of `AlreadySaid`, help, or a message the CLI printed. */
const alreadySaid = (error: unknown): boolean =>
  AlreadySaid.is(error) ||
  S.is(CliError.ShowHelp)(error) ||
  (P.isObject(error) && P.isNotUndefined(CliError.getUserMessage(error)))

/**
 * The text a failed run ends with, or none when there is nothing left to say: an interrupt (the person stopped it), or
 * failures whose words are already printed.
 *
 * **Example** (Showing the reason a repository read failed)
 *
 * ```ts
 * import * as Cause from "effect/Cause"
 * import * as O from "effect/Option"
 * import { RepoError } from "./Cli.errors.ts"
 * import { endingText } from "./Ending.rules.ts"
 *
 * const failure = RepoError.make({ path: "a.json", message: "a.json could not be read" })
 * failure.pipe(Cause.fail, endingText) // => O.some("a.json could not be read")
 * ```
 *
 * @category formatting
 */
export const endingText = (cause: Cause.Cause<unknown>): O.Option<string> => {
  if (Cause.hasInterruptsOnly(cause)) return O.none()
  // A defect beside anything else is a bug: the whole cause, with every reason and its stack.
  if (Cause.hasDies(cause)) return cause.pipe(Cause.pretty, O.some)
  const failures = A.flatMap(cause.reasons, (reason) => (Cause.isFailReason(reason) ? [reason.error] : []))
  const left = A.filter(failures, (error) => !alreadySaid(error))
  if (A.isReadonlyArrayEmpty(left)) return O.none()
  const sentences = A.flatMap(left, (error) => (RepoError.is(error) ? [error.message] : []))
  return sentences.length === left.length ? O.some(A.join(sentences, "\n")) : cause.pipe(Cause.pretty, O.some)
}

/**
 * Prints how a failed run ended, on standard error, once: `endingText`'s text, or nothing.
 *
 * **Details**
 *
 * At the Bun entry point, attach `Effect.tapCause(sayEnding)` and disable the runtime’s default error reporting
 * so the final message appears once.
 *
 * @category formatting
 */
export const sayEnding = (cause: Cause.Cause<unknown>): Effect.Effect<void> =>
  cause.pipe(endingText, O.match({ onNone: () => Effect.void, onSome: (text) => Console.error(text) }))
