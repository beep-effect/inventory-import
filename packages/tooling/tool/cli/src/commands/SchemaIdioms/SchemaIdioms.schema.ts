/**
 * Schemas for the generated `effect/Schema` index: one entry per value export
 * of the installed `effect/Schema`, the named getters and transformations of
 * `effect/SchemaGetter` and `effect/SchemaTransformation`, and the Markdown
 * slices rendered from them.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as SemVer from "effect/SemVer"
import * as Tuple from "effect/Tuple"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/SchemaIdioms/SchemaIdioms.schema")

/** The encoded types used to organize the index. */
export const SchemaWireType = LiteralKit(["string", "number", "bigint", "date", "other"]).pipe(
  $I.annoteSchema("SchemaWireType", {
    description:
      "Encoded (wire) type a shipped schema reads: a string, number, bigint or Date, or any other encoded shape."
  })
)

/**
 * @category models
 */
export type SchemaWireType = typeof SchemaWireType.Type

/** `SchemaWireType` as it is written. */
export declare namespace SchemaWireType {
  export type Encoded = "string" | "number" | "bigint" | "date" | "other"
}

/** An export with a resolved decoded and encoded type. */
export class SchemaIndexCodec extends S.Opaque<SchemaIndexCodec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("codec").pipe(S.annotateKey({ description: "The kind this value represents" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    decoded: S.String.pipe(S.annotateKey({ description: "The decoded type as printed by TypeScript" })),
    encoded: S.String.pipe(S.annotateKey({ description: "The encoded type as printed by TypeScript" })),
    summary: S.Option(S.String).pipe(
      S.annotateKey({ description: "The first prose sentence in the declaration documentation, when present" })
    ),
    category: S.Option(S.String).pipe(S.annotateKey({ description: "The documentation category, when present" }))
  }).pipe(
    $I.annoteSchema("SchemaIndexCodec", {
      description:
        "A shipped schema value: its decoded and encoded type text, the first sentence of its JSDoc and its @category."
    })
  )
) {}

