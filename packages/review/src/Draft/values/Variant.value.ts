/**
 * `Variant`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Count } from "./Count.value.ts"

/**
 * A file's spelling of a value and how many rows have it
 *
 * @see {@link Variant.Encoded} for the `from` and `count` fields
 * @category models
 */
export const Variant = S.Struct({
  from: S.String.pipe(S.annotateKey({ description: "The value as the file spells it" })),
  count: Count.pipe(S.annotateKey({ description: "How many rows of the group have it" }))
}).pipe($I.annotate("Variant", { description: "A file's spelling of a value and how many rows have it" }))

export type Variant = typeof Variant.Type
export declare namespace Variant {
  /**
   * `Variant` as it is encoded.
   *
   * @see {@link Variant} for the schema that checks the `from` and `count` fields
   * @category models
   */
  export interface Encoded {
    readonly from: string
    readonly count: number
  }
}
