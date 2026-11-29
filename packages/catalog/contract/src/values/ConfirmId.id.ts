/**
 * One confirm of an import, as a take-back names it. Branded, so no other id can stand in for it, and checked, so a
 * malformed one is refused as a 400 naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Uuid } from "./Uuid.value.ts"

/** One confirm of an import: what a take-back names. Stored as `batchId`. */
export const ConfirmId = Uuid.pipe(
  S.brand("ConfirmId"),
  S.annotate({ identifier: "ConfirmId", description: "One confirm of an import: what a take-back names" })
)
/** The decoded value of `ConfirmId`. */
export type ConfirmId = typeof ConfirmId.Type
