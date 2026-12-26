/**
 * The defect of a broken invariant: something the code relies on did not hold. The one thing a reader must not
 * break: it is a defect, never a refusal a person reads, and `Effect.die` takes it, never a text (`bun run beep laws die`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"

import { $I } from "./internal/identity.ts"

/**
 * A broken invariant: something the code relies on did not hold. A defect, never a refusal.
 *
 * **Details**
 *
 * Something the code relies on did not hold: a count that answered no row, a binding that is not there. It goes to
 * `Effect.die`, so its log line has a tag to search by and a stack: `Effect.die(Invariant.make({ message: "item count
 * returned no row" }))`. The message is the error's own, so `Cause.pretty` prints it after the tag; it says what broke
 * for whoever reads the log, with row content and secrets omitted. A refusal the person can act on uses a typed failure.
 *
 * decision: 2026-11-29-not-sent-elsewhere-is-a-refusal
 *
 * @see {@link Invariant.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class Invariant extends S.TaggedError<Invariant, { readonly brand: unique symbol }>($I.id("Invariant"))(
  "Invariant",
  {
    message: S.String.pipe(
      S.annotateKey({ description: "What broke, for whoever reads the log: never row content or a secret." })
    )
  },
  {
    description: "A broken invariant: something the code relies on did not hold. A defect, never a refusal."
  }
) {
  static readonly is = S.is(this)
}

export declare namespace Invariant {
  /**
   * The defect message carried as data when an invariant fails.
   *
   * @see {@link Invariant} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Invariant"
    readonly message: string
  }
}

/**
 * Dies with `Invariant` when the Schema refuses the value, as a `SchemaError` (a decode or an encode) or as the bare
 * `SchemaIssue` a class's `makeEffect` fails with; the message says which value.
 *
 * **Details**
 *
 * A value our own code made, or our own tables hold, that its own Schema refuses: right code rules it out, so it is a
 * defect named at its place, never `Effect.orDie`.
 *
 * decision: 2026-12-01-a-defect-is-named-at-its-place
 *
 * **Example** (Naming a stored value that fails its schema)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { Invariant, ownValue } from "@inventory/kernel/Invariant"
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
