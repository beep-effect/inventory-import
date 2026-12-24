/**
 * `ActPart`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Patch } from "./Patch.value.ts"
import { RowKey } from "./RowKey.value.ts"

/**
 * The rows of one press that got the same patch
 *
 * **Details**
 *
 * Some rows of a press on several rows, and the one patch each of them got.
 *
 * @see {@link ActPart.Encoded} for the `patch` and `rows` fields
 * @category models
 */
export class ActPart extends S.Opaque<ActPart, { readonly brand: unique symbol }>()(
  S.Struct({
    patch: Patch.pipe(S.annotateKey({ description: "What the press did to each of these rows" })),
    rows: S.Array(RowKey)
      .check(S.isMinLength(1))
      .pipe(S.annotateKey({ description: "The rows that got it, in the order the press wrote them" }))
  }).pipe($I.annotate("ActPart", { description: "The rows of one press that got the same patch" }))
) {}
export declare namespace ActPart {
  /**
   * `ActPart` as it is encoded.
   *
   * @see {@link ActPart} for the schema that checks the `patch` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly patch: Patch.Encoded
    readonly rows: ReadonlyArray<RowKey.Encoded>
  }
}
