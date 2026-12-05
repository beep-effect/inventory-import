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

/** One import's waiting rows as this browser keeps them: null where there is no entry. */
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
/** The decoded value of `StoredWaiting`. */
export type StoredWaiting = typeof StoredWaiting.Type
export declare namespace StoredWaiting {
  export type Encoded = WaitingEntry.Encoded | null
}
