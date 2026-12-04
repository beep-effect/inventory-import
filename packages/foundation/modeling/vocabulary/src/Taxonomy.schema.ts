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

import { $I } from "./internal/identity.ts"

/**
 * The vocabulary category used in the tree and term details.
 *
 * @category models
 */
export const TermKind = LiteralKit(["Class", "ObjectProperty", "DatatypeProperty", "Scheme", "Concept"]).pipe(
  $I.annotate("TermKind", { description: "The vocabulary category used in the tree and term details." })
)
/** The decoded kind. */
export type TermKind = typeof TermKind.Type
export declare namespace TermKind {
  /** The kind in the static index. */
  export type Encoded = "Class" | "ObjectProperty" | "DatatypeProperty" | "Scheme" | "Concept"
}

/**
 * The directed predicate of an asserted vocabulary statement.
 *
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
/** The decoded kind. */
export type RelationKind = typeof RelationKind.Type
export declare namespace RelationKind {
  /** The kind in the static index. */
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

/**
 * A directed statement from the current term to another identifier.
 *
 * @category models
 */
export class Relation extends S.Opaque<Relation, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: RelationKind.pipe(S.annotateKey({ description: "The asserted predicate." })),
    target: S.NonEmptyString.pipe(S.annotateKey({ description: "The target term identifier or qualified datatype." }))
  }).pipe($I.annotate("Relation", { description: "A directed statement from the current term to another identifier." }))
) {}
export declare namespace Relation {
  /**
   * Relation in the generated index.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: RelationKind.Encoded
    readonly target: string
  }
}

/**
 * A public vocabulary term with only its reader-facing fields.
 *
 * @category models
 */
export class Term extends S.Opaque<Term, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "A qualified identifier used in term links." })),
    key: S.NonEmptyString.pipe(S.annotateKey({ description: "The canonical key or controlled-value notation." })),
    iri: S.NonEmptyString.pipe(S.annotateKey({ description: "The full source IRI." })),
    kind: TermKind.pipe(S.annotateKey({ description: "The kind of term." })),
    label: S.NonEmptyString.pipe(S.annotateKey({ description: "The English preferred label or external name." })),
    aliases: S.Array(S.NonEmptyString.annotateKey({ description: "One alternate name for the term." })).pipe(
      S.annotateKey({ description: "Other names recorded for the term." })
    ),
    definition: S.String.pipe(
      S.annotateKey({ description: "The ratified definition, empty when the external source supplies none." })
    ),
    relations: S.Array(
      Relation.annotateKey({ description: "One outgoing statement about the term." }).pipe(S.Opaque<Relation>())
    ).pipe(S.annotateKey({ description: "The outgoing statements in the public projection." }))
  }).pipe($I.annotate("Term", { description: "A public vocabulary term with only its reader-facing fields." }))
) {
  /** Prefix of this term's qualified identifier. */
  static readonly namespace = (term: Term): string => A.headNonEmpty(Str.split(term.id, ":"))

  /** Whether this term belongs to the local ERP vocabulary. */
  static readonly isLocal = (term: Term): boolean => Str.startsWith(term.id, "inv:")
}
export declare namespace Term {
  /**
   * Term in the generated index.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly key: string
    readonly iri: string
    readonly kind: TermKind.Encoded
    readonly label: string
    readonly aliases: ReadonlyArray<string>
    readonly definition: string
    readonly relations: ReadonlyArray<Relation.Encoded>
  }
}

/**
 * A public read-only snapshot of the ERP vocabulary.
 *
 * @category models
 */
export class Taxonomy extends S.Opaque<Taxonomy, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.SemVerFromString.pipe(S.annotateKey({ description: "The version of the canonical vocabulary." })),
    terms: S.Array(Term.annotateKey({ description: "One publicly browsable term." }).pipe(S.Opaque<Term>())).pipe(
      S.annotateKey({ description: "The vocabulary terms available in this build." })
    )
  }).pipe($I.annotate("Taxonomy", { description: "A public read-only snapshot of the ERP vocabulary." }))
) {}
export declare namespace Taxonomy {
  /**
   * Taxonomy in the generated index.
   *
   * @category models
   */
  export interface Encoded {
    readonly version: string
    readonly terms: ReadonlyArray<Term.Encoded>
  }
}
