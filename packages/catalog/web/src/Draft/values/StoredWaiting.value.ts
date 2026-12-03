/**
 * One import's waiting rows as this browser keeps them under their key: the stored form of the draft's `Waiting`, or
 * none.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { WaitingEntry } from "./WaitingEntry.value.ts"

/** One import's waiting rows as this browser keeps them: null where there is no entry. */
export const StoredWaiting = WaitingEntry.pipe(S.OptionFromNullOr).annotate({
  description: "One import's waiting rows as this browser keeps them; none is no entry"
})
/** The decoded value of `StoredWaiting`. */
export type StoredWaiting = typeof StoredWaiting.Type
export declare namespace StoredWaiting {
  export type Encoded = WaitingEntry.Encoded | null
}
