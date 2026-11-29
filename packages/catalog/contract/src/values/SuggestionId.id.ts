/**
 * A stored suggestion's id. Branded, so no other id can stand in for it, and checked, so a malformed one is refused
 * as a 400 naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Uuid } from "./Uuid.value.ts"

/** One stored suggestion. */
export const SuggestionId = Uuid.pipe(
  S.brand("SuggestionId"),
  S.annotate({ identifier: "SuggestionId", description: "A stored suggestion's id" })
)
/** The decoded value of `SuggestionId`. */
export type SuggestionId = typeof SuggestionId.Type
