/** Schemas for name tells and the scan that reports them. @packageDocumentation */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { SchemaWireType } from "./SchemaIdioms.schema.ts"

/**
 * A TypeScript source file the schema idiom hint reads
 *
 * **Details**
 *
 * A path the hint reads: a TypeScript source file (`.ts`, `.tsx`, `.mts` or `.cts`), and not a declaration,
 * generated or test file. Repository-relative or absolute.
 *
 * **Example** (A TypeScript source file the schema idiom hint reads)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { HintablePath } from "./SchemaIdiomHints.schema.ts"
 *
 * S.is(HintablePath)("src/A.schema.ts") // => true
 * S.is(HintablePath)("test/A.test.ts") // => false
 * ```
 *
 * @see {@link HintablePath.Encoded} for the hintable path supplied as a string
 * @category models
 */
export const HintablePath = S.String.check(
  S.isPattern(/\.(?:ts|tsx|mts|cts)$/, { expected: "a TypeScript source file" }),
  S.makeFilter(
    (file: string) =>
      !/(?:^|\/)(?:test|tests|__tests__|_generated)\/|\.(?:test|spec)\.[cm]?tsx?$|\.gen\.[cm]?tsx?$|\.d\.[cm]?ts$/.test(
        file
      ),
    { expected: "no declaration, generated or test file" }
  )
).pipe(
  $I.annotate("HintablePath", { description: "A TypeScript source file the schema idiom hint reads" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type HintablePath = typeof HintablePath.Type

export declare namespace HintablePath {
  /**
   * The encoded value of `HintablePath`, written out.
   *
   * @see {@link HintablePath} for the schema that checks the hintable path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Kind of richer value a schema field's name reads as: a calendar day, an instant, a duration, a byte size, a URL, a network address, a port or a version.
 *
 * **Details**
 *
 * `schemaIdiomKindKey` gives the kebab-case word each kind had in the idiom hook's state keys.
 *
 * @see {@link SchemaIdiomKind.Encoded} for the input alternatives including `"CalendarDay"` and `"Instant"`
 * @category models
 */
export const SchemaIdiomKind = LiteralKit([
  "CalendarDay",
  "Instant",
  "Duration",
  "ByteSize",
  "Url",
  "NetworkAddress",
  "Port",
  "Version"
]).pipe(
  $I.annotate("SchemaIdiomKind", {
    description:
      "Kind of richer value a schema field's name reads as: a calendar day, an instant, a duration, a byte size, a URL, a network address, a port or a version."
  }),
  withStatics((schema) => ({
    /**
     * The word a kind had in the idiom hook's state keys before the members were PascalCase, so a hint already shown in a
     * session is not shown again.
     *
     * **Example** (The key a byte size kept)
     *
     * ```ts
     * import { SchemaIdiomKind } from "./SchemaIdiomHints.schema.ts"
     *
     * SchemaIdiomKind.schemaIdiomKindKey("ByteSize")
     * // => "byte-size"
     * ```
     *
     * @category models
     */
    schemaIdiomKindKey: schema.match({
      CalendarDay: () => "calendar-day",
      Instant: () => "instant",
      Duration: () => "duration",
      ByteSize: () => "byte-size",
      Url: () => "url",
      NetworkAddress: () => "network-address",
      Port: () => "port",
      Version: () => "version"
    })
  }))
)

export type SchemaIdiomKind = typeof SchemaIdiomKind.Type

export declare namespace SchemaIdiomKind {
  /**
   * `SchemaIdiomKind` as it is written.
   *
   * @see {@link SchemaIdiomKind} for the schema that distinguishes the cases including `"CalendarDay"` and `"Instant"`
   * @category models
   */
  export type Encoded =
    | "CalendarDay"
    | "Instant"
    | "Duration"
    | "ByteSize"
    | "Url"
    | "NetworkAddress"
    | "Port"
    | "Version"
}

/**
 * A shipped effect/Schema value that decodes to a primitive string, number or Date, with the wire type it reads.
 *
 * @see {@link SchemaPrimitiveHead.Encoded} for fields such as `name` and `decodes`
 * @category models
 */
export class SchemaPrimitiveHead extends S.Opaque<SchemaPrimitiveHead, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    decodes: SchemaWireType.pipe(S.annotateKey({ description: "The decoded primitive type" })),
    wire: SchemaWireType.pipe(S.annotateKey({ description: "The type read on the wire" }))
  }).pipe(
    $I.annotate("SchemaPrimitiveHead", {
      description:
        "A shipped effect/Schema value that decodes to a primitive string, number or Date, with the wire type it reads."
    })
  )
) {}

export declare namespace SchemaPrimitiveHead {
  /**
   * `SchemaPrimitiveHead` as it is written.
   *
   * @see {@link SchemaPrimitiveHead} for the schema that checks fields such as `name` and `decodes`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly decodes: SchemaWireType.Encoded
    readonly wire: SchemaWireType.Encoded
  }
}

/** The idiom a field name reads as: its kind and the richer value it describes. */
const idiomReading = {
  kind: SchemaIdiomKind.pipe(S.annotateKey({ description: "The kind this value represents" })),
  readsAs: S.String.pipe(S.annotateKey({ description: "The human description of the richer value" }))
}

/** The Effect schema exports an idiom suggests. */
const shippedSchemas = S.NonEmptyArray(
  S.String.pipe(S.annotateKey({ description: "One suggested Effect schema export" }))
).pipe(S.annotateKey({ description: "The Effect schema exports to suggest" }))

/**
 * One row of the name-tell table: the field-name pattern, the primitive decoded types it fires over, and the effect/Schema exports to suggest.
 *
 * **Details**
 *
 * A row fires only when the field's name matches `namePattern` and its decoded type is one of `decodes`.
 *
 * @see {@link SchemaIdiomTell.Encoded} for fields such as `kind` and `readsAs`
 * @category models
 */
export class SchemaIdiomTell extends S.Opaque<SchemaIdiomTell, { readonly brand: unique symbol }>()(
  S.Struct({
    ...idiomReading,
    namePattern: S.RegExp.pipe(S.annotateKey({ description: "The pattern matched against the field name" })),
    decodes: S.NonEmptyArray(SchemaWireType.pipe(S.annotateKey({ description: "One matching primitive type" }))).pipe(
      S.annotateKey({ description: "The primitive decoded types this row matches" })
    ),
    shipped: shippedSchemas
  }).pipe(
    $I.annotate("SchemaIdiomTell", {
      description:
        "One row of the name-tell table: the field-name pattern, the primitive decoded types it fires over, and the effect/Schema exports to suggest."
    })
  )
) {}

export declare namespace SchemaIdiomTell {
  /**
   * `SchemaIdiomTell` as it is written.
   *
   * @see {@link SchemaIdiomTell} for the schema that checks fields such as `kind` and `readsAs`
   * @category models
   */
  export interface Encoded {
    readonly kind: SchemaIdiomKind.Encoded
    readonly readsAs: string
    readonly namePattern: globalThis.RegExp
    readonly decodes: readonly [SchemaWireType.Encoded, ...ReadonlyArray<SchemaWireType.Encoded>]
    readonly shipped: readonly [string, ...ReadonlyArray<string>]
  }
}

/**
 * Advisory hint: a schema field on a 1-based line whose name reads as a richer value while its schema (followed through one same-file identifier when named) decodes to a primitive read from the given wire type.
 *
 * **Details**
 *
 * `schemaIdentifier` is none when the field does not use a named local constant.
 *
 * @see {@link SchemaIdiomHint.Encoded} for fields such as `line` and `field`
 * @category models
 */
export class SchemaIdiomHint extends S.Opaque<SchemaIdiomHint, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The one-based line of the field" })
    ),
    field: S.String.pipe(S.annotateKey({ description: "The field name" })),
    schemaIdentifier: S.Option(S.String).pipe(
      S.annotateKey({ description: "The local constant the field uses, when named" })
    ),
    ...idiomReading,
    wire: SchemaWireType.pipe(S.annotateKey({ description: "The type read on the wire" })),
    shipped: shippedSchemas
  }).pipe(
    $I.annotate("SchemaIdiomHint", {
      description:
        "Advisory hint: a schema field on a 1-based line whose name reads as a richer value while its schema (followed through one same-file identifier when named) decodes to a primitive read from the given wire type."
    })
  )
) {}

