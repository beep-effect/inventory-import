/**
 * The public fields of a vocabulary snapshot. Term identifiers include their namespace and stay stable
 * across views. Edges retain the predicate that gives their direction meaning.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * The vocabulary category used in the tree and term details.
 *
 * **Details**
 *
 * The decoded kind.
 *
 * @see {@link TermKind.Encoded} for the input alternatives including `"Class"` and `"ObjectProperty"`
 * @category models
 */
export const TermKind = LiteralKit(["Class", "ObjectProperty", "DatatypeProperty", "Scheme", "Concept"]).pipe(
  $I.annotate("TermKind", { description: "The vocabulary category used in the tree and term details." })
)
export type TermKind = typeof TermKind.Type
export declare namespace TermKind {
  /**
   * The kind in the static index.
   *
   * @see {@link TermKind} for the schema that checks the `"Class" | "ObjectProperty" | "DatatypeProperty" | "Scheme" | "Concept"` input
   * @category models
   */
  export type Encoded = "Class" | "ObjectProperty" | "DatatypeProperty" | "Scheme" | "Concept"
}

/**
 * The directed predicate of an asserted vocabulary statement.
 *
 * **Details**
 *
 * The decoded kind.
 *
 * @see {@link RelationKind.Encoded} for the input alternatives including `"Parent"` and `"Domain"`
 * @category models
 */
export const RelationKind = LiteralKit([
  "Parent",
  "Domain",
  "Range",
  "ValueScheme",
  "InScheme",
  "InstanceOf",
  "SubPropertyOf",
  "Datatype"
]).pipe($I.annotate("RelationKind", { description: "The directed predicate of an asserted vocabulary statement." }))
export type RelationKind = typeof RelationKind.Type
export declare namespace RelationKind {
  /**
   * The kind in the static index.
   *
   * @see {@link RelationKind} for the schema that distinguishes the cases including `"Parent"` and `"Domain"`
   * @category models
   */
  export type Encoded =
    | "Parent"
    | "Domain"
    | "Range"
    | "ValueScheme"
    | "InScheme"
    | "InstanceOf"
    | "SubPropertyOf"
    | "Datatype"
}

const target = S.NonEmptyString.pipe(
  S.annotateKey({ description: "The target term identifier or qualified datatype." })
)

/**
 * A directed statement from the current term to another identifier.
 *
 * @see {@link Relation.Encoded} for the relation kind and target fields
 * @category models
 */
export const Relation = RelationKind.toTaggedUnion("kind")({
  Parent: { target },
  Domain: { target },
  Range: { target },
  ValueScheme: { target },
  InScheme: { target },
  InstanceOf: { target },
  SubPropertyOf: { target },
  Datatype: { target }
}).pipe($I.annotate("Relation", { description: "A directed statement from the current term to another identifier." }))
export type Relation = typeof Relation.Type
export declare namespace Relation {
  /**
   * Relation in the generated index.
   *
   * @see {@link Relation} for the schema that checks the relation kind and target fields
   * @category models
   */
  export type Encoded<K extends RelationKind = RelationKind> = {
    readonly [P in K]: { readonly kind: P; readonly target: string }
  }[K]
}

const edge = Relation.cases
const identity = {
  id: S.NonEmptyString.pipe(S.annotateKey({ description: "A qualified identifier used in term links." })),
  key: S.NonEmptyString.pipe(S.annotateKey({ description: "The canonical key or controlled-value notation." })),
  iri: S.NonEmptyString.pipe(S.annotateKey({ description: "The full source IRI." }))
}
const words = {
  label: S.NonEmptyString.pipe(S.annotateKey({ description: "The English preferred label or external name." })),
  aliases: S.Array(S.NonEmptyString.annotateKey({ description: "One alternate name for the term." })).pipe(
    S.annotateKey({ description: "Other names recorded for the term." })
  ),
  definition: S.String.pipe(
    S.annotateKey({ description: "The ratified definition, empty when the external source supplies none." })
  )
}

const propertyStatements = S.makeFilter(
  (term: { readonly id: string; readonly relations: ReadonlyArray<Relation> }) => {
    if (!Str.startsWith(term.id, "inv:")) return A.isReadonlyArrayEmpty(term.relations)
    const kinds = A.map(term.relations, (relation) => relation.kind)
    return (
      A.dedupe(kinds).length === kinds.length &&
      A.filter(kinds, (kind) => kind === "Range" || kind === "ValueScheme" || kind === "Datatype").length ===
        (term.id === "inv:reportedIn" ? 0 : 1)
    )
  },
  {
    title: "Property statements",
    description:
      "A local property has one range (reportedIn deliberately leaves its target untyped) and at most one domain and superproperty. External properties have no outgoing statements."
  }
)

