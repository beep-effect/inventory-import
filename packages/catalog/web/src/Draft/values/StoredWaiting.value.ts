/**
 * One import's waiting rows as this browser keeps them under their key: the stored form of the draft's `Waiting`, or
 * none.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { WaitingEntry } from "./WaitingEntry.value.ts"

/**
 * One import's waiting rows as this browser keeps them; none is no entry
 *
 * **Details**
 *
 * One import's waiting rows as this browser keeps them: null where there is no entry.
 *
 * @see {@link StoredWaiting.Encoded} for the input alternatives `WaitingEntry.Encoded` and `null`
 * @category models
 */
export const StoredWaiting = WaitingEntry.pipe(
  S.OptionFromNullOr,
  $I.annotate("StoredWaiting", {
    description: "One import's waiting rows as this browser keeps them; none is no entry"
  }),
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(
      withStatics((wire) => ({ decodeUnknownOption: S.decodeUnknownOption(wire), encodeOption: S.encodeOption(wire) }))
    )
  }))
)
export type StoredWaiting = typeof StoredWaiting.Type
export declare namespace StoredWaiting {
  /**
   * The encoded form accepted by the `StoredWaiting` schema.
   *
   * @see {@link StoredWaiting} for the schema that distinguishes the cases `WaitingEntry.Encoded` and `null`
   * @category models
   */
  export type Encoded = WaitingEntry.Encoded | null
}
