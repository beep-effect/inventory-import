/**
 * Semantic schema metadata models and Effect Schema annotation helpers for
 * public `@beep/rdf` families.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import type * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaParser from "effect/SchemaParser"

import * as Conformance from "@beep/schema/Conformance"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as SchemaUtils from "@beep/schema/SchemaUtils"
import * as Sha256 from "@beep/schema/Sha256"
import { URLStr } from "@beep/schema/URL"

import { $I } from "./internal/identity.ts"

/**
 * Closed v1 metadata kind domain for semantic-web schemas.
 *
 * **Example** (Validate kind membership)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SemanticSchemaMetadataKind } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * S.is(SemanticSchemaMetadataKind)("Identifier") // => true
 * S.is(SemanticSchemaMetadataKind)("Unknown") // => false
 * ```
 *
 * @see {@link SemanticSchemaMetadataKind.Encoded} for the input alternatives including `"Identifier"` and `"VocabularyTerm"`
 * @category models
 */
export const SemanticSchemaMetadataKind = LiteralKit([
  "Identifier",
  "VocabularyTerm",
  "OntologyConstruct",
  "RdfConstruct",
  "JsonldConstruct",
  "ProvenanceConstruct",
  "ServiceContract",
  "AdapterBoundary"
]).pipe(
  $I.annotate("SemanticSchemaMetadataKind", {
    description: "Closed v1 metadata kind domain for semantic-web schemas."
  })
)

export type SemanticSchemaMetadataKind = typeof SemanticSchemaMetadataKind.Type

export declare namespace SemanticSchemaMetadataKind {
  /**
   * Wire shape of a {@link SemanticSchemaMetadataKind}.
   *
   * @see {@link SemanticSchemaMetadataKind} for the schema that distinguishes the cases including `"Identifier"` and `"VocabularyTerm"`
   * @category models
   */
  export type Encoded =
    | "Identifier"
    | "VocabularyTerm"
    | "OntologyConstruct"
    | "RdfConstruct"
    | "JsonldConstruct"
    | "ProvenanceConstruct"
    | "ServiceContract"
    | "AdapterBoundary"
}

/**
 * Stability classification for semantic-web schema metadata.
 *
 * **Example** (Validate status membership)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SemanticSchemaStatus } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * S.is(SemanticSchemaStatus)("Stable") // => true
 * S.is(SemanticSchemaStatus)("Draft") // => false
 * ```
 *
 * @see {@link SemanticSchemaStatus.Encoded} for the input alternatives including `"Experimental"` and `"Stable"`
 * @category models
 */
export const SemanticSchemaStatus = LiteralKit(["Experimental", "Stable", "Deprecated"]).pipe(
  $I.annotate("SemanticSchemaStatus", {
    description: "Stability classification for semantic-web schema metadata."
  })
)

export type SemanticSchemaStatus = typeof SemanticSchemaStatus.Type

export declare namespace SemanticSchemaStatus {
  /**
   * Wire shape of a {@link SemanticSchemaStatus}.
   *
   * @see {@link SemanticSchemaStatus} for the schema that distinguishes the cases including `"Experimental"` and `"Stable"`
   * @category models
   */
  export type Encoded = "Experimental" | "Stable" | "Deprecated"
}

/**
 * Specification disposition attached to a semantic schema reference.
 *
 * **Example** (Decode disposition value)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { SemanticSchemaSpecificationDisposition } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * Result.isSuccess(S.decodeResult(SemanticSchemaSpecificationDisposition)("Normative")) // => true
 * ```
 *
 * @see {@link SemanticSchemaSpecificationDisposition.Encoded} for the input alternatives `"Normative"` and `"Informative"`
 * @category models
 */
export const SemanticSchemaSpecificationDisposition = LiteralKit(["Normative", "Informative"]).pipe(
  $I.annotate("SemanticSchemaSpecificationDisposition", {
    description: "Specification disposition attached to a semantic schema reference."
  })
)

export type SemanticSchemaSpecificationDisposition = typeof SemanticSchemaSpecificationDisposition.Type

