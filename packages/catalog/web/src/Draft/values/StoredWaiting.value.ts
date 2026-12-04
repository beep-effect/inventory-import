/**
 * One import's waiting rows as this browser keeps them under their key: the stored form of the draft's `Waiting`, or
 * none.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { WaitingEntry } from "./WaitingEntry.value.ts"

/**
 * One import's waiting rows as this browser keeps them; none is no entry
 *
 * **Details**
 *
 * One import's waiting rows as this browser keeps them: null where there is no entry.
 *
 * @category models
 */
export const StoredWaiting = WaitingEntry.pipe(
  S.OptionFromNullOr,
  $I.annotate("StoredWaiting", {
    description: "One import's waiting rows as this browser keeps them; none is no entry"
  })
)
/** The decoded value of `StoredWaiting`. */
export type StoredWaiting = typeof StoredWaiting.Type
export declare namespace StoredWaiting {
  export type Encoded = WaitingEntry.Encoded | null
}
