/**
 * RDF/JS-aligned value families for `@beep/rdf`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { constant, dual, identity, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { IRI } from "@beep/iri/Iri"
import { replaceAllWith } from "@beep/utils/Str"

import type { RegistryPrefix } from "./Registry.ts"
import { namespace } from "./Registry.ts"
import { makeSemanticSchemaMetadata } from "./SemanticSchemaMetadata.ts"
import { toAsciiUpperHex } from "./internal/asciiCase.ts"
import { $I } from "./internal/identity.ts"

const namespaceBindingMetadata = makeSemanticSchemaMetadata({
  kind: "RdfConstruct",
  canonicalName: "NamespaceBinding",
  overview: "Prefix-to-IRI binding used for RDF compaction and expansion.",
  status: "Stable",
  specifications: [
    {
      name: "RDF 1.1 Concepts",
      section: "6",
      disposition: "Informative"
    }
  ],
  equivalenceBasis: "String equality over prefix and namespace pairs."
})

const namedNodeMetadata = makeSemanticSchemaMetadata({
  kind: "RdfConstruct",
  canonicalName: "NamedNode",
  overview: "RDF named node aligned with the RDF/JS data-model surface.",
  status: "Stable",
  specifications: [
    {
      name: "RDF/JS Data Model",
      section: "NamedNode",
      disposition: "Normative"
    }
  ],
  canonicalizationRequired: true,
  equivalenceBasis: "IRI equality after identifier-level normalization when callers request normalization.",
  representations: [
    { kind: "RDF/JS" },
    {
      kind: "JSON-LD",
      note: "Used for compacted and expanded identifiers."
    }
  ]
})

const literalMetadata = makeSemanticSchemaMetadata({
  kind: "RdfConstruct",
  canonicalName: "Literal",
  overview: "RDF literal value with explicit lexical form, datatype, and optional language tag.",
  status: "Stable",
  specifications: [
    {
      name: "RDF/JS Data Model",
      section: "Literal",
      disposition: "Normative"
    }
  ],
  equivalenceBasis: "Lexical form, datatype, and optional language-tag equality.",
  representations: [{ kind: "RDF/JS" }, { kind: "JSON-LD" }]
})

const quadMetadata = makeSemanticSchemaMetadata({
  kind: "RdfConstruct",
  canonicalName: "Quad",
  overview: "RDF statement value aligned with the RDF/JS quad surface.",
  status: "Stable",
  specifications: [
    {
      name: "RDF/JS Data Model",
      section: "Quad",
      disposition: "Normative"
    }
  ],
  equivalenceBasis: "Subject, predicate, object, and graph equality by RDF term serialization.",
  canonicalizationRequired: true,
  representations: [
    { kind: "RDF/JS" },
    {
      kind: "JSON-LD",
      note: "Produced by JSON-LD bridging."
    }
  ]
})

const datasetMetadata = makeSemanticSchemaMetadata({
  kind: "RdfConstruct",
  canonicalName: "Dataset",
  overview: "Collection of RDF quads used as the package's RDF interoperability layer.",
  status: "Stable",
  specifications: [
    {
      name: "RDF/JS DatasetCore",
      disposition: "Informative"
    }
  ],
  equivalenceBasis: "Sorted quad serialization equality.",
  canonicalizationRequired: true,
  representations: [{ kind: "RDF/JS" }, { kind: "TriG" }]
})

const PrefixLabelChecks = S.makeFilterGroup(
  [
    S.isPattern(/^(?:|[A-Za-z][A-Za-z0-9._-]*)$/, {
      title: "Prefix Label Pattern",
      description: "A prefixed-name label or empty default-prefix label used in RDF namespace bindings.",
      message:
        "Prefix labels must be empty for the default prefix or begin with an ASCII letter and then use letters, digits, dot, underscore, or hyphen"
    })
  ],
  {
    title: "Prefix Label",
    description: "Checks for RDF prefix labels."
  }
)

const LanguageTagChecks = S.makeFilterGroup(
  [
    S.isPattern(/^[a-z]+(?:-[a-z0-9]+)*$/, {
      title: "Language Tag Pattern",
      description: "A simple BCP 47-style language tag in the lowercase RDF value space.",
      message: "Language tags must use lowercase alphanumeric subtags separated by hyphens"
    })
  ],
  {
    title: "Language Tag",
    description: "Checks for RDF literal language tags."
  }
)

const BlankNodeLabelChecks = S.makeFilterGroup(
  [
    S.isNonEmpty({
      title: "Blank Node Label Non Empty",
      description: "Blank node labels must not be empty.",
      message: "Blank node labels must not be empty"
    }),
    S.isTrimmed({
      title: "Blank Node Label Trimmed",
      description: "Blank node labels must not contain leading or trailing whitespace.",
      message: "Blank node labels must not contain leading or trailing whitespace"
    })
  ],
  {
    title: "Blank Node Label",
    description: "Checks for blank node labels."
  }
)

const BlankNodeLabel = S.String.check(BlankNodeLabelChecks).pipe(
  $I.annotate("BlankNodeLabel", {
    description: "Blank node label accepted by RDF/JS blank nodes."
  })
)

/**
 * Prefix label used by RDF namespace bindings.
 *
 * **Example** (Decode prefix labels)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { PrefixLabel } from "@beep/rdf/Rdf"
 *
 * Result.isSuccess(S.decodeResult(PrefixLabel)("schema")) // => true
 * Result.isSuccess(S.decodeResult(PrefixLabel)("")) // => true
 * ```
 *
 * @see {@link PrefixLabel.Encoded} for the prefix label supplied as a string
 * @category models
 */
export const PrefixLabel = S.String.check(PrefixLabelChecks).pipe(
  S.brand("PrefixLabel"),
  $I.annotate("PrefixLabel", {
    description: "Prefix label used by RDF namespace bindings.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "Identifier",
      canonicalName: "PrefixLabel",
      overview: "Prefix label used by RDF namespace bindings.",
      status: "Stable",
      specifications: [
        {
          name: "RDF 1.1 Concepts",
          disposition: "Informative"
        }
      ],
      equivalenceBasis: "Exact string equality; the empty string denotes the default prefix."
    })
  })
)

export type PrefixLabel = typeof PrefixLabel.Type

export declare namespace PrefixLabel {
  /**
   * Wire shape of a {@link PrefixLabel}.
   *
   * @see {@link PrefixLabel} for the schema that checks the prefix label supplied as a string
   * @category models
   */
  export type Encoded = string
}

