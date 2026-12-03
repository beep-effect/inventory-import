/**
 * Several decisions of a row, as this browser keeps them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredDecision } from "./StoredDecision.value.ts"

/** Several decisions of a row, as this browser keeps them. */
export const StoredSeveral = StoredDecision.pipe(S.Array)
/** The decoded value of `StoredSeveral`. */
export type StoredSeveral = typeof StoredSeveral.Type
export declare namespace StoredSeveral {
  export type Encoded = ReadonlyArray<StoredDecision.Encoded>
}
