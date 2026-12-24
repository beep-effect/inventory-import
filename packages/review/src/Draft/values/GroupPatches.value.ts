/**
 * `GroupPatches`, as `ReviewRegion.schema.ts` first wrote it privately: exported now that several
 * shapes, each in its own file, read it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { Patch } from "./Patch.value.ts"

/**
 * A group act's patches as one text: its distinct patches, in the order of its parts.
 *
 * @see {@link GroupPatches.Encoded} for the group patches supplied as a string
 * @category models
 */
export const GroupPatches = Patch.pipe(
  S.Array,
  S.fromJsonString,
  $I.annotate("GroupPatches", {
    description: "A group act's patches as one text: its distinct patches, in the order of its parts."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type GroupPatches = typeof GroupPatches.Type
export declare namespace GroupPatches {
  /**
   * `GroupPatches` as it is encoded.
   *
   * @see {@link GroupPatches} for the schema that checks the group patches supplied as a string
   * @category models
   */
  export type Encoded = string
}