export declare namespace SemanticSchemaSpecificationDisposition {
  /**
   * Wire shape of a {@link SemanticSchemaSpecificationDisposition}.
   *
   * @see {@link SemanticSchemaSpecificationDisposition} for the schema that distinguishes the cases `"Normative"` and `"Informative"`
   * @category models
   */
  export type Encoded = "Normative" | "Informative"
}

/**
 * Representation label for semantic-web values.
 *
 * **Example** (Validate representation kind)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SemanticRepresentationKind } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * S.is(SemanticRepresentationKind)("JSON-LD") // => true
 * S.is(SemanticRepresentationKind)("CSV") // => false
 * ```
 *
 * @see {@link SemanticRepresentationKind.Encoded} for the `"RDF/JS" | "JSON-LD" | "Turtle" | "TriG" | "RDF/XML" | "JSON Schema"` input
 * @category models
 */
// literal-case: external W3C and JSON format names kept as published
export const SemanticRepresentationKind = LiteralKit([
  "RDF/JS",
  "JSON-LD",
  "Turtle",
  "TriG",
  "RDF/XML",
  "JSON Schema"
]).pipe(
  $I.annotate("SemanticRepresentationKind", {
    description: "Representation label for semantic-web values."
  })
)

export type SemanticRepresentationKind = typeof SemanticRepresentationKind.Type

export declare namespace SemanticRepresentationKind {
  /**
   * Wire shape of a {@link SemanticRepresentationKind}.
   *
   * @see {@link SemanticRepresentationKind} for the schema that checks the `"RDF/JS" | "JSON-LD" | "Turtle" | "TriG" | "RDF/XML" | "JSON Schema"` input
   * @category models
   */
  export type Encoded = "RDF/JS" | "JSON-LD" | "Turtle" | "TriG" | "RDF/XML" | "JSON Schema"
}

/**
 * Single specification reference with optional lossless provenance attached to public semantic-web schemas.
 *
 * **Example** (Decode specification reference)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { SemanticSchemaSpecification } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const specification = S.decodeResult(SemanticSchemaSpecification)({
 *   name: "RDF 1.1 Concepts",
 *   section: "Graph Data Model",
 *   disposition: "Normative"
 * })
 * Result.isSuccess(specification) // => true
 * ```
 *
 * @see {@link SemanticSchemaSpecification.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class SemanticSchemaSpecification extends S.Opaque<
  SemanticSchemaSpecification,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    name: S.NonEmptyString,
    version: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    section: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    url: S.OptionFromOptionalKey(URLStr).pipe(S.withConstructorDefault(Effect.succeedNone)),
    localRef: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    disposition: SemanticSchemaSpecificationDisposition,
    sourceId: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    sourceRole: S.OptionFromOptionalKey(Conformance.SpecificationSourceRole).pipe(
      S.withConstructorDefault(Effect.succeedNone)
    ),
    revision: S.OptionFromOptionalKey(Conformance.Revision).pipe(S.withConstructorDefault(Effect.succeedNone)),
    contentSha256: S.OptionFromOptionalKey(Sha256.Sha256Hex).pipe(S.withConstructorDefault(Effect.succeedNone)),
    license: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    scope: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("SemanticSchemaSpecification", {
      description:
        "Single specification reference with optional lossless provenance attached to public semantic-web schemas."
    })
  )
) {}

export declare namespace SemanticSchemaSpecification {
  /**
   * Wire shape of a {@link SemanticSchemaSpecification}.
   *
   * @see {@link SemanticSchemaSpecification} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version?: string
    readonly section?: string
    readonly url?: string
    readonly localRef?: string
    readonly disposition: SemanticSchemaSpecificationDisposition.Encoded
    readonly sourceId?: string
    readonly sourceRole?: Conformance.SpecificationSourceRole
    readonly revision?:
      | { readonly kind: "gitCommit"; readonly repository: string; readonly commit: string }
      | { readonly kind: "release"; readonly version: string }
      | { readonly kind: "datedSnapshot"; readonly date: string }
      | { readonly kind: "registryVersion"; readonly registry: string; readonly version: string }
      | { readonly kind: "retrievedSnapshot"; readonly retrievedOn: string }
      | { readonly kind: "packageRevision"; readonly packageName: string; readonly version: string }
    readonly contentSha256?: string
    readonly license?: string
    readonly scope?: string
  }
}

/**
 * Single representation note attached to semantic-web schemas.
 *
 * **Example** (Decode representation note)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { SemanticRepresentation } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const representation = S.decodeResult(SemanticRepresentation)({
 *   kind: "JSON-LD",
 *   note: "Compacted document shape."
 * })
 * Result.isSuccess(representation) // => true
 * ```
 *
 * @see {@link SemanticRepresentation.Encoded} for the `kind` and `note` fields
 * @category models
 */
