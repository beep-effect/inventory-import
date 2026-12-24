/**
 * `GroupRows`, as `ReviewRegion.schema.ts` first wrote it privately: exported now that several
 * shapes, each in its own file, read it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { RowKey } from "./RowKey.value.ts"

/**
 * A group act's rows as one text: the rows that got each patch, in the order of `GroupPatches`.
 *
 * @see {@link GroupRows.Encoded} for the group rows supplied as a string
 * @category models
 */
export const GroupRows = RowKey.pipe(
  S.Array,
  S.Array,
  S.fromJsonString,
  $I.annotate("GroupRows", {
    description: "A group act's rows as one text: the rows that got each patch, in the order of `GroupPatches`."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type GroupRows = typeof GroupRows.Type
export declare namespace GroupRows {
  /**
   * `GroupRows` as it is encoded.
   *
   * @see {@link GroupRows} for the schema that checks the group rows supplied as a string
   * @category models
   */
  export type Encoded = string
}
