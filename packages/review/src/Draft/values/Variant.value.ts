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
 * @category models
 */
export const Variant = S.Struct({
  from: S.String.pipe(S.annotateKey({ description: "The value as the file spells it" })),
  count: Count.pipe(S.annotateKey({ description: "How many rows of the group have it" }))
}).pipe($I.annotate("Variant", { description: "A file's spelling of a value and how many rows have it" }))

/** The decoded value of `Variant`. */
export type Variant = typeof Variant.Type
export declare namespace Variant {
  /**
   * `Variant` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly from: string
    readonly count: number
  }
}
