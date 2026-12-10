/**
 * JSON-LD value families and normalized document shapes.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { AbsoluteIRI, IRI, IRIReference } from "@beep/iri/Iri"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { makeSemanticSchemaMetadata } from "./SemanticSchemaMetadata.ts"
import { $I } from "./internal/identity.ts"

const JsonLdScalar = S.Union([S.String, S.Finite, S.Boolean]).pipe(
  $I.annotate("JsonLdScalar", {
    description: "Scalar JSON-LD literal value input used by bounded document helpers."
  })
)

const jsonLdBlankNodeIdentifierChecks = S.makeFilterGroup(
  [
    S.isPattern(/^_:\S+$/, {
      title: "JSON-LD Blank Node Identifier Pattern",
      description: "A JSON-LD blank-node identifier beginning with `_:` and containing no whitespace.",
      message: "Blank-node identifiers must begin with `_:`, and must not contain whitespace"
    })
  ],
  {
    title: "JSON-LD Blank Node Identifier",
    description: "Checks for bounded JSON-LD blank-node identifiers."
  }
)

/**
 * JSON-LD keyword surface used by the bounded v1 model.
 *
 * **Example** (Validate JSON-LD keywords)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { JsonLdKeyword } from "@beep/rdf/JsonLd"
 *
 * S.is(JsonLdKeyword)("@context") // => true
 * S.is(JsonLdKeyword)("@invalid") // => false
 * ```
 *
 * @category models
 */
// literal-case: JSON-LD 1.1 keywords kept as published
export const JsonLdKeyword = LiteralKit([
  "@base",
  "@context",
  "@graph",
  "@id",
  "@language",
  "@type",
  "@value",
  "@vocab"
]).pipe(
  $I.annotate("JsonLdKeyword", {
    description: "JSON-LD keyword surface used by the bounded v1 model."
  })
)

export type JsonLdKeyword = typeof JsonLdKeyword.Type

export declare namespace JsonLdKeyword {
  /**
   * Wire shape of a {@link JsonLdKeyword}.
   *
   * @category models
   */
  export type Encoded = "@base" | "@context" | "@graph" | "@id" | "@language" | "@type" | "@value" | "@vocab"
}

/**
 * Normalized JSON-LD term definition used by the bounded context model.
 *
 * **Example** (Decode term definition)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdTermDefinition } from "@beep/rdf/JsonLd"
 *
 * const term = S.decodeResult(JsonLdTermDefinition)({
 *   "@id": "https://schema.org/name",
 *   "@type": "http://www.w3.org/2001/XMLSchema#string"
 * })
 * Result.isSuccess(term) // => true
 * ```
 *
 * @category models
 */
export class JsonLdTermDefinition extends S.Opaque<JsonLdTermDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    "@id": S.String,
    "@type": S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("JsonLdTermDefinition", {
      description: "Normalized JSON-LD term definition used by the bounded context model.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "JsonldConstruct",
        canonicalName: "JsonLdTermDefinition",
        overview: "Normalized JSON-LD term definition used by the bounded context model.",
        status: "Stable",
        specifications: [{ name: "JSON-LD 1.1", section: "Term Definitions", disposition: "Normative" }],
        equivalenceBasis: "Exact @id and optional @type equality.",
        representations: [{ kind: "JSON-LD" }]
      })
    })
  )
) {}

export declare namespace JsonLdTermDefinition {
  /**
   * Wire shape of a {@link JsonLdTermDefinition}.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@id": string
    readonly "@type"?: string
  }
}

/**
 * Normalized JSON-LD context model with bounded base, vocab, and term bindings.
 *
 * **Example** (Decode context model)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdContext } from "@beep/rdf/JsonLd"
 *
 * const context = S.decodeResult(JsonLdContext)({
 *   "@base": "https://example.org/",
 *   "@vocab": "https://schema.org/",
 *   terms: {
 *     name: "https://schema.org/name"
 *   }
 * })
 * Result.isSuccess(context) // => true
 * ```
 *
 * @category models
 */
export class JsonLdContext extends S.Opaque<JsonLdContext, { readonly brand: unique symbol }>()(
  S.Struct({
    "@base": S.OptionFromOptionalKey(AbsoluteIRI).pipe(S.withConstructorDefault(Effect.succeedNone)),
    "@vocab": S.OptionFromOptionalKey(IRI).pipe(S.withConstructorDefault(Effect.succeedNone)),
    terms: S.Record(S.String, S.Union([S.String, JsonLdTermDefinition]))
  }).pipe(
    $I.annotate("JsonLdContext", {
      description: "Normalized JSON-LD context model with bounded base, vocab, and term bindings.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "JsonldConstruct",
        canonicalName: "JsonLdContext",
        overview: "Normalized JSON-LD context model with bounded base, vocab, and term bindings.",
        status: "Stable",
        specifications: [{ name: "JSON-LD 1.1", section: "Context Definitions", disposition: "Normative" }],
        equivalenceBasis: "Exact base, vocab, and term binding equality.",
        representations: [{ kind: "JSON-LD" }],
        canonicalizationRequired: false
      })
    })
  )
) {}