const PrefixMapKeyChecks = S.makeFilterGroup(
  [
    S.makeFilter(
      (prefixes: R.ReadonlyRecord<string, unknown>) =>
        R.every(prefixes, (_namespace, prefix) => S.is(PrefixLabel)(prefix)),
      {
        title: "Prefix Map Keys",
        description: "Prefix maps must use RDF prefix labels for every key.",
        message:
          "Prefix labels must be empty for the default prefix or begin with an ASCII letter and then use letters, digits, dot, underscore, or hyphen"
      }
    )
  ],
  {
    title: "Prefix Map Keys",
    description: "Checks for RDF prefix map keys."
  }
)

/**
 * RDF literal language tag, lowercased on decode.
 *
 * **Details**
 *
 * Decoding lowercases the tag, because RDF 1.1 places language tags in a
 * lowercase value space: `"x"@EN` and `"x"@en` are one literal.
 *
 * **Example** (Decode language tag)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { LanguageTag } from "@beep/rdf/Rdf"
 *
 * Result.isSuccess(S.decodeResult(LanguageTag)("en-US")) // => true
 * ```
 *
 * @see {@link LanguageTag.Encoded} for the language tag supplied as a string
 * @category models
 */
export const LanguageTag = S.String.pipe(
  S.decodeTo(S.String.check(LanguageTagChecks).pipe(S.brand("LanguageTag")), SchemaTransformation.toLowerCase()),
  $I.annotate("LanguageTag", {
    description: "RDF literal language tag, lowercased on decode.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "RdfConstruct",
      canonicalName: "LanguageTag",
      overview: "Language tag attached to RDF literals.",
      status: "Stable",
      specifications: [
        {
          name: "RDF 1.1 Concepts",
          section: "Language-Tagged Strings",
          disposition: "Normative"
        }
      ],
      equivalenceBasis: "Lower-cased language-tag equality."
    })
  })
)

export type LanguageTag = typeof LanguageTag.Type

export declare namespace LanguageTag {
  /**
   * Wire shape of a {@link LanguageTag}.
   *
   * @see {@link LanguageTag} for the schema that checks the language tag supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * RDF named node value aligned with RDF/JS.
 *
 * **Example** (Decode named node)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { NamedNode } from "@beep/rdf/Rdf"
 *
 * const node = S.decodeResult(NamedNode)({
 *   termType: "NamedNode",
 *   value: "https://example.org/person/alice"
 * })
 * Result.isSuccess(node) // => true
 * ```
 *
 * @see {@link NamedNode.Encoded} for the `termType` and `value` fields
 * @category models
 */
export class NamedNode extends S.Opaque<NamedNode, { readonly brand: unique symbol }>()(
  S.Struct({
    termType: S.tag("NamedNode"),
    value: IRI
  }).pipe(
    $I.annotate("NamedNode", {
      description: "RDF named node value aligned with RDF/JS.",
      semanticSchemaMetadata: namedNodeMetadata
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(NamedNode)
  static readonly decodeEffect = S.decodeEffect(NamedNode)
  static readonly is = S.is(NamedNode)
}

export declare namespace NamedNode {
  /**
   * Wire shape of a {@link NamedNode}.
   *
   * @see {@link NamedNode} for the schema that checks the `termType` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly termType: "NamedNode"
    readonly value: IRI.Encoded
  }
}

/**
 * RDF blank node value aligned with RDF/JS.
 *
 * **Example** (Decode blank node)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { BlankNode } from "@beep/rdf/Rdf"
 *
 * const node = S.decodeResult(BlankNode)({
 *   termType: "BlankNode",
 *   value: "b0"
 * })
 * Result.isSuccess(node) // => true
 * ```
 *
 * @see {@link BlankNode.Encoded} for the `termType` and `value` fields
 * @category models
 */
export class BlankNode extends S.Opaque<BlankNode, { readonly brand: unique symbol }>()(
  S.Struct({
    termType: S.tag("BlankNode"),
    value: BlankNodeLabel
  }).pipe(
    $I.annotate("BlankNode", {
      description: "RDF blank node value aligned with RDF/JS.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "RdfConstruct",
        canonicalName: "BlankNode",
        overview: "RDF blank node value aligned with the RDF/JS data-model surface.",
        status: "Stable",
        specifications: [
          {
            name: "RDF/JS Data Model",
            section: "BlankNode",
            disposition: "Normative"
          }
        ],
        equivalenceBasis: "Blank-node label equality within a bounded dataset.",
        canonicalizationRequired: true,
        representations: [{ kind: "RDF/JS" }, { kind: "TriG" }]
      })
    })
  )
) {
  static readonly is = S.is(BlankNode)
}

export declare namespace BlankNode {
  /**
   * Wire shape of a {@link BlankNode}.
   *
   * @see {@link BlankNode} for the schema that checks the `termType` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly termType: "BlankNode"
    readonly value: string
  }
}

const XSD_STRING_IRI = "http://www.w3.org/2001/XMLSchema#string"
const RDF_LANG_STRING_IRI = "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString"

/**
 * Form of a simple literal, whose datatype is xsd:string.
 *
 * **Example** (Construct simple literal form)
 *
 * ```ts
 * import { SimpleLiteralForm } from "@beep/rdf/Rdf"
 *
 * const form = SimpleLiteralForm.make({})
 * SimpleLiteralForm.is(form) // => true
 * ```
 *
 * @see {@link SimpleLiteralForm.Encoded} for the `_tag` field
 * @category models
 */
export class SimpleLiteralForm extends S.Opaque<SimpleLiteralForm, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Simple", {}).pipe(
    $I.annotate("SimpleLiteralForm", {
      description: "Form of a simple literal, whose datatype is xsd:string."
    })
  )
) {
  static readonly is = S.is(SimpleLiteralForm)
}

export declare namespace SimpleLiteralForm {
  /**
   * Wire shape of a {@link SimpleLiteralForm}.
   *
   * @see {@link SimpleLiteralForm} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Simple"
  }
}

const TypedLiteralFormChecks = S.makeFilterGroup(
  [
    S.makeFilter(
      (form: { readonly datatype: { readonly value: string } }) =>
        form.datatype.value !== XSD_STRING_IRI && form.datatype.value !== RDF_LANG_STRING_IRI,
      {
        title: "Typed Literal Datatype",
        description: "A typed literal names neither xsd:string nor rdf:langString.",
        message: "Typed literals must not use xsd:string or rdf:langString; use the Simple or LangTagged form"
      }
    )
  ],
  {
    title: "Typed Literal Form",
    description: "Checks for typed literal forms."
  }
)

/**
 * Form of a typed literal, whose datatype is neither xsd:string nor rdf:langString.
 *
 * **Example** (Construct typed literal form)
 *
 * ```ts
 * import { TypedLiteralForm, makeNamedNode } from "@beep/rdf/Rdf"
 *
 * const form = TypedLiteralForm.make({
 *   datatype: makeNamedNode("http://www.w3.org/2001/XMLSchema#integer")
 * })
 * form.datatype.value // => "http://www.w3.org/2001/XMLSchema#integer"
 * ```
 *
 * @see {@link TypedLiteralForm.Encoded} for the `_tag` and `datatype` fields
 * @category models
 */
export class TypedLiteralForm extends S.Opaque<TypedLiteralForm, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Typed", {
    datatype: NamedNode
  }).pipe(
    S.check(TypedLiteralFormChecks),
    $I.annotate("TypedLiteralForm", {
      description: "Form of a typed literal, whose datatype is neither xsd:string nor rdf:langString."
    })
  )
) {
  static readonly is = S.is(TypedLiteralForm)
}

