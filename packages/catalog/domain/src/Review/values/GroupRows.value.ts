/**
 * A group's `rows` text: the rows that got each of its patches, as the JSON the group holds. The one thing not to
 * break: the lists are in the order of `GroupPatches`, one list for each patch.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The rows that got each of a group's patches, as the text the group holds
 *
 * **Details**
 *
 * A group's `rows` text: the rows that got each patch, in the order of `GroupPatches`, as JSON.
 *
 * @category models
 */
export const GroupRows = S.String.pipe(
  S.Array,
  S.Array,
  S.fromJsonString,
  $I.annotate("GroupRows", {
    description: "The rows that got each of a group's patches, as the text the group holds"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
export type GroupRows = typeof GroupRows.Type
export declare namespace GroupRows {
  /**
   * The `GroupRows` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}
