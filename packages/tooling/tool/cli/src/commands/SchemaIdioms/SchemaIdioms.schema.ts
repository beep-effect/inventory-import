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

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * Encoded (wire) type a shipped schema reads: a string, number, bigint or Date, or any other encoded shape.
 *
 * **Details**
 *
 * The encoded types used to organize the index.
 *
 * @see {@link SchemaWireType.Encoded} for the input alternatives including `"string"` and `"number"`
 * @category models
 */
// literal-case: typed on the command line through SchemaIdiomsLookupTopic (`beep schema-idioms lookup <topic>`)
export const SchemaWireType = LiteralKit(["string", "number", "bigint", "date", "other"]).pipe(
  $I.annotate("SchemaWireType", {
    description:
      "Encoded (wire) type a shipped schema reads: a string, number, bigint or Date, or any other encoded shape."
  })
)

export type SchemaWireType = typeof SchemaWireType.Type

export declare namespace SchemaWireType {
  /**
   * `SchemaWireType` encodes as `"string"`, `"number"`, `"bigint"`, `"date"`, or `"other"`.
   *
   * @see {@link SchemaWireType} for the schema that distinguishes the cases including `"string"` and `"number"`
   * @category models
   */
  export type Encoded = "string" | "number" | "bigint" | "date" | "other"
}

/** The first sentence of an export's documentation and its `@category`, each when present. */
const documentedFields = {
  summary: S.Option(S.String).pipe(
    S.annotateKey({ description: "The first prose sentence in the declaration documentation, when present" })
  ),
  category: S.Option(S.String).pipe(S.annotateKey({ description: "The documentation category, when present" }))
}

/**
 * A shipped schema value: its decoded and encoded type text, the first sentence of its JSDoc and its `@category`.
 *
 * **Details**
 *
 * The `decoded` and `encoded` types are text as TypeScript prints them, and `kind` is always `"Codec"`.
 *
 * @see {@link SchemaIndexCodec.Encoded} for fields such as `kind` and `name`
 * @category models
 */
export class SchemaIndexCodec extends S.Opaque<SchemaIndexCodec, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Codec").pipe(S.annotateKey({ description: "The kind this value represents" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    decoded: S.String.pipe(S.annotateKey({ description: "The decoded type as printed by TypeScript" })),
    encoded: S.String.pipe(S.annotateKey({ description: "The encoded type as printed by TypeScript" })),
    ...documentedFields
  }).pipe(
    $I.annotate("SchemaIndexCodec", {
      description:
        "A shipped schema value: its decoded and encoded type text, the first sentence of its JSDoc and its `@category`."
    })
  )
) {}

export declare namespace SchemaIndexCodec {
  /**
   * `SchemaIndexCodec` as it is written.
   *
   * @see {@link SchemaIndexCodec} for the schema that checks fields such as `kind` and `name`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Codec"
    readonly name: string
    readonly decoded: string
    readonly encoded: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

/**
 * A shipped check constructor: the input type its check accepts, the first sentence of its JSDoc and its `@category`.
 *
 * **Details**
 *
 * `kind` is always `"Check"`, which sets a check apart in a `SchemaIndexEntry`.
 *
 * @see {@link SchemaIndexCheck.Encoded} for fields such as `kind` and `name`
 * @see {@link SchemaIndexEntry} for the index entries that include this Check case
 * @category models
 */
export class SchemaIndexCheck extends S.Opaque<SchemaIndexCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Check").pipe(S.annotateKey({ description: "The kind this value represents" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    input: S.String.pipe(S.annotateKey({ description: "The type this check accepts" })),
    ...documentedFields
  }).pipe(
    $I.annotate("SchemaIndexCheck", {
      description:
        "A shipped check constructor: the input type its check accepts, the first sentence of its JSDoc and its `@category`."
    })
  )
) {}