export declare namespace JsonLdContext {
  /**
   * Wire shape of a {@link JsonLdContext}.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@base"?: AbsoluteIRI.Encoded
    readonly "@vocab"?: IRI.Encoded
    readonly terms: Readonly<Record<string, string | JsonLdTermDefinition.Encoded>>
  }
}

/**
 * JSON-LD blank-node identifier used by the bounded document model.
 *
 * **Example** (Decode blank-node id)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdBlankNodeIdentifier } from "@beep/rdf/JsonLd"
 *
 * Result.isSuccess(S.decodeResult(JsonLdBlankNodeIdentifier)("_:b0")) // => true
 * ```
 *
 * @category models
 */
export const JsonLdBlankNodeIdentifier = S.String.check(jsonLdBlankNodeIdentifierChecks).pipe(
  S.brand("JsonLdBlankNodeIdentifier"),
  $I.annotate("JsonLdBlankNodeIdentifier", {
    description: "JSON-LD blank-node identifier used by the bounded document model.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "Identifier",
      canonicalName: "JsonLdBlankNodeIdentifier",
      overview: "JSON-LD blank-node identifier used by the bounded document model.",
      status: "Stable",
      specifications: [{ name: "JSON-LD 1.1", section: "Node Identifiers", disposition: "Normative" }],
      equivalenceBasis: "Exact blank-node identifier equality within a bounded document.",
      canonicalizationRequired: true,
      representations: [{ kind: "JSON-LD" }, { kind: "RDF/JS", note: "Bridges to RDF blank-node labels." }]
    })
  })
)

export type JsonLdBlankNodeIdentifier = typeof JsonLdBlankNodeIdentifier.Type

export declare namespace JsonLdBlankNodeIdentifier {
  /**
   * Wire shape of a {@link JsonLdBlankNodeIdentifier}.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * JSON-LD node identifier used by the bounded document model.
 *
 * **Example** (Decode node identifier)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdNodeIdentifier } from "@beep/rdf/JsonLd"
 *
 * Result.isSuccess(S.decodeResult(JsonLdNodeIdentifier)("https://example.org/person/alice")) // => true
 * ```
 *
 * @category models
 */
export const JsonLdNodeIdentifier = S.Union([IRIReference, JsonLdBlankNodeIdentifier]).pipe(
  $I.annotate("JsonLdNodeIdentifier", {
    description: "JSON-LD node identifier used by the bounded document model.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "Identifier",
      canonicalName: "JsonLdNodeIdentifier",
      overview: "JSON-LD node identifier used by the bounded document model.",
      status: "Stable",
      specifications: [{ name: "JSON-LD 1.1", section: "Node Identifiers", disposition: "Normative" }],
      equivalenceBasis: "Identifier equality after bounded context-aware compaction or expansion.",
      canonicalizationRequired: true,
      representations: [{ kind: "JSON-LD" }, { kind: "RDF/JS", note: "Bridges to named nodes or blank nodes." }]
    })
  })
)

export type JsonLdNodeIdentifier = typeof JsonLdNodeIdentifier.Type

export declare namespace JsonLdNodeIdentifier {
  /**
   * Wire shape of a {@link JsonLdNodeIdentifier}.
   *
   * @category models
   */
  export type Encoded = IRIReference.Encoded | JsonLdBlankNodeIdentifier.Encoded
}

class JsonLdReferenceDecoded extends S.Opaque<JsonLdReferenceDecoded, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Reference", {
    "@id": JsonLdNodeIdentifier.pipe(S.toType)
  }).pipe(
    $I.annotate("JsonLdReferenceDecoded", {
      description: "Decoded JSON-LD node reference payload."
    })
  )
) {}

/**
 * JSON-LD node reference value.
 *
 * **Example** (Decode reference value)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdReferenceValue } from "@beep/rdf/JsonLd"
 *
 * const reference = S.decodeResult(JsonLdReferenceValue)({
 *   "@id": "https://example.org/person/alice"
 * })
 * Result.isSuccess(reference) // => true
 * ```
 *
 * @category models
 */
