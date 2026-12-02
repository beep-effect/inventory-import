/**
 * `ColumnCandidate`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** A file column offered for a field that found none, with a few of its values. */
export class ColumnCandidate extends S.Opaque<ColumnCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    source: S.String.pipe(S.annotateKey({ description: "The file column's heading" })),
    samples: S.Array(S.String).pipe(S.annotateKey({ description: "A few of that column's values" }))
  }).pipe($I.annoteSchema("ColumnCandidate", { description: "A file column offered for a field that found none" }))
) {}
/** `ColumnCandidate` as it is encoded. */
export declare namespace ColumnCandidate {
  export interface Encoded {
    readonly source: string
    readonly samples: ReadonlyArray<string>
  }
}
