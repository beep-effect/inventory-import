/**
 * The JSON text view the ontology experiment writes literals and keys through. Every JSON text the module reads or
 * writes goes through this one schema, never `JSON.parse` or `JSON.stringify`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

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

/**
 * A name as a data catalog takes it: in lowercase, with each character other than a letter, a digit or `_` written
 * as `_`. AWS's S3 Tables namespaces, Cloudflare's R2 Data Catalog namespaces and Unity Catalog's schemas all take
 * names this way.
 *
 * @category schemas
 */
export const CatalogName = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toLowerCase(), encode: SchemaGetter.passthrough() }),
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform(Str.replaceAll(/[^a-z0-9_]/g, "_")),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("CatalogName", {
    description: "A name as a data catalog takes it: lowercase letters, digits and underscores."
  })
)

/**
 * The name a `CatalogName` decodes to.
 *
 * @category models
 */
export type CatalogName = typeof CatalogName.Type

export declare namespace CatalogName {
  /**
   * The name as given, before the catalog's rule is applied.
   *
   * @category models
   */
  export type Encoded = string
}
