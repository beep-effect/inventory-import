/**
 * How a failed run of the ontology's CLI ends: one text on standard error, or nothing when the words are already
 * printed. `bin.main.ts` turns the runtime's own report off, so this is the only place a failure is said.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { makeEnding } from "@beep/cli-help/Ending"

import { GateFailed } from "./Reason.service.ts"

const ending = makeEnding({ alsoSaid: S.is(GateFailed) })

/**
 * The ontology CLI's ending: a gate's failure has printed its own lines.
 *
 * **Example** (Leaving a reported gate failure off standard error)
 *
 * ```ts
 * import * as Cause from "effect/Cause"
 * import * as O from "effect/Option"
 * import { endingText } from "./Ending.rules.ts"
 * import { GateFailed } from "./Reason.service.ts"
 *
 * const failure = GateFailed.make({ gate: "reason" })
 * const cause = Cause.fail(failure)
 * endingText(cause) // => O.none()
 * ```
 *
 * @category formatting
 */
export const endingText = ending.endingText

/**
 * Print the cause to standard error when the gate has not already reported it.
 *
 * @category programs
 */
export const sayEnding = ending.sayEnding