/** `SchemaIndexCodec` as it is written. */
export declare namespace SchemaIndexCodec {
  export interface Encoded {
    readonly kind: "codec"
    readonly name: string
    readonly decoded: string
    readonly encoded: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

/** An export that builds a check for a resolved input type. */
export class SchemaIndexCheck extends S.Opaque<SchemaIndexCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("check").pipe(S.annotateKey({ description: "The kind this value represents" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    input: S.String.pipe(S.annotateKey({ description: "The type this check accepts" })),
    summary: S.Option(S.String).pipe(
      S.annotateKey({ description: "The first prose sentence in the declaration documentation, when present" })
    ),
    category: S.Option(S.String).pipe(S.annotateKey({ description: "The documentation category, when present" }))
  }).pipe(
    $I.annoteSchema("SchemaIndexCheck", {
      description:
        "A shipped check constructor: the input type its check accepts, the first sentence of its JSDoc and its @category."
    })
  )
) {}

/** `SchemaIndexCheck` as it is written. */
export declare namespace SchemaIndexCheck {
  export interface Encoded {
    readonly kind: "check"
    readonly name: string
    readonly input: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

/** An export without a resolved codec or check type. */
export class SchemaIndexCombinator extends S.Opaque<SchemaIndexCombinator, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("combinator").pipe(S.annotateKey({ description: "The kind this value represents" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    summary: S.Option(S.String).pipe(
      S.annotateKey({ description: "The first prose sentence in the declaration documentation, when present" })
    ),
    category: S.Option(S.String).pipe(S.annotateKey({ description: "The documentation category, when present" }))
  }).pipe(
    $I.annoteSchema("SchemaIndexCombinator", {
      description:
        "A shipped constructor or combinator whose result depends on the schema it is given, so the type checker cannot resolve one decoded type for it."
    })
  )
) {}

/** `SchemaIndexCombinator` as it is written. */
export declare namespace SchemaIndexCombinator {
  export interface Encoded {
    readonly kind: "combinator"
    readonly name: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

const SchemaIndexEntryKind = LiteralKit(["codec", "check", "combinator"])

/** A value exported by Effect Schema. */
export const SchemaIndexEntry = SchemaIndexEntryKind.mapMembers(() =>
  Tuple.make(
    SchemaIndexCodec.annotateKey({ description: "A codec export" }),
    SchemaIndexCheck.annotateKey({ description: "A check export" }),
    SchemaIndexCombinator.annotateKey({ description: "A combinator export" })
  )
).pipe(
  S.toTaggedUnion("kind"),
  $I.annoteSchema("SchemaIndexEntry", {
    description: "One value export of the installed effect/Schema: a codec, a check or a combinator."
  })
)

/**
 * @category models
 */
export type SchemaIndexEntry = typeof SchemaIndexEntry.Type

/** `SchemaIndexEntry` as it is written. */
export declare namespace SchemaIndexEntry {
  export type Encoded = SchemaIndexCodec.Encoded | SchemaIndexCheck.Encoded | SchemaIndexCombinator.Encoded
}

/** The modules whose helpers the index lists. */
export const SchemaGetterModule = LiteralKit(["SchemaGetter", "SchemaTransformation"]).pipe(
  $I.annoteSchema("SchemaGetterModule", {
    description: "Effect module a named getter or transformation is exported from."
  })
)

/**
 * @category models
 */
export type SchemaGetterModule = typeof SchemaGetterModule.Type

/** `SchemaGetterModule` as it is written. */
export declare namespace SchemaGetterModule {
  export type Encoded = "SchemaGetter" | "SchemaTransformation"
}

/** A named getter or transformation. */
export class SchemaGetterEntry extends S.Opaque<SchemaGetterEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    module: SchemaGetterModule.pipe(S.annotateKey({ description: "The Effect module that exports this value" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    summary: S.Option(S.String).pipe(
      S.annotateKey({ description: "The first prose sentence in the declaration documentation, when present" })
    ),
    category: S.Option(S.String).pipe(S.annotateKey({ description: "The documentation category, when present" }))
  }).pipe(
    $I.annoteSchema("SchemaGetterEntry", {
      description:
        "A named value export of effect/SchemaGetter or effect/SchemaTransformation with the first sentence of its JSDoc."
    })
  )
) {}

/** `SchemaGetterEntry` as it is written. */
export declare namespace SchemaGetterEntry {
  export interface Encoded {
    readonly module: SchemaGetterModule.Encoded
    readonly name: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

/** The generated inventory of installed Effect schemas and helpers. */
export class SchemaIndex extends S.Opaque<SchemaIndex, { readonly brand: unique symbol }>()(
  S.Struct({
    effectVersion: S.SemVer.pipe(S.annotateKey({ description: "The installed Effect version" })),
    entries: S.Array(SchemaIndexEntry.pipe(S.annotateKey({ description: "One exported schema value" }))).pipe(
      S.annotateKey({ description: "The exports listed in the index" })
    ),
    getters: S.Array(
      SchemaGetterEntry.pipe(S.annotateKey({ description: "One exported getter or transformation" }))
    ).pipe(S.annotateKey({ description: "The exports of the getter and transformation modules" }))
  }).pipe(
    $I.annoteSchema("SchemaIndex", {
      description:
        "Everything the installed effect/Schema, effect/SchemaGetter and effect/SchemaTransformation ship as values, sorted by name, with the effect version they came from."
    })
  )
) {}

/** `SchemaIndex` as it is written. */
export declare namespace SchemaIndex {
  export interface Encoded {
    readonly effectVersion: SemVer.SemVer
    readonly entries: ReadonlyArray<SchemaIndexEntry.Encoded>
    readonly getters: ReadonlyArray<SchemaGetterEntry.Encoded>
  }
}

/** The names of the generated index slices. */
export const SchemaIndexSlice = LiteralKit([
  "wire-string",
  "wire-number",
  "wire-bigint",
  "wire-date",
  "wire-other",
  "checks-collections",
  "takes-a-schema",
  "getters"
]).pipe(
  $I.annoteSchema("SchemaIndexSlice", {
    description:
      "One generated Markdown slice of the effect/Schema index, named after the wire type or role its entries share."
  })
)

/**
 * @category models
 */
export type SchemaIndexSlice = typeof SchemaIndexSlice.Type

/** `SchemaIndexSlice` as it is written. */
export declare namespace SchemaIndexSlice {
  export type Encoded =
    | "wire-string"
    | "wire-number"
    | "wire-bigint"
    | "wire-date"
    | "wire-other"
    | "checks-collections"
    | "takes-a-schema"
    | "getters"
}

/** The topics accepted by the lookup command. */
export const SchemaIdiomsLookupTopic = LiteralKit([
  "string",
  "number",
  "bigint",
  "date",
  "other",
  "collections",
  "constructors",
  "getters"
]).pipe(
  $I.annoteSchema("SchemaIdiomsLookupTopic", {
    description:
      "Argument of `beep schema-idioms lookup`: a wire type, or the collections, constructors or getters slice."
  })
)

/**
 * @category models
 */
export type SchemaIdiomsLookupTopic = typeof SchemaIdiomsLookupTopic.Type

/** `SchemaIdiomsLookupTopic` as it is written. */
export declare namespace SchemaIdiomsLookupTopic {
  export type Encoded = "string" | "number" | "bigint" | "date" | "other" | "collections" | "constructors" | "getters"
}

/** A generated Markdown file. */
export class SchemaIndexFile extends S.Opaque<SchemaIndexFile, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file path or name" })),
    entries: S.Natural.pipe(S.annotateKey({ description: "The number of rendered entries" })),
    content: S.String.pipe(S.annotateKey({ description: "The content of the file" }))
  }).pipe(
    $I.annoteSchema("SchemaIndexFile", {
      description:
        "One generated file of the schema index directory: its name, how many index lines it holds and its full text."
    })
  )
) {}

/** `SchemaIndexFile` as it is written. */
export declare namespace SchemaIndexFile {
  export interface Encoded {
    readonly file: string
    readonly entries: number
    readonly content: string
  }
}

/** The differences the index command can repair. */
export const SchemaIndexDriftChange = LiteralKit(["missing", "changed", "extra"]).pipe(
  $I.annoteSchema("SchemaIndexDriftChange", {
    description:
      "How a committed schema index file differs from the generated one: missing, changed, or extra (committed but no longer generated)."
  })
)

/**
 * @category models
 */
export type SchemaIndexDriftChange = typeof SchemaIndexDriftChange.Type

/** `SchemaIndexDriftChange` as it is written. */
export declare namespace SchemaIndexDriftChange {
  export type Encoded = "missing" | "changed" | "extra"
}

/** One difference between a committed file and the generated index. */
export class SchemaIndexDrift extends S.Opaque<SchemaIndexDrift, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file path or name" })),
    change: SchemaIndexDriftChange.pipe(
      S.annotateKey({ description: "How the file differs from the generated version" })
    )
  }).pipe(
    $I.annoteSchema("SchemaIndexDrift", {
      description:
        "One difference between the committed schema index directory and what the installed effect generates."
    })
  )
) {}

/** `SchemaIndexDrift` as it is written. */
export declare namespace SchemaIndexDrift {
  export interface Encoded {
    readonly file: string
    readonly change: SchemaIndexDriftChange.Encoded
  }
}
