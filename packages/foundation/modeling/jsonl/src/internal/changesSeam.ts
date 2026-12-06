/**
 * Test seams inside `Journal.changes`.
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"

import { $I } from "./identity.ts"

/**
 * An effect `changes` runs right after it reads whether the journal is already
 * terminal or closed, and before it acts on that answer.
 *
 * **Details**
 *
 * Defaults to `Effect.void`. Regression tests provide an effect that appends a
 * terminal envelope or closes the journal at exactly this point, so the race
 * between the terminal read and the hub subscription is driven
 * deterministically instead of by timing.
 *
 * **Example** (Run an effect at the terminal check)
 *
 * ```ts
 * import { AfterTerminalCheck } from "./changesSeam.ts"
 * import * as Effect from "effect/Effect"
 *
 * const program = AfterTerminalCheck.pipe(
 *   Effect.flatten,
 *   Effect.provideService(AfterTerminalCheck, Effect.log("terminal state read"))
 * )
 *
 * await Effect.runPromise(program)
 * ```
 *
 * @category services
 */
export const AfterTerminalCheck: Context.Reference<Effect.Effect<void>> = Context.Reference<Effect.Effect<void>>(
  $I.id("AfterTerminalCheck"),
  { defaultValue: () => Effect.void }
)
