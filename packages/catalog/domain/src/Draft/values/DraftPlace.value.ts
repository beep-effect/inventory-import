/**
 * The import's place as `DraftRows` writes it: the last change written whole, and where the import stood there. The
 * one thing not to break: the place passes an act on a group only once both its events are written.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { DraftStanding } from "./DraftStanding.value.ts"

/**
 * The last change of an import written whole, and where the import stood there
 *
 * **Details**
 *
 * The import's place: the last change every input of which has been written, and where the import stood there. An act
 * on a group is two events, the import's count and the group's rows, and the place passes its change only once both
 * are written.
 *
 * @see {@link DraftPlace.Encoded} for the `change` and `standing` fields
 * @category models
 */
export class DraftPlace extends S.Opaque<DraftPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    change: Change.pipe(S.annotateKey({ description: "The last change written whole; 0 as staged" })),
    standing: DraftStanding
  }).pipe(
    $I.annotate("DraftPlace", {
      description: "The last change of an import written whole, and where the import stood there"
    })
  )
) {}
export declare namespace DraftPlace {
  /**
   * The `DraftPlace` shape as it is encoded.
   *
   * @see {@link DraftPlace} for the schema that checks the `change` and `standing` fields
   * @category models
   */
  export interface Encoded {
    readonly change: number
    readonly standing: DraftStanding.Encoded
  }
}
