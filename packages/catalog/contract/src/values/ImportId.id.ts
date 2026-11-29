/**
 * An import's id. Branded, so no other id can stand in for it, and checked, so a malformed one is refused as a 400
 * naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Uuid } from "./Uuid.value.ts"

/** An import: the id its upload was given, kept once the upload has finished. */
export const ImportId = Uuid.pipe(
  S.brand("ImportId"),
  S.annotate({ identifier: "ImportId", description: "An import's id: the id its upload was given" })
)
/** The decoded value of `ImportId`. */
export type ImportId = typeof ImportId.Type
