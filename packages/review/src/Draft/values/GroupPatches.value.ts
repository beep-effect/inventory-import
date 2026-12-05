/**
 * `GroupPatches`, as `ReviewRegion.schema.ts` first wrote it privately: exported now that several
 * shapes, each in its own file, read it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Patch } from "./Patch.value.ts"

/**
 * A group act's patches as one text: its distinct patches, in the order of its parts.
 *
 * @category models
 */
export const GroupPatches = Patch.pipe(
  S.Array,
  S.fromJsonString,
  $I.annotate("GroupPatches", {
    description: "A group act's patches as one text: its distinct patches, in the order of its parts."
  })
)

/** The decoded value of `GroupPatches`. */
export type GroupPatches = typeof GroupPatches.Type
export declare namespace GroupPatches {
  /**
   * `GroupPatches` as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}
