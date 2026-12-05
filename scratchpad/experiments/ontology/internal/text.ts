/**
 * The JSON text view the ontology experiment writes literals and keys through. Every JSON text the module reads or
 * writes goes through this one schema, never `JSON.parse` or `JSON.stringify`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./identity.ts"

/**
 * A JSON-encoded string decoded to an unknown value.
 *
 * @category schemas
 */
export const JsonText = S.fromJsonString(S.Unknown).pipe(
  $I.annotate("JsonText", { description: "A JSON-encoded string decoded to an unknown value." })
)

/**
 * The value a `JsonText` decodes to.
 *
 * @category models
 */
export type JsonText = typeof JsonText.Type

export declare namespace JsonText {
  /**
   * The encoded JSON string type accepted by `JsonText`.
   *
   * @category models
   */
  export type Encoded = string
}