export class JsonLdReferenceValue extends S.Opaque<JsonLdReferenceValue, { readonly brand: unique symbol }>()(
  S.Struct({
    "@id": JsonLdNodeIdentifier
  }).pipe(
    S.decodeTo(
      JsonLdReferenceDecoded,
      SchemaTransformation.transform({
        decode: (wire) =>
          JsonLdReferenceDecoded.make({
            "@id": wire["@id"]
          }),
        encode: (value) => ({
          "@id": value["@id"]
        })
      })
    ),
    $I.annotate("JsonLdReferenceValue", {
      description: "JSON-LD node reference value.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "JsonldConstruct",
        canonicalName: "JsonLdReferenceValue",
        overview: "JSON-LD node reference value.",
        status: "Stable",
        specifications: [{ name: "JSON-LD 1.1", section: "Node References", disposition: "Normative" }],
        equivalenceBasis: "Identifier equality after context-aware compaction or expansion.",
        representations: [{ kind: "JSON-LD" }],
        canonicalizationRequired: true
      })
    })
  )
) {}

export declare namespace JsonLdReferenceValue {
  /**
   * Wire shape of a {@link JsonLdReferenceValue}.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@id": JsonLdNodeIdentifier.Encoded
  }
}

class JsonLdLiteralDecoded extends S.Opaque<JsonLdLiteralDecoded, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Literal", {
    "@value": JsonLdScalar.pipe(S.toType),
    "@type": IRIReference.pipe(S.toType, S.Option, S.withConstructorDefault(Effect.succeedNone)),
    "@language": S.Option(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("JsonLdLiteralDecoded", {
      description: "Decoded JSON-LD literal value payload."
    })
  )
) {}

/**
 * JSON-LD literal value object.
 *
 * **Example** (Decode literal value)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdLiteralValue } from "@beep/rdf/JsonLd"
 *
 * const value = S.decodeResult(JsonLdLiteralValue)({
 *   "@value": "Alice",
 *   "@language": "en"
 * })
 * Result.isSuccess(value) // => true
 * ```
 *
 * @category models
 */
export class JsonLdLiteralValue extends S.Opaque<JsonLdLiteralValue, { readonly brand: unique symbol }>()(
  S.Struct({
    "@value": JsonLdScalar,
    "@type": S.OptionFromOptionalKey(IRIReference).pipe(S.withConstructorDefault(Effect.succeedNone)),
    "@language": S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    S.decodeTo(
      JsonLdLiteralDecoded,
      SchemaTransformation.transform({
        decode: (wire) =>
          JsonLdLiteralDecoded.make({
            "@value": wire["@value"],
            "@type": wire["@type"],
            "@language": wire["@language"]
          }),
        encode: (value) => ({
          "@value": value["@value"],
          "@type": value["@type"],
          "@language": value["@language"]
        })
      })
    ),
    $I.annotate("JsonLdLiteralValue", {
      description: "JSON-LD literal value object.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "JsonldConstruct",
        canonicalName: "JsonLdLiteralValue",
        overview: "JSON-LD literal value object used in bounded document bridging.",
        status: "Stable",
        specifications: [{ name: "JSON-LD 1.1", section: "Value Objects", disposition: "Normative" }],
        equivalenceBasis: "Exact value, optional @type, and optional @language equality.",
        representations: [{ kind: "JSON-LD" }]
      })
    })
  )
) {}

export declare namespace JsonLdLiteralValue {
  /**
   * Wire shape of a {@link JsonLdLiteralValue}.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@value": string | number | boolean
    readonly "@type"?: IRIReference.Encoded
    readonly "@language"?: string
  }
}

/**
 * JSON-LD property value union used by bounded node objects.
 *
 * **Example** (Decode property value)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdLiteralValue, JsonLdPropertyValue } from "@beep/rdf/JsonLd"
 *
 * const propertyValue = S.decodeResult(JsonLdPropertyValue)({
 *   "@value": "Alice"
 * })
 * Result.isSuccess(propertyValue) && S.is(JsonLdLiteralValue)(propertyValue.success) // => true
 * ```
 *
 * @category models
 */
export const JsonLdPropertyValue = S.Union([JsonLdReferenceValue, JsonLdLiteralValue]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("JsonLdPropertyValue", {
    description: "JSON-LD property value union used by bounded node objects."
  })
)

export type JsonLdPropertyValue = typeof JsonLdPropertyValue.Type

export declare namespace JsonLdPropertyValue {
  /**
   * Wire shape of a {@link JsonLdPropertyValue}.
   *
   * @category models
   */
  export type Encoded = JsonLdReferenceValue.Encoded | JsonLdLiteralValue.Encoded
}

/**
 * JSON-LD node object used by bounded document and framing helpers.
 *
 * **Example** (Decode node object)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdNodeObject } from "@beep/rdf/JsonLd"
 *
 * const node = S.decodeResult(JsonLdNodeObject)({
 *   "@id": "https://example.org/person/alice",
 *   "@type": ["https://schema.org/Person"],
 *   properties: {
 *     "https://schema.org/name": [{ "@value": "Alice" }]
 *   }
 * })
 * Result.isSuccess(node) // => true
 * ```
 *
 * @category models
 */
export class JsonLdNodeObject extends S.Opaque<JsonLdNodeObject, { readonly brand: unique symbol }>()(
  S.Struct({
    "@id": S.OptionFromOptionalKey(JsonLdNodeIdentifier).pipe(S.withConstructorDefault(Effect.succeedNone)),
    "@type": IRIReference.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    properties: S.Record(S.String, S.Array(JsonLdPropertyValue))
  }).pipe(
    $I.annotate("JsonLdNodeObject", {
      description: "JSON-LD node object used by bounded document and framing helpers.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "JsonldConstruct",
        canonicalName: "JsonLdNodeObject",
        overview: "JSON-LD node object used by bounded document and framing helpers.",
        status: "Stable",
        specifications: [{ name: "JSON-LD 1.1", section: "Node Objects", disposition: "Normative" }],
        equivalenceBasis: "Exact identifier, type, and property-value equality.",
        representations: [{ kind: "JSON-LD" }, { kind: "RDF/JS", note: "Bridge source for quad generation." }],
        canonicalizationRequired: true
      })
    })
  )
) {}