export declare namespace SchemaIndexCheck {
  /**
   * `SchemaIndexCheck` as it is written.
   *
   * @see {@link SchemaIndexCheck} for the schema that checks fields such as `kind` and `name`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Check"
    readonly name: string
    readonly input: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

/**
 * A shipped constructor or combinator whose result depends on the schema it is given, so the type checker cannot resolve one decoded type for it.
 *
 * **Details**
 *
 * An export without a resolved codec or check type.
 *
 * @see {@link SchemaIndexCombinator.Encoded} for fields such as `kind` and `name`
 * @category models
 */
export class SchemaIndexCombinator extends S.Opaque<SchemaIndexCombinator, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Combinator").pipe(S.annotateKey({ description: "The kind this value represents" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    ...documentedFields
  }).pipe(
    $I.annotate("SchemaIndexCombinator", {
      description:
        "A shipped constructor or combinator whose result depends on the schema it is given, so the type checker cannot resolve one decoded type for it."
    })
  )
) {}

export declare namespace SchemaIndexCombinator {
  /**
   * `SchemaIndexCombinator` as it is written.
   *
   * @see {@link SchemaIndexCombinator} for the schema that checks fields such as `kind` and `name`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Combinator"
    readonly name: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

const SchemaIndexEntryKind = LiteralKit(["Codec", "Check", "Combinator"])

/**
 * One value export of the installed effect/Schema: a codec, a check or a combinator.
 *
 * **Details**
 *
 * The union is tagged by `kind`, and `kindRank` orders codecs before checks before combinators.
 *
 * @see {@link SchemaIndexEntry.Encoded} for the input alternatives including `SchemaIndexCodec.Encoded` and `SchemaIndexCheck.Encoded`
 * @category models
 */
export const SchemaIndexEntry = SchemaIndexEntryKind.mapMembers(() =>
  Tuple.make(
    SchemaIndexCodec.annotateKey({ description: "A codec export" }),
    SchemaIndexCheck.annotateKey({ description: "A check export" }),
    SchemaIndexCombinator.annotateKey({ description: "A combinator export" })
  )
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("SchemaIndexEntry", {
    description: "One value export of the installed effect/Schema: a codec, a check or a combinator."
  }),
  withStatics((schema) => ({
    kindRank: schema.match({
      Codec: () => 0,
      Check: () => 1,
      Combinator: () => 2
    })
  }))
)

export type SchemaIndexEntry = typeof SchemaIndexEntry.Type

export declare namespace SchemaIndexEntry {
  /**
   * `SchemaIndexEntry` as it is written.
   *
   * @see {@link SchemaIndexEntry} for the schema that distinguishes the cases including `SchemaIndexCodec.Encoded` and `SchemaIndexCheck.Encoded`
   * @category models
   */
  export type Encoded = SchemaIndexCodec.Encoded | SchemaIndexCheck.Encoded | SchemaIndexCombinator.Encoded
}

/**
 * Effect module a named getter or transformation is exported from.
 *
 * **Details**
 *
 * The modules whose helpers the index lists.
 *
 * @see {@link SchemaGetterModule.Encoded} for the input alternatives `"SchemaGetter"` and `"SchemaTransformation"`
 * @category models
 */
export const SchemaGetterModule = LiteralKit(["SchemaGetter", "SchemaTransformation"]).pipe(
  $I.annotate("SchemaGetterModule", {
    description: "Effect module a named getter or transformation is exported from."
  })
)

export type SchemaGetterModule = typeof SchemaGetterModule.Type

export declare namespace SchemaGetterModule {
  /**
   * `SchemaGetterModule` as it is written.
   *
   * @see {@link SchemaGetterModule} for the schema that distinguishes the cases `"SchemaGetter"` and `"SchemaTransformation"`
   * @category models
   */
  export type Encoded = "SchemaGetter" | "SchemaTransformation"
}

/**
 * A named value export of effect/SchemaGetter or effect/SchemaTransformation with the first sentence of its JSDoc.
 *
 * **Details**
 *
 * `module` says which of the two modules exports the value.
 *
 * @see {@link SchemaGetterEntry.Encoded} for fields such as `module` and `name`
 * @category models
 */
export class SchemaGetterEntry extends S.Opaque<SchemaGetterEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    module: SchemaGetterModule.pipe(S.annotateKey({ description: "The Effect module that exports this value" })),
    name: S.String.pipe(S.annotateKey({ description: "The exported schema or helper name" })),
    ...documentedFields
  }).pipe(
    $I.annotate("SchemaGetterEntry", {
      description:
        "A named value export of effect/SchemaGetter or effect/SchemaTransformation with the first sentence of its JSDoc."
    })
  )
) {}

