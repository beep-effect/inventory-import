/**
 * A save nobody waits for any more.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Side } from "./Side.value.ts"

/**
 * A save that stopped being awaited and the rows it still owes
 *
 * **Details**
 *
 * A save nobody waits for any more: the rows it carried as they were sent (each on the revision it was made on), and
 * the rows of it nothing else accounts for. The draft that closed with it out named every row of it but those the
 * closed picture held as sent (`owed`, with that picture's revision `closedAt`); a row she decides again since is
 * accounted for by that decision. Its answer accounts for an owed row only: a decision is named or on a line once.
 *
 * @see {@link Stray.Encoded} for fields such as `rows` and `owed`
 * @category models
 */
export class Stray extends S.Opaque<Stray, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.Record(S.String, Side),
    owed: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    closedAt: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0)))
  }).pipe($I.annotate("Stray", { description: "A save that stopped being awaited and the rows it still owes" }))
) {}
export declare namespace Stray {
  /**
   * The encoded form accepted by the `Stray` schema, with `rows`, `owed`, `closedAt`.
   *
   * @see {@link Stray} for the schema that checks fields such as `rows` and `owed`
   * @category models
   */
  export interface Encoded {
    readonly rows: R.ReadonlyRecord<string, Side.Encoded>
    readonly owed: ReadonlyArray<string>
    readonly closedAt: number
  }
}
