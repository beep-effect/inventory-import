/**
 * A stored suggestion's id. Branded, so no other id can stand in for it, and checked, so a malformed one is refused
 * as a 400 naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { Uuid } from "./Uuid.value.ts"

/**
 * A stored suggestion's id
 *
 * **Details**
 *
 * A branded {@link Uuid}. `decodeEffect` decodes a value into this id and fails when it is not a valid `Uuid`.
 *
 * @see {@link SuggestionId.Encoded} for the suggestion id supplied as a string
 * @category models
 */
export const SuggestionId = Uuid.pipe(
  S.brand("SuggestionId"),
  $I.annotate("SuggestionId", { description: "A stored suggestion's id" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type SuggestionId = typeof SuggestionId.Type
export declare namespace SuggestionId {
  /**
   * The suggestion ID encoded as UUID text.
   *
   * @see {@link SuggestionId} for the schema that checks the suggestion id supplied as a string
   * @category models
   */
  export type Encoded = string
}
