/**
 * What `DraftRows` has written of one import, read back whole for `ImportReview`: its decided rows, what its matches
 * took back, and its place. The one thing not to break: an import nothing was written for reads as staged, never as
 * missing.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { TakenBack } from "../../Import/values/TakenBack.value.ts"
import { $I } from "../../internal/identity.ts"
import { DecisionRow } from "./DecisionRow.value.ts"
import { DraftPlace } from "./DraftPlace.value.ts"
import { DraftStart } from "./DraftStart.value.ts"

/**
 * The draft's start, its rows, what its matches took back and its place
 *
 * **Details**
 *
 * What `DraftRows` has written of one import, as `ImportReview` reads it: every row that holds a decision, as it reads
 * now, the parts its matches took back, its place and its recorded start. An import nothing was written for has no
 * start, rows or take-backs, and its place defaults to change 0, open.
 *
 * **Gotchas**
 *
 * `place` carries no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct.
 *
 * @see {@link DraftRead.Encoded} for fields such as `decisions` and `takenBack`
 * @category models
 */
export class DraftRead extends S.Opaque<DraftRead, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: S.Array(DecisionRow).pipe(
      S.annotateKey({ description: "Every row that holds a decision, as it reads" })
    ),
    takenBack: S.Array(TakenBack).pipe(S.annotateKey({ description: "The parts the import's matches took back" })),
    place: DraftPlace,
    start: DraftStart.pipe(S.OptionFromOptionalKey)
  }).pipe(
    $I.annotate("DraftRead", {
      description: "The draft's start, its rows, what its matches took back and its place"
    })
  )
) {}
export declare namespace DraftRead {
  /**
   * The `DraftRead` shape as it is encoded.
   *
   * @see {@link DraftRead} for the schema that checks fields such as `decisions` and `takenBack`
   * @category models
   */
  export interface Encoded {
    readonly decisions: ReadonlyArray<DecisionRow.Encoded>
    readonly takenBack: ReadonlyArray<TakenBack.Encoded>
    readonly place: DraftPlace.Encoded
    readonly start?: DraftStart.Encoded
  }
}
