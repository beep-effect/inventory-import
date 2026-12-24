/**
 * Some rows of a group and the one patch each of them got. The one thing not to break: every row of a part got that
 * same patch.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Patch } from "./Patch.value.ts"

/**
 * Some rows of a group and the one patch each of them got
 *
 * @see {@link Part.Encoded} for the `patch` and `rows` fields
 * @category models
 */
export class Part extends S.Opaque<Part, { readonly brand: unique symbol }>()(
  S.Struct({
    patch: Patch.annotateKey({ description: "The patch each of the rows got" }),
    rows: S.Array(S.String.annotateKey({ description: "A row's id" })).annotateKey({
      description: "The rows that got the patch"
    })
  }).pipe($I.annotate("Part", { description: "Some rows of a group and the one patch each of them got" }))
) {}
export declare namespace Part {
  /**
   * The `Part` shape as it is encoded.
   *
   * @see {@link Part} for the schema that checks the `patch` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly patch: Patch.Encoded
    readonly rows: ReadonlyArray<string>
  }
}
