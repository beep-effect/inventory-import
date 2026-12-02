/**
 * `Variant`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import { Count } from "./Count.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** A file's spelling of a value and how many rows have it. */
export const Variant = S.Struct({
  from: S.String.pipe(S.annotateKey({ description: "The value as the file spells it" })),
  count: Count.pipe(S.annotateKey({ description: "How many rows of the group have it" }))
}).pipe($I.annoteSchema("Variant", { description: "A file's spelling of a value and how many rows have it" }))

/** The decoded value of `Variant`. */
export type Variant = typeof Variant.Type
/** `Variant` as it is encoded. */
export declare namespace Variant {
  export interface Encoded {
    readonly from: string
    readonly count: number
  }
}
