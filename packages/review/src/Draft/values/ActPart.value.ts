/**
 * `ActPart`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import { Patch } from "./Patch.value.ts"
import { RowKey } from "./RowKey.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Some rows of a press on several rows, and the one patch each of them got. */
export class ActPart extends S.Opaque<ActPart, { readonly brand: unique symbol }>()(
  S.Struct({
    patch: Patch.pipe(S.annotateKey({ description: "What the press did to each of these rows" })),
    rows: S.Array(RowKey)
      .check(S.isMinLength(1))
      .pipe(S.annotateKey({ description: "The rows that got it, in the order the press wrote them" }))
  }).pipe($I.annoteSchema("ActPart", { description: "The rows of one press that got the same patch" }))
) {}
/** `ActPart` as it is encoded. */
export declare namespace ActPart {
  export interface Encoded {
    readonly patch: Patch.Encoded
    readonly rows: ReadonlyArray<RowKey.Encoded>
  }
}
