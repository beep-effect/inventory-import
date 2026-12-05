/**
 * Reports an invariant defect at the operation that produced or stored a value its own schema refuses.
 *
 * **Details**
 *
 * decision: 2026-12-01-a-defect-is-named-at-its-place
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
 * **Example** (Naming a stored value that fails its schema)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { Invariant } from "@inventory/kernel/Invariant"
 * import { ownValue } from "./ownValue.ts"
 *
 * const read = S.decodeUnknownEffect(S.Array(S.String))([3]).pipe(ownValue("The stored search patterns are invalid"))
 * const defect = Exit.findDefect(await Effect.runPromiseExit(read))
 * Result.isSuccess(defect) && S.is(Invariant)(defect.success) && defect.success.message
 * // => "The stored search patterns are invalid"
 * ```
 *
 * @category combinators
 */
export const ownValue =
  (message: string) =>
  <A, R>(effect: Effect.Effect<A, S.SchemaError | SchemaIssue.Issue, R>): Effect.Effect<A, never, R> =>
    Effect.catch(effect, () => Effect.die(Invariant.make({ message })))
