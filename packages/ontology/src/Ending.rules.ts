/**
 * How a failed run of the ontology's CLI ends: one text on standard error, or nothing when the words are already
 * printed. `bin.main.ts` turns the runtime's own report off, so this is the only place a failure is said.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { makeEnding } from "@beep/cli-help/Ending"

import { GateFailed } from "./Reason.service.ts"

/**
 * The ontology CLI's ending: a gate's failure has printed its own lines.
 *
 * @example endingText(Cause.fail(GateFailed.make({ gate: "reason" }))) // O.none()
 * @example program.pipe(Effect.tapCause(sayEnding), BunRuntime.runMain({ disableErrorReporting: true }))
 *
 * @category rules
 */
export const { endingText, sayEnding } = makeEnding({ alsoSaid: S.is(GateFailed) })