export declare namespace TypedLiteralForm {
  /**
   * Wire shape of a {@link TypedLiteralForm}.
   *
   * @see {@link TypedLiteralForm} for the schema that checks the `_tag` and `datatype` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Typed"
    readonly datatype: NamedNode.Encoded
  }
}

/**
 * Form of a language-tagged literal, whose datatype is rdf:langString.
 *
 * **Example** (Construct language-tagged literal form)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { LangTaggedLiteralForm, LanguageTag } from "@beep/rdf/Rdf"
 *
 * const form = Result.map(S.decodeResult(LanguageTag)("EN"), (language) => LangTaggedLiteralForm.make({ language }))
 * Result.isSuccess(form) // => true
 * ```
 *
 * @see {@link LangTaggedLiteralForm.Encoded} for the `_tag` and `language` fields
 * @category models
 */
export class LangTaggedLiteralForm extends S.Opaque<LangTaggedLiteralForm, { readonly brand: unique symbol }>()(
  S.TaggedStruct("LangTagged", {
    language: LanguageTag
  }).pipe(
    $I.annotate("LangTaggedLiteralForm", {
      description: "Form of a language-tagged literal, whose datatype is rdf:langString."
    })
  )
) {
  static readonly is = S.is(LangTaggedLiteralForm)
}

export declare namespace LangTaggedLiteralForm {
  /**
   * Wire shape of a {@link LangTaggedLiteralForm}.
   *
   * @see {@link LangTaggedLiteralForm} for the schema that checks the `_tag` and `language` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LangTagged"
    readonly language: LanguageTag.Encoded
  }
}

/**
 * The simple, typed or language-tagged form of an RDF literal.
 *
 * **Example** (Match a literal form)
 *
 * ```ts
 * import { LiteralForm, SimpleLiteralForm } from "@beep/rdf/Rdf"
 *
 * LiteralForm.match(SimpleLiteralForm.make({}), {
 *   Simple: () => "simple",
 *   Typed: () => "typed",
 *   LangTagged: () => "tagged"
 * }) // => "simple"
 * ```
 *
 * @see {@link LiteralForm.Encoded} for the input alternatives including `SimpleLiteralForm.Encoded` and `TypedLiteralForm.Encoded`
 * @category models
 */
export const LiteralForm = S.Union([SimpleLiteralForm, TypedLiteralForm, LangTaggedLiteralForm]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("LiteralForm", {
    description: "The simple, typed or language-tagged form of an RDF literal."
  })
)

export type LiteralForm = typeof LiteralForm.Type

export declare namespace LiteralForm {
  /**
   * Wire shape of a {@link LiteralForm}.
   *
   * @see {@link LiteralForm} for the schema that distinguishes the cases including `SimpleLiteralForm.Encoded` and `TypedLiteralForm.Encoded`
   * @category models
   */
  export type Encoded = SimpleLiteralForm.Encoded | TypedLiteralForm.Encoded | LangTaggedLiteralForm.Encoded
}

/**
 * A literal whose datatype and language tag name no RDF literal form.
 *
 * **Example** (Construct literal form refusal)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { LiteralFormRefused } from "@beep/rdf/Rdf"
 *
 * const error = LiteralFormRefused.make({
 *   value: "x",
 *   datatype: "http://www.w3.org/2001/XMLSchema#integer",
 *   language: O.some("en")
 * })
 * error.value // => "x"
 * ```
 *
 * @see {@link LiteralFormRefused.Encoded} for fields such as `_tag` and `value`
 * @see {@link Literal.fromParts} for the constructor that reports this error
 * @category errors
 */
export class LiteralFormRefused extends S.TaggedError<LiteralFormRefused, { readonly brand: unique symbol }>(
  $I.id("LiteralFormRefused")
)(
  "LiteralFormRefused",
  {
    value: S.String,
    datatype: S.String,
    language: S.OptionFromOptionalKey(S.String)
  },
  {
    description: "A literal whose datatype and language tag name no RDF literal form."
  }
) {}

export declare namespace LiteralFormRefused {
  /**
   * Wire shape of a {@link LiteralFormRefused}.
   *
   * @see {@link LiteralFormRefused} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LiteralFormRefused"
    readonly value: string
    readonly datatype: string
    readonly language?: string
  }
}

/**
 * Lexical form, datatype IRI and optional language tag of a literal as an RDF engine reports them.
 *
 * **Example** (Construct literal parts)
 *
 * ```ts
 * import { LiteralParts } from "@beep/rdf/Rdf"
 *
 * const parts = LiteralParts.make({ value: "1", datatype: "http://www.w3.org/2001/XMLSchema#integer" })
 * parts.value // => "1"
 * ```
 *
 * @see {@link LiteralParts.Encoded} for fields such as `value` and `datatype`
 * @see {@link Literal.fromParts} for how to build a literal from these fields
 * @category models
 */
export class LiteralParts extends S.Opaque<LiteralParts, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String,
    datatype: S.String,
    language: S.optionalKey(S.String)
  }).pipe(
    $I.annotate("LiteralParts", {
      description: "Lexical form, datatype IRI and optional language tag of a literal as an RDF engine reports them."
    })
  )
) {}

export declare namespace LiteralParts {
  /**
   * Wire shape of {@link LiteralParts}.
   *
   * @see {@link LiteralParts} for the schema that checks fields such as `value` and `datatype`
   * @category models
   */
  export interface Encoded {
    readonly value: string
    readonly datatype: string
    readonly language?: string
  }
}

const refuseParts = (parts: LiteralParts.Encoded): LiteralFormRefused =>
  LiteralFormRefused.make({
    value: parts.value,
    datatype: parts.datatype,
    language: O.fromUndefinedOr(parts.language)
  })

const decodeLanguageTagResult = S.decodeResult(LanguageTag)