export declare namespace JsonLdNodeObject {
  /**
   * Wire shape of a {@link JsonLdNodeObject}.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@id"?: JsonLdNodeIdentifier.Encoded
    readonly "@type"?: ReadonlyArray<IRIReference.Encoded>
    readonly properties: Readonly<Record<string, ReadonlyArray<JsonLdPropertyValue.Encoded>>>
  }
}

/**
 * Bounded JSON-LD document model with normalized context and graph content.
 *
 * **Example** (Decode empty document)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdDocument } from "@beep/rdf/JsonLd"
 *
 * const doc = S.decodeResult(JsonLdDocument)({ "@graph": [] })
 * Result.isSuccess(doc) // => true
 * ```
 *
 * @category models
 */
export class JsonLdDocument extends S.Opaque<JsonLdDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    "@context": S.OptionFromOptionalKey(JsonLdContext).pipe(S.withConstructorDefault(Effect.succeedNone)),
    "@graph": S.Array(JsonLdNodeObject)
  }).pipe(
    $I.annotate("JsonLdDocument", {
      description: "Bounded JSON-LD document model with normalized context and graph content.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "JsonldConstruct",
        canonicalName: "JsonLdDocument",
        overview: "Bounded JSON-LD document model with normalized context and graph content.",
        status: "Stable",
        specifications: [{ name: "JSON-LD 1.1", section: "JSON-LD Documents", disposition: "Normative" }],
        equivalenceBasis:
          "Document-shape equality only; RDF semantic identity requires explicit bridging and canonicalization.",
        representations: [{ kind: "JSON-LD" }, { kind: "RDF/JS", note: "Produced through document service bridging." }],
        canonicalizationRequired: true
      })
    })
  )
) {}

export declare namespace JsonLdDocument {
  /**
   * Wire shape of a {@link JsonLdDocument}.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@context"?: JsonLdContext.Encoded
    readonly "@graph": ReadonlyArray<JsonLdNodeObject.Encoded>
  }
}

/**
 * Bounded JSON-LD frame model.
 *
 * **Example** (Decode frame model)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { JsonLdFrame } from "@beep/rdf/JsonLd"
 *
 * const frame = S.decodeResult(JsonLdFrame)({
 *   "@type": "https://schema.org/Person",
 *   includeProperties: ["https://schema.org/name"]
 * })
 * Result.isSuccess(frame) // => true
 * ```
 *
 * @category models
 */
export class JsonLdFrame extends S.Opaque<JsonLdFrame, { readonly brand: unique symbol }>()(
  S.Struct({
    "@type": S.OptionFromOptionalKey(IRIReference).pipe(S.withConstructorDefault(Effect.succeedNone)),
    includeProperties: S.String.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("JsonLdFrame", {
      description: "Bounded JSON-LD frame model.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "JsonldConstruct",
        canonicalName: "JsonLdFrame",
        overview: "Bounded JSON-LD frame model.",
        status: "Stable",
        specifications: [{ name: "JSON-LD 1.1 Framing", disposition: "Informative" }],
        equivalenceBasis: "Exact frame-shape equality.",
        representations: [{ kind: "JSON-LD" }]
      })
    })
  )
) {}

export declare namespace JsonLdFrame {
  /**
   * Wire shape of a {@link JsonLdFrame}.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@type"?: IRIReference.Encoded
    readonly includeProperties?: ReadonlyArray<string>
  }
}
