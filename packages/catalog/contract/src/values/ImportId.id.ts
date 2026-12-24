/**
 * An import's id. Branded, so no other id can stand in for it, and checked, so a malformed one is refused as a 400
 * naming it, before any lookup.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { Uuid } from "./Uuid.value.ts"

/**
 * An import's id: the id its upload was given
 *
 * **Details**
 *
 * An import: the id its upload was given, kept once the upload has finished.
 *
 * @see {@link ImportId.Encoded} for the import id supplied as a string
 * @category models
 */
export const ImportId = Uuid.pipe(
  S.brand("ImportId"),
  $I.annotate("ImportId", { description: "An import's id: the id its upload was given" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    is: S.is(schema)
  }))
)
export type ImportId = typeof ImportId.Type
export declare namespace ImportId {
  /**
   * The import ID encoded as UUID text.
   *
   * @see {@link ImportId} for the schema that checks the import id supplied as a string
   * @category models
   */
  export type Encoded = string
}