const formOfParts = (parts: LiteralParts.Encoded): Result.Result<LiteralForm, LiteralFormRefused> =>
  pipe(
    O.fromUndefinedOr(parts.language),
    O.filter(Str.isNonEmpty),
    O.match({
      onNone: () =>
        Match.value(parts.datatype).pipe(
          Match.when(XSD_STRING_IRI, () => Result.succeed<LiteralForm>(SimpleLiteralForm.make({}))),
          Match.when(RDF_LANG_STRING_IRI, () => Result.fail(refuseParts(parts))),
          Match.orElse((datatype) =>
            pipe(
              NamedNode.decodeUnknownResult({ termType: "NamedNode", value: datatype }),
              Result.map((node): LiteralForm => TypedLiteralForm.make({ datatype: node })),
              Result.mapError(() => refuseParts(parts))
            )
          )
        ),
      onSome: (language) =>
        parts.datatype === RDF_LANG_STRING_IRI
          ? pipe(
              decodeLanguageTagResult(language),
              Result.map((tag): LiteralForm => LangTaggedLiteralForm.make({ language: tag })),
              Result.mapError(() => refuseParts(parts))
            )
          : Result.fail(refuseParts(parts))
    })
  )

const noLanguage = constant(O.none<LanguageTag>())

/**
 * RDF literal value aligned with RDF/JS, with a simple, typed or language-tagged form.
 *
 * **Details**
 *
 * A simple literal has datatype `xsd:string`, a typed literal names any other
 * datatype except `rdf:langString`, and a language-tagged literal has datatype
 * `rdf:langString`. `Literal.datatypeOf` and `Literal.languageOf` derive the
 * RDF/JS accessors, and `Literal.fromParts` normalizes engine output.
 *
 * **Example** (Construct a language-tagged RDF literal)
 *
 * ```ts
 * import { Literal } from "@beep/rdf/Rdf"
 *
 * const literal = Literal.langTagged("Alice", "en")
 * literal.value // => "Alice"
 * ```
 *
 * @see {@link Literal.Encoded} for fields such as `termType` and `value`
 * @see {@link Literal.languageOf} for how to read the language
 * @see {@link Literal.datatypeOf} for how to read the datatype
 * @see {@link LiteralFormRefused} for invalid combinations of language and datatype
 * @see {@link Literal.fromParts} for how to construct a literal from separate fields
 * @see {@link LiteralParts} for the fields supplied to the constructor
 * @see {@link LiteralForm} for the allowed combinations of datatype and language
 * @category models
 */
export class Literal extends S.Opaque<Literal, { readonly brand: unique symbol }>()(
  S.Struct({
    termType: S.tag("Literal"),
    value: S.String,
    form: LiteralForm
  }).pipe(
    $I.annotate("Literal", {
      description: "RDF literal value aligned with RDF/JS, with a simple, typed or language-tagged form.",
      semanticSchemaMetadata: literalMetadata
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(Literal)
  static readonly is = S.is(Literal)

  /**
   * Normalize engine-shaped literal parts into a validated {@link Literal}.
   *
   * **Example** (Normalize literal parts)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Literal } from "@beep/rdf/Rdf"
   *
   * const result = Literal.fromParts({ value: "42", datatype: "http://www.w3.org/2001/XMLSchema#integer" })
   * Result.isSuccess(result) // => true
   * ```
   *
   * @category constructors
   */
  static readonly fromParts = (parts: LiteralParts.Encoded): Result.Result<Literal, LiteralFormRefused> =>
    Result.map(formOfParts(parts), (form) => Literal.make({ termType: "Literal", value: parts.value, form }))

  /**
   * Build a typed RDF literal from its lexical value and datatype IRI.
   *
   * **Gotchas**
   *
   * Throws when `datatype` is not a valid IRI or is `rdf:langString`.
   *
   * @category constructors
   */
  static readonly typed: {
    /**
     * Data-last: datatype IRI first, returning a constructor over a lexical value.
     *
     * **Example** (Build a typed literal in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Literal } from "@beep/rdf/Rdf"
     *
     * pipe("42", Literal.typed("http://www.w3.org/2001/XMLSchema#integer")).value // => "42"
     * ```
     */
    (datatype: string): (value: string) => Literal
    /**
     * Data-first: lexical value and datatype IRI in one call.
     *
     * **Example** (Build a typed literal directly)
     *
     * ```ts
     * import { Literal } from "@beep/rdf/Rdf"
     *
     * Literal.typed("42", "http://www.w3.org/2001/XMLSchema#integer").value // => "42"
     * ```
     */
    (value: string, datatype: string): Literal
  } = dual(2, (value: string, datatype: string): Literal =>
    pipe(Literal.fromParts({ value, datatype }), Result.getOrThrowWith(identity))
  )

  /**
   * Build a language-tagged RDF literal from its lexical value and language tag.
   *
   * **Gotchas**
   *
   * Throws when `language` is not a valid RDF language tag.
   *
   * @category constructors
   */
  static readonly langTagged: {
    /**
     * Data-last: language tag first, returning a constructor over a lexical value.
     *
     * **Example** (Build a language-tagged literal in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Literal } from "@beep/rdf/Rdf"
     *
     * pipe("Alice", Literal.langTagged("en")).value // => "Alice"
     * ```
     */
    (language: string): (value: string) => Literal
    /**
     * Data-first: lexical value and language tag in one call.
     *
     * **Example** (Build a language-tagged literal directly)
     *
     * ```ts
     * import { Literal } from "@beep/rdf/Rdf"
     *
     * Literal.langTagged("Alice", "en").value // => "Alice"
     * ```
     */
    (value: string, language: string): Literal
  } = dual(2, (value: string, language: string): Literal =>
    pipe(Literal.fromParts({ value, datatype: RDF_LANG_STRING_IRI, language }), Result.getOrThrowWith(identity))
  )

  /**
   * Derive the RDF/JS datatype {@link NamedNode} of a literal.
   *
   * **Example** (Read a simple literal's datatype)
   *
   * ```ts
   * import { Literal, makeLiteral } from "@beep/rdf/Rdf"
   *
   * Literal.datatypeOf(makeLiteral("hello")).value // => "http://www.w3.org/2001/XMLSchema#string"
   * ```
   *
   * @category getters
   */
  static readonly datatypeOf = (literal: Literal): NamedNode =>
    LiteralForm.match(literal.form, {
      Simple: () => NamedNode.make({ termType: "NamedNode", value: IRI.make(XSD_STRING_IRI) }),
      Typed: (form) => form.datatype,
      LangTagged: () => NamedNode.make({ termType: "NamedNode", value: IRI.make(RDF_LANG_STRING_IRI) })
    })

  /**
   * Read the optional {@link LanguageTag} of a literal.
   *
   * **Example** (Read a language tag)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Literal } from "@beep/rdf/Rdf"
   *
   * O.getOrThrow(Literal.languageOf(Literal.langTagged("hello", "EN"))) // => "en"
   * ```
   *
   * @category getters
   */
  static readonly languageOf = (literal: Literal): O.Option<LanguageTag> =>
    LiteralForm.match(literal.form, {
      Simple: noLanguage,
      Typed: noLanguage,
      LangTagged: (form) => O.some(form.language)
    })
}

export declare namespace Literal {
  /**
   * Wire shape of a {@link Literal}.
   *
   * @see {@link Literal} for the schema that checks fields such as `termType` and `value`
   * @category models
   */
  export interface Encoded {
    readonly termType: "Literal"
    readonly value: string
    readonly form: LiteralForm.Encoded
  }
}

/**
 * RDF default graph term aligned with RDF/JS.
 *
 * **Example** (Decode default graph)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { DefaultGraph } from "@beep/rdf/Rdf"
 *
 * const graph = S.decodeResult(DefaultGraph)({
 *   termType: "DefaultGraph",
 *   value: ""
 * })
 * Result.isSuccess(graph) // => true
 * ```
 *
 * @see {@link DefaultGraph.Encoded} for the `termType` and `value` fields
 * @category models
 */
export class DefaultGraph extends S.Opaque<DefaultGraph, { readonly brand: unique symbol }>()(
  S.Struct({
    termType: S.tag("DefaultGraph"),
    value: S.tag("")
  }).pipe(
    $I.annotate("DefaultGraph", {
      description: "RDF default graph term aligned with RDF/JS.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "RdfConstruct",
        canonicalName: "DefaultGraph",
        overview: "Default graph term aligned with the RDF/JS data-model surface.",
        status: "Stable",
        specifications: [
          {
            name: "RDF/JS Data Model",
            section: "DefaultGraph",
            disposition: "Normative"
          }
        ],
        equivalenceBasis: "Exact empty-string value equality."
      })
    })
  )
) {}

export declare namespace DefaultGraph {
  /**
   * Wire shape of a {@link DefaultGraph}.
   *
   * @see {@link DefaultGraph} for the schema that checks the `termType` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly termType: "DefaultGraph"
    readonly value: ""
  }
}

/**
 * RDF term union aligned with RDF/JS.
 *
 * **Example** (Decode term union)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { Term } from "@beep/rdf/Rdf"
 *
 * const term = S.decodeResult(Term)({
 *   termType: "NamedNode",
 *   value: "https://example.org/person/alice"
 * })
 * Result.isSuccess(term) // => true
 * ```
 *
 * @see {@link Term.Encoded} for the input alternatives including `NamedNode.Encoded` and `BlankNode.Encoded`
 * @category models
 */
export const Term = S.Union([NamedNode, BlankNode, Literal, DefaultGraph]).pipe(
  S.toTaggedUnion("termType"),
  $I.annotate("Term", {
    description: "RDF term union aligned with RDF/JS.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "RdfConstruct",
      canonicalName: "Term",
      overview: "RDF term union aligned with the RDF/JS data-model surface.",
      status: "Stable",
      specifications: [
        {
          name: "RDF/JS Data Model",
          section: "Term",
          disposition: "Normative"
        }
      ],
      equivalenceBasis: "Term-type aware serialized equality.",
      canonicalizationRequired: true,
      representations: [{ kind: "RDF/JS" }, { kind: "JSON-LD" }]
    })
  })
)

