/**
 * One confirm of an import, as a take-back names it. Branded, so no other id can stand in for it, and checked, so a
 * malformed one is refused as a 400 naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { Uuid } from "./Uuid.value.ts"

/**
 * One confirm of an import: what a take-back names
 *
 * **Details**
 *
 * Stored as `batchId`.
 *
 * @see {@link ConfirmId.Encoded} for the confirm id supplied as a string
 * @category models
 */
export const ConfirmId = Uuid.pipe(
  S.brand("ConfirmId"),
  $I.annotate("ConfirmId", { description: "One confirm of an import: what a take-back names" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    is: S.is(schema)
  }))
)
export type ConfirmId = typeof ConfirmId.Type
export declare namespace ConfirmId {
  /**
   * The confirm ID encoded as UUID text.
   *
   * @see {@link ConfirmId} for the schema that checks the confirm id supplied as a string
   * @category models
   */
  export type Encoded = string
}