const termCase = <K extends TermKind, T extends S.Top>({
  kind,
  relations
}: {
  readonly kind: K
  readonly relations: T
}) =>
  S.Struct({
    ...identity,
    kind: S.tag(kind),
    ...words,
    relations: relations.annotateKey({ description: "The outgoing statements in the public projection." })
  })

/**
 * A public vocabulary term whose kind determines its outgoing statements.
 *
 * @see {@link Term.Encoded} for the input alternatives including `Class` and `ObjectProperty`
 * @see {@link Relation} for the statements returned by `outgoing`
 * @category models
 */
export const Term = S.Union([
  termCase({ kind: "Class", relations: S.Array(edge.Parent) }),
  termCase({
    kind: "ObjectProperty",
    relations: S.Array(S.Union([edge.Domain, edge.SubPropertyOf, edge.Range, edge.ValueScheme]))
  }).check(propertyStatements),
  termCase({
    kind: "DatatypeProperty",
    relations: S.Array(S.Union([edge.Domain, edge.SubPropertyOf, edge.Datatype]))
  }).check(propertyStatements),
  termCase({ kind: "Scheme", relations: S.Tuple([]) }),
  termCase({
    kind: "Concept",
    relations: S.Union([
      S.Tuple([edge.InScheme]),
      S.Tuple([edge.InScheme, edge.InstanceOf]),
      S.Tuple([edge.InstanceOf, edge.InScheme])
    ])
  })
]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Term", { description: "A public vocabulary term whose kind determines its outgoing statements." }),
  withStatics((Cases) => {
    type Cases = typeof Cases.Type
    return {
      outgoing: (term: Cases): ReadonlyArray<Relation> => term.relations,
      namespace: (term: Cases): string => A.headNonEmpty(Str.split(term.id, ":")),
      isLocal: (term: Cases): boolean => Str.startsWith(term.id, "inv:")
    }
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type Term = typeof Term.Type
export declare namespace Term {
  interface Fields {
    readonly id: string
    readonly key: string
    readonly iri: string
    readonly label: string
    readonly aliases: ReadonlyArray<string>
    readonly definition: string
  }
  interface Class extends Fields {
    readonly kind: "Class"
    readonly relations: ReadonlyArray<Relation.Encoded<"Parent">>
  }
  interface ObjectProperty extends Fields {
    readonly kind: "ObjectProperty"
    readonly relations: ReadonlyArray<Relation.Encoded<"Domain" | "SubPropertyOf" | "Range" | "ValueScheme">>
  }
  interface DatatypeProperty extends Fields {
    readonly kind: "DatatypeProperty"
    readonly relations: ReadonlyArray<Relation.Encoded<"Domain" | "SubPropertyOf" | "Datatype">>
  }
  interface Scheme extends Fields {
    readonly kind: "Scheme"
    readonly relations: readonly []
  }
  interface Concept extends Fields {
    readonly kind: "Concept"
    readonly relations:
      | readonly [Relation.Encoded<"InScheme">]
      | readonly [Relation.Encoded<"InScheme">, Relation.Encoded<"InstanceOf">]
      | readonly [Relation.Encoded<"InstanceOf">, Relation.Encoded<"InScheme">]
  }
  /**
   * Term in the generated index.
   *
   * @see {@link Term} for the schema that distinguishes the cases including `Class` and `ObjectProperty`
   * @category models
   */
  export type Encoded = Class | ObjectProperty | DatatypeProperty | Scheme | Concept
}

/**
 * A public read-only snapshot of the ERP vocabulary.
 *
 * @see {@link Taxonomy.Encoded} for the `version` and `terms` fields
 * @category models
 */
export class Taxonomy extends S.Opaque<Taxonomy, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.SemVerFromString.pipe(S.annotateKey({ description: "The version of the canonical vocabulary." })),
    terms: S.Array(Term.annotateKey({ description: "One publicly browsable term." })).pipe(
      S.annotateKey({ description: "The vocabulary terms available in this build." })
    )
  }).pipe($I.annotate("Taxonomy", { description: "A public read-only snapshot of the ERP vocabulary." }))
) {
  static readonly decodeEffect = S.decodeEffect(Taxonomy)
  static readonly FromJson = S.fromJsonString(Taxonomy).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}
export declare namespace Taxonomy {
  /**
   * Taxonomy in the generated index.
   *
   * @see {@link Taxonomy} for the schema that checks the `version` and `terms` fields
   * @category models
   */
  export interface Encoded {
    readonly version: string
    readonly terms: ReadonlyArray<Term.Encoded>
  }
}