export type Term = typeof Term.Type

export declare namespace Term {
  /**
   * Wire shape of a {@link Term}.
   *
   * @see {@link Term} for the schema that distinguishes the cases including `NamedNode.Encoded` and `BlankNode.Encoded`
   * @category models
   */
  export type Encoded = NamedNode.Encoded | BlankNode.Encoded | Literal.Encoded | DefaultGraph.Encoded
}

/**
 * RDF subject term union.
 *
 * **Example** (Decode subject term)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { Subject } from "@beep/rdf/Rdf"
 *
 * const subject = S.decodeResult(Subject)({
 *   termType: "BlankNode",
 *   value: "subject0"
 * })
 * Result.isSuccess(subject) // => true
 * ```
 *
 * @see {@link Subject.Encoded} for the input alternatives `NamedNode.Encoded` and `BlankNode.Encoded`
 * @category models
 */
export const Subject = S.Union([NamedNode, BlankNode]).pipe(
  S.toTaggedUnion("termType"),
  $I.annotate("Subject", { description: "RDF subject term union." })
)

export type Subject = typeof Subject.Type

export declare namespace Subject {
  /**
   * Wire shape of a {@link Subject}.
   *
   * @see {@link Subject} for the schema that distinguishes the cases `NamedNode.Encoded` and `BlankNode.Encoded`
   * @category models
   */
  export type Encoded = NamedNode.Encoded | BlankNode.Encoded
}

/**
 * RDF object term union.
 *
 * **Example** (Decode object term)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { ObjectTerm, makeLiteral } from "@beep/rdf/Rdf"
 *
 * Result.isSuccess(S.decodeResult(ObjectTerm)(makeLiteral("Alice"))) // => true
 * ```
 *
 * @see {@link ObjectTerm.Encoded} for the input alternatives including `NamedNode.Encoded` and `BlankNode.Encoded`
 * @category models
 */
export const ObjectTerm = S.Union([NamedNode, BlankNode, Literal]).pipe(
  S.toTaggedUnion("termType"),
  $I.annotate("ObjectTerm", {
    description: "RDF object term union."
  })
)

export type ObjectTerm = typeof ObjectTerm.Type

export declare namespace ObjectTerm {
  /**
   * Wire shape of an {@link ObjectTerm}.
   *
   * @see {@link ObjectTerm} for the schema that distinguishes the cases including `NamedNode.Encoded` and `BlankNode.Encoded`
   * @category models
   */
  export type Encoded = NamedNode.Encoded | BlankNode.Encoded | Literal.Encoded
}

/**
 * RDF graph term union.
 *
 * **Example** (Decode graph term)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { GraphTerm } from "@beep/rdf/Rdf"
 *
 * const graph = S.decodeResult(GraphTerm)({
 *   termType: "DefaultGraph",
 *   value: ""
 * })
 * Result.isSuccess(graph) // => true
 * ```
 *
 * @see {@link GraphTerm.Encoded} for the input alternatives including `NamedNode.Encoded` and `BlankNode.Encoded`
 * @category models
 */
export const GraphTerm = S.Union([NamedNode, BlankNode, DefaultGraph]).pipe(
  S.toTaggedUnion("termType"),
  $I.annotate("GraphTerm", {
    description: "RDF graph term union."
  })
)

export type GraphTerm = typeof GraphTerm.Type

