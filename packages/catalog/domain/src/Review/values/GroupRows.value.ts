/**
 * A group's `rows` text: the rows that got each of its patches, as the JSON the group holds. The one thing not to
 * break: the lists are in the order of `GroupPatches`, one list for each patch.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

/**
 * The rows that got each of a group's patches, as the text the group holds
 *
 * **Details**
 *
 * A group's `rows` text: the rows that got each patch, in the order of `GroupPatches`, as JSON.
 *
 * @see {@link GroupRows.Encoded} for the group rows supplied as a string
 * @category models
 */
export const GroupRows = S.String.pipe(
  S.Array,
  S.Array,
  S.fromJsonString,
  $I.annotate("GroupRows", {
    description: "The rows that got each of a group's patches, as the text the group holds"
  }),
  withStatics(codecStatics)
)
export type GroupRows = typeof GroupRows.Type
export declare namespace GroupRows {
  /**
   * The `GroupRows` shape as it is encoded.
   *
   * @see {@link GroupRows} for the schema that checks the group rows supplied as a string
   * @category models
   */
  export type Encoded = string
}
