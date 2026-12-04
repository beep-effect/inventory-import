/**
 * The defect of a broken invariant: something the code relies on did not hold. The one thing a reader must not
 * break: it is a defect, never a refusal a person reads, and `Effect.die` takes it, never a text (`bun run beep laws die`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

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
) {}

export declare namespace Invariant {
  /**
   * The defect message carried as data when an invariant fails.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Invariant"
    readonly message: string
  }
}
