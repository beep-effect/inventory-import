/**
 * A value our own code made, or our own tables hold, that its own Schema refuses: right code rules it out, so it is a
 * defect named at its place with the kernel's `Invariant`, never `Effect.orDie`. The domain's twin of catalog-host's,
 * which cannot import it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"

import { Invariant } from "@inventory/kernel/Invariant"

/**
 * Dies with `Invariant` when the Schema refuses the value, as a `SchemaError` (a decode or an encode) or as the bare
 * `SchemaIssue` a class's `makeEffect` fails with; the message says which value.
 *
 * **Details**
 *
 * `S.encodeEffect(StringList)(patterns).pipe(ownValue("ItemStore.page: the search patterns did not encode"))`
 *
 * **Example** (Name the value that failed its own schema)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { Invariant } from "@inventory/kernel/Invariant"
 * import { ownValue } from "./ownValue.ts"
 *
 * const encode = S.encodeEffect(S.Int)
 * const invalid = encode(1.5).pipe(ownValue("The row number must be a whole number"))
 * const defect = invalid.pipe(Effect.runSyncExit, Exit.findDefect)
 *
 * Result.isSuccess(defect) && S.is(Invariant)(defect.success) && defect.success.message
 * // => "The row number must be a whole number"
 * ```
 *
 * @category combinators
 */
export const ownValue =
  (message: string) =>
  <A, R>(effect: Effect.Effect<A, S.SchemaError | SchemaIssue.Issue, R>): Effect.Effect<A, never, R> =>
    Effect.catch(effect, () => Effect.die(Invariant.make({ message })))