export declare namespace SchemaGetterEntry {
  /**
   * `SchemaGetterEntry` as it is written.
   *
   * @see {@link SchemaGetterEntry} for the schema that checks fields such as `module` and `name`
   * @category models
   */
  export interface Encoded {
    readonly module: SchemaGetterModule.Encoded
    readonly name: string
    readonly summary: O.Option<string>
    readonly category: O.Option<string>
  }
}

/**
 * Everything the installed effect/Schema, effect/SchemaGetter and effect/SchemaTransformation ship as values, sorted by name, with the effect version they came from.
 *
 * **Details**
 *
 * The generated inventory of installed Effect schemas and helpers.
 *
 * @see {@link SchemaIndex.Encoded} for fields such as `effectVersion` and `entries`
 * @category models
 */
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
    $I.annotate("SchemaIndex", {
      description:
        "Everything the installed effect/Schema, effect/SchemaGetter and effect/SchemaTransformation ship as values, sorted by name, with the effect version they came from."
    })
  )
) {}

export declare namespace SchemaIndex {
  /**
   * `SchemaIndex` as it is written.
   *
   * @see {@link SchemaIndex} for the schema that checks fields such as `effectVersion` and `entries`
   * @category models
   */
  export interface Encoded {
    readonly effectVersion: SemVer.SemVer
    readonly entries: ReadonlyArray<SchemaIndexEntry.Encoded>
    readonly getters: ReadonlyArray<SchemaGetterEntry.Encoded>
  }
}

/**
 * One generated Markdown slice of the effect/Schema index, named after the wire type or role its entries share.
 *
 * **Details**
 *
 * The names of the generated index slices.
 *
 * @see {@link SchemaIndexSlice.Encoded} for the input alternatives including `"wire-string"` and `"wire-number"`
 * @category models
 */
// literal-case: the names of the generated slice files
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
  $I.annotate("SchemaIndexSlice", {
    description:
      "One generated Markdown slice of the effect/Schema index, named after the wire type or role its entries share."
  })
)

export type SchemaIndexSlice = typeof SchemaIndexSlice.Type

export declare namespace SchemaIndexSlice {
  /**
   * The encoded form accepted by the `SchemaIndexSlice` schema.
   *
   * @see {@link SchemaIndexSlice} for the schema that distinguishes the cases including `"wire-string"` and `"wire-number"`
   * @category models
   */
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

/**
 * Argument of `beep schema-idioms lookup`: a wire type, or the collections, constructors or getters slice.
 *
 * **Details**
 *
 * The topics accepted by the lookup command.
 *
 * @see {@link SchemaIdiomsLookupTopic.Encoded} for the input alternatives including `"string"` and `"number"`
 * @see {@link SchemaWireType} for the available wire types
 * @category models
 */
// literal-case: typed on the command line (`beep schema-idioms lookup <topic>`)
export const SchemaIdiomsLookupTopic = LiteralKit([
  ...SchemaWireType.literals,
  "collections",
  "constructors",
  "getters"
]).pipe(
  $I.annotate("SchemaIdiomsLookupTopic", {
    description:
      "Argument of `beep schema-idioms lookup`: a wire type, or the collections, constructors or getters slice."
  })
)

export type SchemaIdiomsLookupTopic = typeof SchemaIdiomsLookupTopic.Type

export declare namespace SchemaIdiomsLookupTopic {
  /**
   * The encoded form accepted by the `SchemaIdiomsLookupTopic` schema.
   *
   * @see {@link SchemaIdiomsLookupTopic} for the schema that distinguishes the cases including `"string"` and `"number"`
   * @category models
   */
  export type Encoded = "string" | "number" | "bigint" | "date" | "other" | "collections" | "constructors" | "getters"
}