export declare namespace GraphTerm {
  /**
   * Wire shape of a {@link GraphTerm}.
   *
   * @see {@link GraphTerm} for the schema that distinguishes the cases including `NamedNode.Encoded` and `BlankNode.Encoded`
   * @category models
   */
  export type Encoded = NamedNode.Encoded | BlankNode.Encoded | DefaultGraph.Encoded
}

/**
 * RDF quad value aligned with RDF/JS.
 *
 * **Example** (Build an RDF quad)
 *
 * ```ts
 * import { makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
 *
 * const quad = makeQuad(
 *   makeNamedNode("https://example.org/person/alice"),
 *   makeNamedNode("https://schema.org/name"),
 *   makeLiteral("Alice")
 * )
 * quad.predicate.value // => "https://schema.org/name"
 * ```
 *
 * @see {@link Quad.Encoded} for fields such as `subject` and `predicate`
 * @category models
 */
export class Quad extends S.Opaque<Quad, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: Subject,
    predicate: NamedNode,
    object: ObjectTerm,
    graph: GraphTerm
  }).pipe(
    $I.annotate("Quad", {
      description: "RDF quad value aligned with RDF/JS.",
      semanticSchemaMetadata: quadMetadata
    })
  )
) {}

export declare namespace Quad {
  /**
   * Wire shape of a {@link Quad}.
   *
   * @see {@link Quad} for the schema that checks fields such as `subject` and `predicate`
   * @category models
   */
  export interface Encoded {
    readonly subject: Subject.Encoded
    readonly predicate: NamedNode.Encoded
    readonly object: ObjectTerm.Encoded
    readonly graph: GraphTerm.Encoded
  }
}

const byEncodedQuadLine: Order.Order<Quad.Encoded> = Order.mapInput(Order.String, (quad) => serializeQuadShape(quad))

const QuadSet = Quad.pipe(
  S.toEncoded,
  S.Array,
  S.decodeTo(
    S.HashSet(Quad),
    SchemaTransformation.transform({
      decode: HashSet.fromIterable,
      encode: (quads: HashSet.HashSet<Quad.Encoded>): ReadonlyArray<Quad.Encoded> =>
        quads.pipe(A.fromIterable, A.sort(byEncodedQuadLine))
    })
  )
)

/**
 * Set of RDF quads whose encoded form is sorted by canonical N-Quads line.
 *
 * **Details**
 *
 * The decoded quads are a `HashSet`, so `Equal` on datasets is labelled-set
 * equality. The encoded quads are deduplicated and sorted by each quad's
 * canonical N-Quads line, so one quad set has one wire form.
 *
 * **Example** (Build dataset from quads)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import { makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
 *
 * const quad = makeQuad(
 *   makeNamedNode("https://example.org/person/alice"),
 *   makeNamedNode("https://schema.org/name"),
 *   makeLiteral("Alice")
 * )
 * const dataset = makeDataset([quad, quad])
 * HashSet.size(dataset.quads) // => 1
 * ```
 *
 * @see {@link Dataset.Encoded} for the `quads` field
 * @category models
 */
export class Dataset extends S.Opaque<Dataset, { readonly brand: unique symbol }>()(
  S.Struct({
    quads: QuadSet
  }).pipe(
    $I.annotate("Dataset", {
      description: "Set of RDF quads whose encoded form is sorted by canonical N-Quads line.",
      semanticSchemaMetadata: datasetMetadata
    })
  )
) {
  static readonly is = S.is(Dataset)
}

export declare namespace Dataset {
  /**
   * Wire shape of a {@link Dataset}.
   *
   * @see {@link Dataset} for the schema that checks the `quads` field
   * @category models
   */
  export interface Encoded {
    readonly quads: ReadonlyArray<Quad.Encoded>
  }
}

/**
 * Prefix-to-namespace binding for RDF compaction and expansion.
 *
 * **Example** (Decode namespace binding)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { NamespaceBinding } from "@beep/rdf/Rdf"
 *
 * const binding = S.decodeResult(NamespaceBinding)({
 *   prefix: "schema",
 *   namespace: "https://schema.org/"
 * })
 * Result.isSuccess(binding) // => true
 * ```
 *
 * @see {@link NamespaceBinding.Encoded} for the `prefix` and `namespace` fields
 * @category models
 */
export class NamespaceBinding extends S.Opaque<NamespaceBinding, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: PrefixLabel,
    namespace: IRI
  }).pipe(
    $I.annotate("NamespaceBinding", {
      description: "Prefix-to-namespace binding for RDF compaction and expansion.",
      semanticSchemaMetadata: namespaceBindingMetadata
    })
  )
) {}

export declare namespace NamespaceBinding {
  /**
   * Wire shape of a {@link NamespaceBinding}.
   *
   * @see {@link NamespaceBinding} for the schema that checks the `prefix` and `namespace` fields
   * @category models
   */
  export interface Encoded {
    readonly prefix: PrefixLabel.Encoded
    readonly namespace: IRI.Encoded
  }
}

/**
 * Prefix map keyed by RDF prefix labels.
 *
 * **Example** (Decode prefix map)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { PrefixMap } from "@beep/rdf/Rdf"
 *
 * const prefixes = S.decodeResult(PrefixMap)({
 *   schema: "https://schema.org/"
 * })
 * Result.isSuccess(prefixes) // => true
 * ```
 *
 * @see {@link PrefixMap.Encoded} for the IRIs indexed by prefix
 * @category models
 */
export const PrefixMap = S.Record(S.String, IRI).pipe(
  S.check(PrefixMapKeyChecks),
  S.decodeTo(S.Record(PrefixLabel, IRI)),
  $I.annotate("PrefixMap", {
    description: "Prefix map keyed by RDF prefix labels.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "RdfConstruct",
      canonicalName: "PrefixMap",
      overview: "Prefix-to-namespace bindings used for RDF compaction and expansion.",
      status: "Stable",
      specifications: [
        {
          name: "RDF 1.1 Concepts",
          section: "6",
          disposition: "Informative"
        }
      ],
      equivalenceBasis: "Prefix and namespace string equality."
    })
  })
)

export type PrefixMap = typeof PrefixMap.Type

export declare namespace PrefixMap {
  /**
   * Wire shape of a {@link PrefixMap}.
   *
   * @see {@link PrefixMap} for the schema that checks the IRIs indexed by prefix
   * @category models
   */
  export type Encoded = R.ReadonlyRecord<string, IRI.Encoded>
}

/**
 * Build a prefix map from namespaces of the identity registry.
 *
 * **When to use**
 *
 * Use to give a serializer the prefixes it may print, so every prefix label
 * and namespace IRI comes from the one registry instead of a local literal.
 *
 * **Example** (Build a prefix map from registry namespaces)
 *
 * ```ts
 * import * as R from "effect/Record"
 * import { prefixMapFromRegistry } from "@beep/rdf/Rdf"
 *
 * const prefixes = prefixMapFromRegistry(["rdf", "xsd"])
 * R.values(prefixes) // => ["http://www.w3.org/1999/02/22-rdf-syntax-ns#", "http://www.w3.org/2001/XMLSchema#"]
 * ```
 *
 * @category constructors
 */