export declare namespace SchemaIdiomHint {
  /**
   * `SchemaIdiomHint` as it is written.
   *
   * @see {@link SchemaIdiomHint} for the schema that checks fields such as `line` and `field`
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly field: string
    readonly schemaIdentifier: O.Option<string>
    readonly kind: SchemaIdiomKind.Encoded
    readonly readsAs: string
    readonly wire: SchemaWireType.Encoded
    readonly shipped: readonly [string, ...ReadonlyArray<string>]
  }
}

/**
 * A TypeScript file's path and full text, and optionally the fragments just written into it. With fragments, a field is hinted only when it lies wholly inside a fragment that occurs exactly once in the text; without them the whole file is hinted.
 *
 * **Details**
 *
 * The source and optional written fragments to scan.
 *
 * @see {@link SchemaIdiomHintInput.Encoded} for fields such as `file` and `text`
 * @category models
 */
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
    $I.annotate("SchemaIdiomHintInput", {
      description:
        "A TypeScript file's path and full text, and optionally the fragments just written into it. With fragments, a field is hinted only when it lies wholly inside a fragment that occurs exactly once in the text; without them the whole file is hinted."
    })
  )
) {}

export declare namespace SchemaIdiomHintInput {
  /**
   * `SchemaIdiomHintInput` as it is written.
   *
   * @see {@link SchemaIdiomHintInput} for the schema that checks fields such as `file` and `text`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly text: string
    readonly written: O.Option<readonly [string, ...ReadonlyArray<string>]>
  }
}
