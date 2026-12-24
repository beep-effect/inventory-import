/**
 * The person's decisions the server has not taken, as this browser keeps them between visits.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Line } from "./Line.value.ts"
import { Named } from "./Named.value.ts"
import { Side } from "./Side.value.ts"

/**
 * The unsent decisions and unresolved lines kept by this tab
 *
 * **Details**
 *
 * The person's decisions the server has not taken, as this browser keeps them between visits: after a reload they come
 * back as they were. `confirms`: how many confirms the import had in the picture they were decided over, none when that
 * is not known. `leftOver`: decisions left over by an import that was closed, kept only until the result has named them.
 *
 * @see {@link Waiting.Encoded} for fields such as `rows` and `lines`
 * @category models
 */
export class Waiting extends S.Opaque<Waiting, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.Record(S.String, Side),
    lines: S.Record(S.String, Line),
    confirms: S.Option(S.Int),
    leftOver: S.Option(Named)
  }).pipe($I.annotate("Waiting", { description: "The unsent decisions and unresolved lines kept by this tab" }))
) {}
export declare namespace Waiting {
  /**
   * The encoded form accepted by the `Waiting` schema.
   *
   * @see {@link Waiting} for the schema that checks fields such as `rows` and `lines`
   * @category models
   */
  export interface Encoded {
    readonly rows: R.ReadonlyRecord<string, Side.Encoded>
    readonly lines: R.ReadonlyRecord<string, Line.Encoded>
    readonly confirms: O.Option<number>
    readonly leftOver: O.Option<Named.Encoded>
  }
}