export const prefixMapFromRegistry = (prefixes: ReadonlyArray<RegistryPrefix>): PrefixMap =>
  R.fromEntries(A.map(prefixes, (prefix) => [PrefixLabel.make(prefix), IRI.make(namespace(prefix).iri)] as const))

/**
 * Build a named node from an IRI string.
 *
 * **Example** (Create named node)
 *
 * ```ts
 * import { makeNamedNode } from "@beep/rdf/Rdf"
 *
 * const node = makeNamedNode("https://schema.org/Person")
 * node.termType // => "NamedNode"
 * node.value // => "https://schema.org/Person"
 * ```
 *
 * @category constructors
 */
export const makeNamedNode = (value: string): NamedNode =>
  pipe(
    NamedNode.decodeUnknownResult({
      termType: "NamedNode",
      value
    }),
    Result.getOrThrowWith(identity)
  )

/**
 * Build a blank node from a non-empty label.
 *
 * **Example** (Create blank node)
 *
 * ```ts
 * import { makeBlankNode } from "@beep/rdf/Rdf"
 *
 * const node = makeBlankNode("b0")
 * node.termType // => "BlankNode"
 * node.value // => "b0"
 * ```
 *
 * @category constructors
 */
export const makeBlankNode = (value: string): BlankNode =>
  BlankNode.make({
    termType: "BlankNode",
    value: pipe(S.decodeResult(BlankNodeLabel)(value), Result.getOrThrowWith(identity))
  })

/**
 * Build a simple RDF literal, whose datatype is `xsd:string`.
 *
 * **Details**
 *
 * Typed literals use `Literal.typed` and language-tagged literals use
 * `Literal.langTagged`.
 *
 * **Example** (Create simple RDF literal)
 *
 * ```ts
 * import { makeLiteral } from "@beep/rdf/Rdf"
 *
 * const lit = makeLiteral("hello")
 * lit.value // => "hello"
 * ```
 *
 * @category constructors
 */
export const makeLiteral = (value: string): Literal =>
  Literal.make({ termType: "Literal", value, form: SimpleLiteralForm.make({}) })

/**
 * Object and optional graph settings for makeQuad.
 *
 * **Example** (Construct quad options)
 *
 * ```ts
 * import { MakeQuadOptions, makeNamedNode } from "@beep/rdf/Rdf"
 *
 * const options = MakeQuadOptions.make({ object: makeNamedNode("https://example.org/object") })
 * options.object.termType // => "NamedNode"
 * ```
 *
 * @see {@link MakeQuadOptions.Encoded} for the `object` and `graph` fields
 * @see {@link MakeQuadOptionsInput} for the inputs before the options are decoded
 * @see {@link makeQuad} for how to construct a quad with these options
 * @category models
 */
export class MakeQuadOptions extends S.Opaque<MakeQuadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    object: ObjectTerm,
    graph: GraphTerm.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("MakeQuadOptions", {
      description: "Object and optional graph settings for makeQuad."
    })
  )
) {}

export declare namespace MakeQuadOptions {
  /**
   * Wire shape of {@link MakeQuadOptions}.
   *
   * @see {@link MakeQuadOptions} for the schema that checks the `object` and `graph` fields
   * @category models
   */
  export interface Encoded {
    readonly object: ObjectTerm.Encoded
    readonly graph?: GraphTerm.Encoded
  }
}

/**
 * In-memory object and optional graph input accepted by makeQuad.
 *
 * **Example** (Type quad options input)
 *
 * ```ts
 * import { MakeQuadOptionsInput, makeNamedNode } from "@beep/rdf/Rdf"
 *
 * const options = MakeQuadOptionsInput.make({
 *   object: makeNamedNode("https://example.org/object")
 * })
 * options.object.termType // => "NamedNode"
 * ```
 *
 * @see {@link MakeQuadOptionsInput.Encoded} for the `object` and `graph` fields
 * @see {@link MakeQuadOptions} for the decoded options
 * @see {@link makeQuad} for how a caller supplies the options
 * @category models
 */
export class MakeQuadOptionsInput extends S.Opaque<MakeQuadOptionsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    object: ObjectTerm,
    graph: GraphTerm.pipe(S.optionalKey)
  }).pipe(
    $I.annotate("MakeQuadOptionsInput", {
      description: "In-memory object and optional graph input accepted by makeQuad."
    })
  )
) {}

export declare namespace MakeQuadOptionsInput {
  /**
   * Wire shape of {@link MakeQuadOptionsInput}.
   *
   * @see {@link MakeQuadOptionsInput} for the schema that checks the `object` and `graph` fields
   * @category models
   */
  export interface Encoded {
    readonly object: ObjectTerm.Encoded
    readonly graph?: GraphTerm.Encoded
  }
}

const isMakeQuadOptions = (input: ObjectTerm | MakeQuadOptionsInput): input is MakeQuadOptionsInput =>
  P.hasProperty(input, "object")

const makeDefaultGraph = (): DefaultGraph =>
  DefaultGraph.make({
    termType: "DefaultGraph",
    value: ""
  })

/**
 * Build an RDF quad.
 *
 * @category constructors
 */
