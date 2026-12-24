/**
 * The name of one guard or action a transition may name. Membership in a catalogue is a save-time check, not part of
 * decoding a name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The name of a guard or an action in the catalogue
 *
 * @see {@link CatalogName.Encoded} for the catalog name supplied as a string
 * @category models
 */
export const CatalogName = S.NonEmptyString.pipe(
  S.brand("CatalogName"),
  $I.annotate("CatalogName", { description: "The name of a guard or an action in the catalogue" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type CatalogName = typeof CatalogName.Type

export declare namespace CatalogName {
  /**
   * The catalogue name as stored.
   *
   * @see {@link CatalogName} for the schema that checks the catalog name supplied as a string
   * @category models
   */
  export type Encoded = string
}
