/** Schemas for name tells and the scan that reports them. @packageDocumentation */
import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as S from "effect/Schema"
import { SchemaWireType } from "./SchemaIdioms.schema.ts"

const $I = $RepoCliId.create("commands/SchemaIdioms/SchemaIdiomHints.schema")

/** The richer values a name can suggest. */
export const SchemaIdiomKind = LiteralKit([
  "instant",
  "duration",
  "byte-size",
  "url",
  "network-address",
  "port",
  "version"
]).pipe(
  $I.annoteSchema("SchemaIdiomKind", {
    description:
      "Kind of richer value a schema field's name reads as: an instant, a duration, a byte size, a URL, a network address, a port or a version."
  })
)

/**
 * @category models
 */
export type SchemaIdiomKind = typeof SchemaIdiomKind.Type

/** An Effect schema that decodes to a primitive. */
export class SchemaPrimitiveHead extends S.Opaque<SchemaPrimitiveHead, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    decodes: SchemaWireType.pipe(S.annotateKey({ description: "The decoded primitive type" })),
    wire: SchemaWireType.pipe(S.annotateKey({ description: "The type read on the wire" }))
  }).pipe(
    $I.annoteSchema("SchemaPrimitiveHead", {
      description:
        "A shipped effect/Schema value that decodes to a primitive string, number or Date, with the wire type it reads."
    })
  )
) {}

/** A field-name pattern and the Effect schemas to suggest for it. */
export class SchemaIdiomTell extends S.Opaque<SchemaIdiomTell, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: SchemaIdiomKind.pipe(S.annotateKey({ description: "The kind this value represents" })),
    readsAs: S.String.pipe(S.annotateKey({ description: "The human description of the richer value" })),
    namePattern: S.RegExp.pipe(S.annotateKey({ description: "The pattern matched against the field name" })),
    decodes: S.NonEmptyArray(SchemaWireType.pipe(S.annotateKey({ description: "One matching primitive type" }))).pipe(
      S.annotateKey({ description: "The primitive decoded types this row matches" })
    ),
    shipped: S.NonEmptyArray(S.String.pipe(S.annotateKey({ description: "One suggested Effect schema export" }))).pipe(
      S.annotateKey({ description: "The Effect schema exports to suggest" })
    )
  }).pipe(
    $I.annoteSchema("SchemaIdiomTell", {
      description:
        "One row of the name-tell table: the field-name pattern, the primitive decoded types it fires over, and the effect/Schema exports to suggest."
    })
  )
) {}

/** One advisory about a schema field. */
export class SchemaIdiomHint extends S.Opaque<SchemaIdiomHint, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The one-based line of the field" })
    ),
    field: S.String.pipe(S.annotateKey({ description: "The field name" })),
    schemaIdentifier: S.Option(S.String).pipe(
      S.annotateKey({ description: "The local constant the field uses, when named" })
    ),
    kind: SchemaIdiomKind.pipe(S.annotateKey({ description: "The kind this value represents" })),
    readsAs: S.String.pipe(S.annotateKey({ description: "The human description of the richer value" })),
    wire: SchemaWireType.pipe(S.annotateKey({ description: "The type read on the wire" })),
    shipped: S.NonEmptyArray(S.String.pipe(S.annotateKey({ description: "One suggested Effect schema export" }))).pipe(
      S.annotateKey({ description: "The Effect schema exports to suggest" })
    )
  }).pipe(
    $I.annoteSchema("SchemaIdiomHint", {
      description:
        "Advisory hint: a schema field on a 1-based line whose name reads as a richer value while its schema (followed through one same-file identifier when named) decodes to a primitive read from the given wire type."
    })
  )
) {}

/** The source and optional written fragments to scan. */
export class SchemaIdiomHintInput extends S.Opaque<SchemaIdiomHintInput, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file path or name" })),
    text: S.String.pipe(S.annotateKey({ description: "The full source text" })),
    written: S.String.pipe(
      S.annotateKey({ description: "One fragment of just-written source" }),
      S.NonEmptyArray,
      S.Option,
      S.annotateKey({ description: "The fragments just written, when the scan is limited to an edit" })
    )
  }).pipe(
    $I.annoteSchema("SchemaIdiomHintInput", {
      description:
        "A TypeScript file's path and full text, and optionally the fragments just written into it. With fragments, a field is hinted only when it lies wholly inside a fragment that occurs exactly once in the text; without them the whole file is hinted."
    })
  )
) {}