export const makeQuad: {
  /**
   * Data-first: build a default-graph quad from subject, predicate, and object.
   *
   * **Example** (Create a default-graph quad)
   *
   * ```ts
   * import { makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
   *
   * const quad = makeQuad(
   *   makeNamedNode("https://example.org/alice"),
   *   makeNamedNode("https://schema.org/name"),
   *   makeLiteral("Alice")
   * )
   * quad.subject.value // => "https://example.org/alice"
   * ```
   */
  (subject: Subject, predicate: NamedNode, object: ObjectTerm): Quad
  /**
   * Data-first: build a quad from subject, predicate, and object/graph options.
   *
   * **Example** (Create a named-graph quad)
   *
   * ```ts
   * import { MakeQuadOptionsInput, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
   *
   * const quad = makeQuad(
   *   makeNamedNode("https://example.org/alice"),
   *   makeNamedNode("https://schema.org/name"),
   *   MakeQuadOptionsInput.make({
   *     object: makeLiteral("Alice"),
   *     graph: makeNamedNode("https://example.org/graph/1")
   *   })
   * )
   * quad.graph.termType // => "NamedNode"
   * ```
   */
  (subject: Subject, predicate: NamedNode, options: MakeQuadOptionsInput): Quad
  /**
   * Data-last: predicate and object first, returning a builder over a subject.
   *
   * **Example** (Create a default-graph quad in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
   *
   * const quad = pipe(
   *   makeNamedNode("https://example.org/alice"),
   *   makeQuad(makeNamedNode("https://schema.org/name"), makeLiteral("Alice"))
   * )
   * quad.predicate.value // => "https://schema.org/name"
   * ```
   */
  (predicate: NamedNode, object: ObjectTerm): (subject: Subject) => Quad
  /**
   * Data-last: predicate and object/graph options first, returning a builder over a subject.
   *
   * **Example** (Create a named-graph quad in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { MakeQuadOptionsInput, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
   *
   * const quad = pipe(
   *   makeNamedNode("https://example.org/alice"),
   *   makeQuad(
   *     makeNamedNode("https://schema.org/name"),
   *     MakeQuadOptionsInput.make({
   *       object: makeLiteral("Alice"),
   *       graph: makeNamedNode("https://example.org/graph/1")
   *     })
   *   )
   * )
   * quad.graph.termType // => "NamedNode"
   * ```
   */
  (predicate: NamedNode, options: MakeQuadOptionsInput): (subject: Subject) => Quad
} = dual(3, (subject: Subject, predicate: NamedNode, objectOrOptions: ObjectTerm | MakeQuadOptionsInput): Quad =>
  isMakeQuadOptions(objectOrOptions)
    ? O.match(O.fromUndefinedOr(objectOrOptions.graph), {
        onNone: () =>
          Quad.make({
            subject,
            predicate,
            object: objectOrOptions.object,
            graph: makeDefaultGraph()
          }),
        onSome: (graph) =>
          Quad.make({
            subject,
            predicate,
            object: objectOrOptions.object,
            graph
          })
      })
    : Quad.make({
        subject,
        predicate,
        object: objectOrOptions,
        graph: makeDefaultGraph()
      })
)

/**
 * Build a dataset from quads.
 *
 * **Example** (Create dataset from quads)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import { makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
 *
 * const quad = makeQuad(
 *   makeNamedNode("https://example.org/alice"),
 *   makeNamedNode("https://schema.org/name"),
 *   makeLiteral("Alice")
 * )
 * const dataset = makeDataset([quad])
 * HashSet.size(dataset.quads) // => 1
 * ```
 *
 * @category constructors
 */
export const makeDataset = (quads: Iterable<Quad>): Dataset => Dataset.make({ quads: HashSet.fromIterable(quads) })

const toUchar = (code: number): string => `\\u${pipe(code.toString(16), toAsciiUpperHex, Str.padStart(4, "0"))}`

const escapeLiteralLexical: (value: string) => string = replaceAllWith(/[\u0000-\u001F\u007F"\\]/g, (ch) =>
  Match.value(ch).pipe(
    Match.when("\b", () => "\\b"),
    Match.when("\t", () => "\\t"),
    Match.when("\n", () => "\\n"),
    Match.when("\f", () => "\\f"),
    Match.when("\r", () => "\\r"),
    Match.when('"', () => '\\"'),
    Match.when("\\", () => "\\\\"),
    Match.orElse((other) => O.match(Str.charCodeAt(0)(other), { onNone: () => other, onSome: toUchar }))
  )
)

const toBlankNodeEscape = (ch: string): string =>
  O.match(Str.codePointAt(0)(ch), {
    onNone: () => ch,
    onSome: (code) => `_u${pipe(code.toString(16), toAsciiUpperHex, Str.padStart(4, "0"))}`
  })

const encodeBlankNodeLabel: (value: string) => string = replaceAllWith(/[^A-Za-z0-9]/g, toBlankNodeEscape)

const serializeLiteralShape = (literal: Literal.Encoded): string =>
  Match.value(literal.form).pipe(
    Match.discriminatorsExhaustive("_tag")({
      Simple: () => `"${escapeLiteralLexical(literal.value)}"`,
      Typed: (form) => `"${escapeLiteralLexical(literal.value)}"^^<${form.datatype.value}>`,
      LangTagged: (form) => `"${escapeLiteralLexical(literal.value)}"@${form.language}`
    })
  )

const serializeTermShape = (term: Term.Encoded): string =>
  Match.value(term).pipe(
    Match.discriminatorsExhaustive("termType")({
      NamedNode: (node) => `<${node.value}>`,
      BlankNode: (node) => `_:${encodeBlankNodeLabel(node.value)}`,
      Literal: serializeLiteralShape,
      DefaultGraph: () => ""
    })
  )

const serializeQuadShape = (quad: Quad.Encoded): string =>
  pipe(
    [
      serializeTermShape(quad.subject),
      serializeTermShape(quad.predicate),
      serializeTermShape(quad.object),
      serializeTermShape(quad.graph)
    ],
    A.filter(Str.isNonEmpty),
    A.join(" "),
    (line) => `${line} .`
  )

/**
 * Serialize an RDF term in canonical N-Triples form.
 *
 * **Details**
 *
 * Literals use the RDFC-1.0 escape table: `ECHAR` for backspace, tab, line
 * feed, form feed, carriage return, quote and backslash, and `\uXXXX` for the
 * other control characters and DEL. A simple literal prints without
 * `^^<xsd:string>`, a language tag prints lowercase, and the default graph
 * prints as the empty string. Blank-node labels outside `[A-Za-z0-9]` are
 * re-encoded into a grammar-safe form.
 *
 * **Example** (Serialize named node term)
 *
 * ```ts
 * import { makeLiteral, makeNamedNode, serializeTerm } from "@beep/rdf/Rdf"
 *
 * serializeTerm(makeNamedNode("https://example.org/x")) // => "<https://example.org/x>"
 * serializeTerm(makeLiteral("a\tb")) // => "\"a\\tb\""
 * ```
 *
 * @category formatting
 */
export const serializeTerm = (term: Term): string => serializeTermShape(term)

/**
 * Serialize an RDF quad as one canonical N-Quads line without its newline.
 *
 * **Details**
 *
 * The default graph is omitted, so a default-graph quad prints as an
 * N-Triples statement.
 *
 * **Example** (Serialize RDF quad)
 *
 * ```ts
 * import { makeLiteral, makeNamedNode, makeQuad, serializeQuad } from "@beep/rdf/Rdf"
 *
 * const quad = makeQuad(
 *   makeNamedNode("https://example.org/alice"),
 *   makeNamedNode("https://schema.org/name"),
 *   makeLiteral("Alice")
 * )
 * serializeQuad(quad) // => "<https://example.org/alice> <https://schema.org/name> \"Alice\" ."
 * ```
 *
 * @category formatting
 */
export const serializeQuad = (quad: Quad): string => serializeQuadShape(quad)
