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

/** A group act's rows as one text: the rows that got each patch, in the order of `GroupPatches`. */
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

/** The decoded value of `GroupRows`. */
export type GroupRows = typeof GroupRows.Type
/** `GroupRows` as it is encoded. */
export declare namespace GroupRows {
  export type Encoded = string
}
