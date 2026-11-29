/**
 * The failure laws of goals/failures-said (Benjamin, 2026-11-29, "laws for the mechanical shapes"), each held over
 * every code file (`internal/listed.ts`), as the idiom-rules laws are, with no ledger: the sweep that brought each in
 * left no place, so every place is refused. The one thing a reader must not break: each reads syntax only, and a test
 * is not read, since an assertion may squash a cause to compare it.
 *
 * - `squash:check`: a cause reaches words whole, through `failureOf`, `sayCause` or `toastCause` of
 *   `@inventory/client/SayError`, never through `Cause.squash`, which turns an interrupt into an error the person then
 *   reads as "Something went wrong" and drops a defect that stands beside a failure.
 * - `cause-string:check`: a cause is made text by `Formatter.format` (`effect/Formatter`), never by `String(cause)` or
 *   `${cause}`, which read "[object Object]" for an object and lose a nested cause.
 * - `swallow:check`: a failure dropped on purpose names its log level: `Effect.ignore({ log: "Warn" })`, never a bare
 *   `Effect.ignore`, `Effect.ignoreCause` or a promise's `.catch(() => {})`, where nothing is ever known of it.
 *
 * What none reads is what the shapes laws leave out (`shapesLeftOut`), the kit's hashed files among it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { shapesLeftOut } from "./Shapes.check.ts"
import { causeStrings, squashes, swallows } from "./internal/failuresCode.ts"
import type { ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"

/** What the squashed-cause law is. */
export const squashSpec: ListedSpec = {
  check: "squash:check",
  rule: "a cause reaches words whole, never through Cause.squash",
  instead:
    "a Cause.squash outside a test: it turns an interrupt into an error and drops a defect beside a failure. On a screen write failureOf(cause) for what there is to say (none for an interrupt), sayCause(cause, { fields }) for its words or toastCause(cause, { lead }) for a toast, each from @inventory/client/SayError; to read a typed failure write Cause.findErrorOption(cause); to record a cause write Effect.logError(message, cause) or Cause.pretty(cause)",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: squashes,
  exceptions: []
}

/** What the cause-as-text law is. */
export const causeStringSpec: ListedSpec = {
  check: "cause-string:check",
  rule: "a cause is made text by Formatter.format, never by String(cause) or a template",
  instead:
    'a cause made text by String(cause) or ${cause} outside a test: an object reads "[object Object]" and a nested cause is lost. Write Formatter.format(cause) from effect/Formatter, or Cause.pretty(cause) for an Effect Cause',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: causeStrings,
  exceptions: []
}

/** What the silent-swallow law is. */
export const swallowSpec: ListedSpec = {
  check: "swallow:check",
  rule: "a failure dropped on purpose names its log level",
  instead:
    'a swallow that names no log level outside a test: write Effect.ignore({ log: "Warn", message: "what was dropped" }) in a pipe, or Effect.ignore(effect, { log: "Debug", message }) (Effect.ignoreCause takes the same), with Warn where the person loses something and Debug where nothing is lost; for a promise, log in the .catch on the app\'s runtime (runtime.runFork(Effect.logDebug(message, cause))) or make the call an Effect. If the person should know, say it on the screen instead of dropping it',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: swallows,
  exceptions: []
}

/** `laws swallow [file...]`: over the files named, or every file when none is. */
export const swallow = (only: ReadonlyArray<string>) => listedLawOf({ spec: swallowSpec, only })

/** The lines `laws swallow` prints. */
export const swallowSentence = listedSentence(swallowSpec)

/** `laws squash [file...]`: over the files named, or every file when none is. */
export const squash = (only: ReadonlyArray<string>) => listedLawOf({ spec: squashSpec, only })

/** `laws cause-string [file...]`: over the files named, or every file when none is. */
export const causeString = (only: ReadonlyArray<string>) => listedLawOf({ spec: causeStringSpec, only })

/** The lines `laws squash` prints. */
export const squashSentence = listedSentence(squashSpec)

/** The lines `laws cause-string` prints. */
export const causeStringSentence = listedSentence(causeStringSpec)