export class SemanticRepresentation extends S.Opaque<SemanticRepresentation, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: SemanticRepresentationKind,
    note: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("SemanticRepresentation", {
      description: "Single representation note attached to semantic-web schemas."
    })
  )
) {}

export declare namespace SemanticRepresentation {
  /**
   * Wire shape of a {@link SemanticRepresentation}.
   *
   * @see {@link SemanticRepresentation} for the schema that checks the `kind` and `note` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: SemanticRepresentationKind.Encoded
    readonly note?: string
  }
}

/**
 * Typed metadata payload stored in the semanticSchemaMetadata annotation key.
 *
 * **Example** (Decode full metadata payload)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { SemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const metadata = S.decodeResult(SemanticSchemaMetadata)({
 *   kind: "RdfConstruct",
 *   canonicalName: "NamedNode",
 *   overview: "RDF named node metadata.",
 *   status: "Stable",
 *   specifications: [{ name: "RDF/JS Data Model", disposition: "Normative" }],
 *   equivalenceBasis: "IRI equality."
 * })
 * Result.isSuccess(metadata) // => true
 * ```
 *
 * @see {@link SemanticSchemaMetadata.Encoded} for fields such as `kind` and `canonicalName`
 * @category models
 */
export class SemanticSchemaMetadata extends S.Opaque<SemanticSchemaMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: SemanticSchemaMetadataKind,
    canonicalName: S.NonEmptyString,
    overview: S.NonEmptyString,
    status: SemanticSchemaStatus,
    specifications: S.NonEmptyArray(SemanticSchemaSpecification),
    equivalenceBasis: S.NonEmptyString,
    canonicalIri: S.OptionFromOptionalKey(S.NonEmptyString).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        deprecated: true,
        description:
          "Deprecated address field: composer-derived `iri` annotations own addressing. Documentation payload fields remain canonical here."
      })
    ),
    preferredPrefix: S.OptionFromOptionalKey(S.NonEmptyString).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        deprecated: true,
        description:
          "Deprecated address field: composer-derived `curie` annotations own addressing. Documentation payload fields remain canonical here."
      })
    ),
    aliases: S.NonEmptyString.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    canonicalizationRequired: S.OptionFromOptionalKey(S.Boolean).pipe(S.withConstructorDefault(Effect.succeedNone)),
    representations: SemanticRepresentation.pipe(
      S.Array,
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    provenanceProfile: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    evidenceAnchoring: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    timeSemantics: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone)),
    implementationNotes: S.NonEmptyString.pipe(
      S.Array,
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    nonGoals: S.NonEmptyString.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("SemanticSchemaMetadata", {
      description: "Typed metadata payload stored in the semanticSchemaMetadata annotation key."
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(SemanticSchemaMetadata)
}

export declare namespace SemanticSchemaMetadata {
  /**
   * Wire shape of a {@link SemanticSchemaMetadata}.
   *
   * @see {@link SemanticSchemaMetadata} for the schema that checks fields such as `kind` and `canonicalName`
   * @category models
   */
  export interface Encoded {
    readonly kind: SemanticSchemaMetadataKind.Encoded
    readonly canonicalName: string
    readonly overview: string
    readonly status: SemanticSchemaStatus.Encoded
    readonly specifications: readonly [
      SemanticSchemaSpecification.Encoded,
      ...ReadonlyArray<SemanticSchemaSpecification.Encoded>
    ]
    readonly equivalenceBasis: string
    readonly canonicalIri?: string
    readonly preferredPrefix?: string
    readonly aliases?: ReadonlyArray<string>
    readonly canonicalizationRequired?: boolean
    readonly representations?: ReadonlyArray<SemanticRepresentation.Encoded>
    readonly provenanceProfile?: string
    readonly evidenceAnchoring?: string
    readonly timeSemantics?: string
    readonly implementationNotes?: ReadonlyArray<string>
    readonly nonGoals?: ReadonlyArray<string>
  }
}

const schemaIssueToError = (cause: S.SchemaError | S.SchemaError["issue"]): S.SchemaError =>
  cause instanceof S.SchemaError ? cause : new S.SchemaError(cause)

/**
 * Payload stored in the `semanticSchemaMetadata` annotation key.
 *
 * @category models
 */
export type SemanticSchemaMetadataAnnotationPayload = SemanticSchemaMetadata

declare module "effect/Schema" {
  namespace Annotations {
    interface Annotations {
      readonly semanticSchemaMetadata?: SemanticSchemaMetadataAnnotationPayload | undefined
    }
  }
}

/**
 * Validate an unknown semantic-schema metadata payload without throwing.
 *
 * **Example** (Inspect invalid metadata)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { makeSemanticSchemaMetadataResult } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const result = makeSemanticSchemaMetadataResult({ kind: "Unknown" })
 * Result.isFailure(result) // => true
 * ```
 *
 * @category constructors
 */
export const makeSemanticSchemaMetadataResult = (
  metadata: unknown
): Result.Result<SemanticSchemaMetadataAnnotationPayload, S.SchemaError> =>
  pipe(SchemaParser.decodeUnknownResult(SemanticSchemaMetadata)(metadata), Result.mapError(schemaIssueToError))

/**
 * Validate a metadata payload before attaching it to a public schema.
 *
 * **Gotchas**
 *
 * Throws `S.SchemaError` when the payload does not satisfy {@link SemanticSchemaMetadata}.
 *
 * **Example** (Build validated metadata)
 *
 * ```ts
 * import { makeSemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const metadata = makeSemanticSchemaMetadata({
 *   kind: "Identifier",
 *   canonicalName: "ExampleIdentifier",
 *   overview: "Example semantic schema metadata.",
 *   status: "Stable",
 *   specifications: [{ name: "Example Profile", disposition: "Informative" }],
 *   equivalenceBasis: "String equality."
 * })
 * metadata.kind // => "Identifier"
 * ```
 *
 * @category constructors
 */
export const makeSemanticSchemaMetadata = (
  metadata: SemanticSchemaMetadata.Encoded
): SemanticSchemaMetadataAnnotationPayload =>
  pipe(makeSemanticSchemaMetadataResult(metadata), Result.getOrThrowWith(schemaIssueToError))

type Rebuilt<Schema extends S.Top> = Schema["Rebuild"]

/**
 * Attach validated semantic metadata to any Effect schema.
 *
 * **Gotchas**
 *
 * Throws `S.SchemaError` when the payload does not satisfy {@link SemanticSchemaMetadata}.
 *
 * @category combinators
 */
export const annotateSemanticSchema: {
  /**
   * Data-last: metadata first, returning a schema annotator.
   *
   * **Example** (Attach metadata in a pipe)
   *
   * ```ts
   * import * as S from "effect/Schema"
   * import { annotateSemanticSchema } from "@beep/rdf/SemanticSchemaMetadata"
   *
   * const MySchema = S.String.pipe(
   *   annotateSemanticSchema({
   *     kind: "Identifier",
   *     canonicalName: "ExampleIdentifier",
   *     overview: "Example semantic schema metadata.",
   *     status: "Stable",
   *     specifications: [{ name: "Example Profile", disposition: "Informative" }],
   *     equivalenceBasis: "String equality."
   *   })
   * )
   * void MySchema
   * ```
   */
  <Schema extends S.Top>(metadata: SemanticSchemaMetadata.Encoded): (schema: Schema) => Rebuilt<Schema>
  /**
   * Data-first: schema and metadata in one call.
   *
   * **Example** (Attach metadata directly)
   *
   * ```ts
   * import * as S from "effect/Schema"
   * import { annotateSemanticSchema } from "@beep/rdf/SemanticSchemaMetadata"
   *
   * const MySchema = annotateSemanticSchema(S.String, {
   *   kind: "Identifier",
   *   canonicalName: "ExampleIdentifier",
   *   overview: "Example semantic schema metadata.",
   *   status: "Stable",
   *   specifications: [{ name: "Example Profile", disposition: "Informative" }],
   *   equivalenceBasis: "String equality."
   * })
   * void MySchema
   * ```
   */
  <Schema extends S.Top>(schema: Schema, metadata: SemanticSchemaMetadata.Encoded): Rebuilt<Schema>
} = dual(2, <Schema extends S.Top>(schema: Schema, metadata: SemanticSchemaMetadata.Encoded): Rebuilt<Schema> =>
  schema.annotate({ semanticSchemaMetadata: makeSemanticSchemaMetadata(metadata) })
)

const CollectedSemanticSchemaMetadata = SemanticSchemaMetadata.pipe(S.toType, S.Array)
const decodeCollectedSemanticSchemaMetadata = SchemaParser.decodeUnknownResult(CollectedSemanticSchemaMetadata)
const annotationTraversalError = (): S.SchemaError =>
  new S.SchemaError(
    new SchemaIssue.InvalidValue({ message: "Schema annotation traversal failed while evaluating a Suspend thunk" })
  )

/**
 * Collect and validate semantic metadata from an Effect schema without throwing.
 *
 * **Details**
 *
 * Results are deterministic and root-first, containing only values accepted by
 * the decoded {@link SemanticSchemaMetadata} schema.
 *
 * **Example** (Collect an empty metadata Result)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { collectSemanticSchemaMetadataResult } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const result = collectSemanticSchemaMetadataResult(S.String.pipe(S.Array))
 * Result.isSuccess(result) && result.success.length === 0 // => true
 * ```
 *
 * @category getters
 */
export const collectSemanticSchemaMetadataResult = (
  schema: S.Top
): Result.Result<ReadonlyArray<SemanticSchemaMetadataAnnotationPayload>, S.SchemaError> =>
  pipe(
    Result.try({
      try: () => SchemaUtils.collectAnnotationsAt(schema, "semanticSchemaMetadata"),
      catch: annotationTraversalError
    }),
    Result.flatMap(decodeCollectedSemanticSchemaMetadata),
    Result.mapError(schemaIssueToError)
  )

/**
 * Collect semantic metadata from every annotated node in an Effect schema AST.
 *
 * **Details**
 *
 * Results are deterministic and root-first. Recursive schemas terminate after
 * each AST identity is visited once, and encoded schema targets are included.
 *
 * **Gotchas**
 *
 * Throws `S.SchemaError` when annotation traversal fails or metadata does not
 * satisfy {@link SemanticSchemaMetadata}.
 *
 * **Example** (Collect no semantic metadata)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { collectSemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * collectSemanticSchemaMetadata(S.String.pipe(S.Array)).length // => 0
 * ```
 *
 * @category getters
 */
export const collectSemanticSchemaMetadata = (schema: S.Top): ReadonlyArray<SemanticSchemaMetadataAnnotationPayload> =>
  pipe(collectSemanticSchemaMetadataResult(schema), Result.getOrThrowWith(schemaIssueToError))

/**
 * Read the first root-most semantic metadata payload without throwing.
 *
 * **Example** (Read a missing metadata Result)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { getSemanticSchemaMetadataResult } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const result = getSemanticSchemaMetadataResult(S.String)
 * Result.isSuccess(result) && O.isNone(result.success) // => true
 * ```
 *
 * @category getters
 */
export const getSemanticSchemaMetadataResult = (
  schema: S.Top
): Result.Result<O.Option<SemanticSchemaMetadataAnnotationPayload>, S.SchemaError> =>
  pipe(collectSemanticSchemaMetadataResult(schema), Result.map(A.head))

/**
 * Read the first root-most semantic metadata payload from an Effect schema.
 *
 * **Gotchas**
 *
 * Throws `S.SchemaError` when annotation traversal fails or metadata does not
 * satisfy {@link SemanticSchemaMetadata}.
 *
 * **Example** (Read missing metadata option)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { getSemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"
 *
 * const metadata = getSemanticSchemaMetadata(S.String)
 * O.isNone(metadata) // => true
 * ```
 *
 * @category getters
 */
export const getSemanticSchemaMetadata = (schema: S.Top): O.Option<SemanticSchemaMetadataAnnotationPayload> =>
  pipe(collectSemanticSchemaMetadata(schema), A.head)
