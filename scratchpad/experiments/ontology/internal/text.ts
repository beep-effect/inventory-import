/**
 * The JSON text view the ontology experiment writes literals and keys through. Every JSON text the module reads or
 * writes goes through this one schema, never `JSON.parse` or `JSON.stringify`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { OntologyDefect } from "./defect.ts"
import { $I } from "./identity.ts"

/**
 * A JSON-encoded string decoded to an unknown value.
 *
 * @see {@link JsonText.Encoded} for the json text supplied as a string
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
   * @see {@link JsonText} for the schema that checks the json text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A name as a data catalog takes it: lowercase letters, digits and underscores.
 *
 * **Details**
 *
 * Replace every character outside that set with an underscore. The same rule applies to S3 Tables
 * namespaces, R2 Data Catalog namespaces and Unity Catalog schemas.
 *
 * @see {@link CatalogName.Encoded} for the catalog name supplied as a string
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
   * @see {@link CatalogName} for how the codec lowercases a name and replaces unsupported characters with underscores
   * @category models
   */
  export type Encoded = string
}

/**
 * The namespace a data catalog keeps an ontology's tables in: its name as a `CatalogName`. Every name decodes, so a
 * failure is a defect.
 *
 * @category constructors
 */
export const namespaceOf = (name: string): Effect.Effect<CatalogName> =>
  S.decodeEffect(CatalogName)(name).pipe(
    Effect.catchTag("SchemaError", (cause) =>
      Effect.die(OntologyDefect.make({ message: `No namespace was made of ${name}.`, cause: O.some(cause) }))
    )
  )

/**
 * The key of the description a business glossary is published with, the resource's own default when left out.
 *
 * @category constructors
 */
export const glossaryDescription = () =>
  S.String.pipe(
    S.annotateKey({ description: "What the glossary covers" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  )
