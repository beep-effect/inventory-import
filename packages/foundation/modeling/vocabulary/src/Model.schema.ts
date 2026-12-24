/**
 * The metamodel of a hand-written vocabulary: what a class, a property, a concept scheme and a concept hold, and the
 * vocabulary that keys them. A vocabulary module is a literal kept `as const` and checked with `satisfies` against
 * `typeof Vocabulary.Encoded`, then decoded strictly; it is never built with `.make`, whose record keys widen to
 * `string`. The rules that span entries (a parent that exists, a gist list closed upward, a decision heading that
 * exists) are not checked here: the schemas only hold what those rules read.
 *
 * **Details**
 *
 * Do not break: a term's `ratification` is `{ decision: <a whole number> }`, the decision that accepted it, never the
 * name of a `rat-` record. Nothing here names a term of any one vocabulary.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { XsdTerm } from "./Rdf.vocab.ts"
import { RdfVocab } from "./Rdf.vocab.ts"
import { $I } from "./internal/identity.ts"

// ---------------------------------------------------------------------------------------------------------------
// Keys, text and the small values
// ---------------------------------------------------------------------------------------------------------------

/**
 * The local name of a class IRI, UpperCamelCase
 *
 * **Details**
 *
 * The local name of a class IRI, UpperCamelCase, acronyms written as words (Bom, Gtin, Id).
 *
 * **Example** (Starting a class key with a capital)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ClassKey } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(ClassKey)
 * accepts("Book")
 * // => true
 * accepts("book")
 * // => false
 * ```
 *
 * @see {@link ClassKey.Encoded} for the class key supplied as a string
 * @category models
 */
export const ClassKey = S.String.check(S.isPattern(/^[A-Z][A-Za-z0-9]{0,63}$/)).pipe(
  $I.annotate("ClassKey", { description: "The local name of a class IRI, UpperCamelCase" })
)
export type ClassKey = typeof ClassKey.Type

export declare namespace ClassKey {
  /**
   * `ClassKey` on the wire.
   *
   * @see {@link ClassKey} for the schema that checks the class key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The local name of a gist class
 *
 * **Details**
 *
 * The local name of a gist class under the gist namespace, UpperCamelCase as gist writes it.
 *
 * **Example** (Preserving the case of a gist class)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GistName } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(GistName)
 * accepts("TemporalRelation")
 * // => true
 * accepts("temporalRelation")
 * // => false
 * ```
 *
 * @see {@link GistName.Encoded} for the gist name supplied as a string
 * @category models
 */
export const GistName = S.String.check(S.isPattern(/^[A-Z][A-Za-z0-9]{0,63}$/)).pipe(
  $I.annotate("GistName", { description: "The local name of a gist class" })
)
export type GistName = typeof GistName.Type

export declare namespace GistName {
  /**
   * `GistName` on the wire.
   *
   * @see {@link GistName} for the schema that checks the gist name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The local name of a gist property
 *
 * **Details**
 *
 * The local name of a gist property under the gist namespace, lowerCamelCase as gist writes it.
 *
 * **Example** (Starting a gist property with a lowercase letter)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { GistPropertyName } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(GistPropertyName)
 * accepts("isCategorizedBy")
 * // => true
 * accepts("IsCategorizedBy")
 * // => false
 * ```
 *
 * @see {@link GistPropertyName.Encoded} for the gist property name supplied as a string
 * @category models
 */
export const GistPropertyName = S.String.check(S.isPattern(/^[a-z][A-Za-z0-9]{0,63}$/)).pipe(
  $I.annotate("GistPropertyName", { description: "The local name of a gist property" })
)
export type GistPropertyName = typeof GistPropertyName.Type

export declare namespace GistPropertyName {
  /**
   * `GistPropertyName` on the wire.
   *
   * @see {@link GistPropertyName} for the schema that checks the gist property name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The local name of a concept scheme IRI, ending in Scheme
 *
 * **Details**
 *
 * The local name of a concept scheme IRI: class-shaped, ending in `Scheme`, so it never reads as a class.
 *
 * **Example** (Distinguishing a scheme from a class)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SchemeKey } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(SchemeKey)
 * accepts("LoanStatusScheme")
 * // => true
 * accepts("LoanStatus")
 * // => false
 * ```
 *
 * @see {@link SchemeKey.Encoded} for the scheme key supplied as a string
 * @see {@link ClassKey} for the spelling used for a class instead of a scheme
 * @category models
 */
export const SchemeKey = S.String.check(S.isPattern(/^[A-Z][A-Za-z0-9]{0,57}Scheme$/)).pipe(
  $I.annotate("SchemeKey", { description: "The local name of a concept scheme IRI, ending in Scheme" })
)
export type SchemeKey = typeof SchemeKey.Type

export declare namespace SchemeKey {
  /**
   * `SchemeKey` on the wire.
   *
   * @see {@link SchemeKey} for the schema that checks the scheme key supplied as a string
   * @category models
   */
  export type Encoded = string
}

// literal-case: RDF and RDFS local names, refused as property keys because they are the W3C's words
const RdfKeyword = LiteralKit(["domain", "range", "label", "type", "comment", "subClassOf"]).pipe(
  $I.annotate("RdfKeyword", { description: "A reserved RDF keyword excluded from local property keys" })
)

/**
 * The local name of a property IRI, lowerCamelCase
 *
 * **Details**
 *
 * Use lower camel case for the local name of a property IRI. The private keyword filter reserves exactly
 * `domain`, `range`, `label`, `type`, `comment` and `subClassOf` so a property's CURIE cannot be mistaken
 * for the schema language's own.
 *
 * **Example** (Naming a property in lower camel case)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PropertyKey } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(PropertyKey)
 * accepts("publishedAt")
 * // => true
 * accepts("PublishedAt")
 * // => false
 * ```
 *
 * @see {@link PropertyKey.Encoded} for the property key supplied as a string
 * @see {@link ObjectPropertyTerm} for a property whose values refer to other resources
 * @see {@link DatatypePropertyTerm} for a property whose values are literals
 * @category models
 */
export const PropertyKey = S.String.check(
  S.isPattern(/^[a-z][A-Za-z0-9]{0,63}$/).and(
    S.makeFilter((key: string) => !RdfKeyword.is(key), {
      title: "Local property key",
      description: "Keeps reserved RDF keywords out of local property names",
      expected: "a key that is not an RDF keyword"
    })
  )
).pipe(
  $I.annotate("PropertyKey", { description: "The local name of a property IRI, lowerCamelCase" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
export type PropertyKey = typeof PropertyKey.Type

export declare namespace PropertyKey {
  /**
   * `PropertyKey` on the wire.
   *
   * @see {@link PropertyKey} for the schema that checks the property key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The code a record stores for one concept
 *
 * **Details**
 *
 * The code a record stores for one concept, safe in an IRI path; the concept's key in its scheme, never changed.
 *
 * **Example** (Joining notation words with a hyphen)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Notation } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(Notation)
 * accepts("on-loan")
 * // => true
 * accepts("on loan")
 * // => false
 * ```
 *
 * @see {@link Notation.Encoded} for the notation supplied as a string
 * @category models
 */
export const Notation = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/)).pipe(
  $I.annotate("Notation", { description: "The code a record stores for one concept" })
)
export type Notation = typeof Notation.Type

export declare namespace Notation {
  /**
   * `Notation` on the wire.
   *
   * @see {@link Notation} for the schema that checks the notation supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The key a term has in its own table, or a concept's notation
 *
 * **Details**
 *
 * The key a term has in its own table: a {@link ClassKey}, {@link PropertyKey}, {@link SchemeKey} or concept {@link Notation}. Which table it must
 * be a key of is a rule of the vocabulary (C15), so a key of the wrong table still decodes.
 *
 * **Example** (Keeping punctuation out of the first position)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TermKey } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(TermKey)
 * accepts("EA")
 * // => true
 * accepts("-EA")
 * // => false
 * ```
 *
 * @see {@link TermKey.Encoded} for the term key supplied as a string
 * @category models
 */
export const TermKey = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)).pipe(
  $I.annotate("TermKey", { description: "The key a term has in its own table, or a concept's notation" })
)
export type TermKey = typeof TermKey.Type

export declare namespace TermKey {
  /**
   * `TermKey` on the wire.
   *
   * @see {@link TermKey} for the schema that checks the term key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A name for people, in English
 *
 * **Details**
 *
 * A name for people, in English, written by hand and never derived from a key (`skos:prefLabel`, `skos:altLabel`).
 *
 * @see {@link Label.Encoded} for the label supplied as a string
 * @category models
 */
export const Label = S.Trimmed.check(S.isMinLength(1), S.isMaxLength(80)).pipe(
  $I.annotate("Label", { description: "A name for people, in English" })
)
export type Label = typeof Label.Type

export declare namespace Label {
  /**
   * `Label` on the wire.
   *
   * @see {@link Label} for the schema that checks the label supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One sentence: the genus, then the difference
 *
 * **Details**
 *
 * One sentence: a definition (`skos:definition`, the genus, then the difference), an identity criterion, or the reason
 * a class has no parent.
 *
 * @see {@link Definition.Encoded} for the definition supplied as a string
 * @category models
 */
export const Definition = S.Trimmed.check(S.isMinLength(12), S.isMaxLength(400)).pipe(
  $I.annotate("Definition", { description: "One sentence: the genus, then the difference" }),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema)
  }))
)
export type Definition = typeof Definition.Type

export declare namespace Definition {
  /**
   * `Definition` on the wire.
   *
   * @see {@link Definition} for the schema that checks the definition supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The ontological category a class's instances fall under
 *
 * **Details**
 *
 * The ontological category a class's instances fall under: the nine values of decision 18, on classes only. A
 * `Category` gathers classes of different kinds and supplies no identity criterion (decision 12); which criterion
 * each other tag carries is gate 4's rule C7.
 *
 * @see {@link KindTag.Encoded} for the input alternatives including `"Kind"` and `"Subkind"`
 * @category models
 */
export const KindTag = LiteralKit([
  "Kind",
  "Subkind",
  "Role",
  "Phase",
  "Relator",
  "Event",
  "Information",
  "Category",
  "Value"
]).pipe(
  $I.annotate("KindTag", { description: "The ontological category a class's instances fall under" }),
  withStatics((schema) => ({
    tagWord: schema.match({
      Kind: () => "kind",
      Subkind: () => "subkind",
      Role: () => "role",
      Phase: () => "phase",
      Relator: () => "relator",
      Event: () => "event",
      Information: () => "information",
      Category: () => "category",
      Value: () => "value"
    })
  }))
)
export type KindTag = typeof KindTag.Type

export declare namespace KindTag {
  /**
   * `KindTag` on the wire.
   *
   * @see {@link KindTag} for the schema that distinguishes the cases including `"Kind"` and `"Subkind"`
   * @category models
   */
  export type Encoded =
    | "Kind"
    | "Subkind"
    | "Role"
    | "Phase"
    | "Relator"
    | "Event"
    | "Information"
    | "Category"
    | "Value"
}

/**
 * A literal datatype the RDF registry holds, as an xsd CURIE
 *
 * **Details**
 *
 * A literal datatype a datatype property states, as a CURIE under the `xsd` prefix of {@link RdfVocab}: a datatype
 * the registry lacks does not decode.
 *
 * **Example** (Recognizing a registered XML Schema datatype)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { XsdDatatype } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(XsdDatatype)
 * accepts("xsd:dateTime")
 * // => true
 * accepts("xsd:madeUp")
 * // => false
 * ```
 *
 * @see {@link XsdDatatype.Encoded} for the datatype name with its `xsd:` prefix
 * @category models
 */
// literal-case: XML Schema datatype local names (W3C), written into the projected Turtle as written
export const XsdDatatype = S.TemplateLiteral(["xsd:", S.Literals(RdfVocab.xsd.terms)]).pipe(
  $I.annotate("XsdDatatype", { description: "A literal datatype the RDF registry holds, as an xsd CURIE" }),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema)
  }))
)
export type XsdDatatype = typeof XsdDatatype.Type

export declare namespace XsdDatatype {
  /**
   * The encoded form accepted by the `XsdDatatype` schema.
   *
   * @see {@link XsdDatatype} for the schema that checks the datatype name with its `xsd:` prefix
   * @category models
   */
  export type Encoded = `xsd:${XsdTerm}`
}

/**
 * The decision in which the term was accepted
 *
 * **Details**
 *
 * The decision that accepted a term: its number in the vocabulary's decision log. Whether the log has a heading for
 * that number is a rule of the vocabulary, not of this schema, so a number with no heading still decodes.
 *
 * **Example** (Recording the decision that accepted a term)
 *
 * ```ts
 * import { Ratification } from "@beep/vocabulary/Model"
 *
 * Ratification.make({ decision: 3 }).decision
 * // => 3
 * ```
 *
 * @see {@link Ratification.Encoded} for the `decision` field
 * @category models
 */
export class Ratification extends S.Opaque<Ratification, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The number of the decision that accepted the term" })
    )
  }).pipe($I.annotate("Ratification", { description: "The decision in which the term was accepted" }))
) {
  static readonly is = S.is(Ratification)
}

export declare namespace Ratification {
  /**
   * `Ratification` on the wire.
   *
   * @see {@link Ratification} for the schema that checks the `decision` field
   * @category models
   */
  export interface Encoded {
    readonly decision: number
  }
}

// ---------------------------------------------------------------------------------------------------------------
// A term's retirement (decision 33)
// ---------------------------------------------------------------------------------------------------------------

const DeprecationKind = LiteralKit(["Replaced", "Withdrawn"])

const since = S.SemVerFromString.pipe(
  S.annotateKey({ description: "The vocabulary version from which the term is retired, never later than the module's" })
)

/**
 * A term retired in favour of a named successor
 *
 * **Details**
 *
 * A term retired in favour of another of its own table: the successor named at that retirement, kept when the
 * successor later retires itself (report 05's V14), so an earlier replacement never fails for a later one.
 *
 * @see {@link ReplacedTerm.Encoded} for fields such as `kind` and `replacedBy`
 * @category models
 */
export class ReplacedTerm extends S.Opaque<ReplacedTerm, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Replaced"),
    replacedBy: TermKey.pipe(
      S.annotateKey({
        description: "The immediate successor at retirement, a key of the same table (dcterms:isReplacedBy)"
      })
    ),
    since
  }).pipe($I.annotate("ReplacedTerm", { description: "A term retired in favour of a named successor" }))
) {}

export declare namespace ReplacedTerm {
  /**
   * `ReplacedTerm` on the wire.
   *
   * @see {@link ReplacedTerm} for the schema that checks fields such as `kind` and `replacedBy`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Replaced"
    readonly replacedBy: TermKey.Encoded
    readonly since: string
  }
}

/**
 * A term retired with no successor, and why
 *
 * **Details**
 *
 * A term retired with nothing in its place, and why: a retirement with no successor always says its reason.
 *
 * @see {@link WithdrawnTerm.Encoded} for fields such as `kind` and `reason`
 * @category models
 */
export class WithdrawnTerm extends S.Opaque<WithdrawnTerm, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Withdrawn"),
    reason: Definition.pipe(S.annotateKey({ description: "Why the term is retired with no successor" })),
    since
  }).pipe($I.annotate("WithdrawnTerm", { description: "A term retired with no successor, and why" }))
) {}

export declare namespace WithdrawnTerm {
  /**
   * `WithdrawnTerm` on the wire.
   *
   * @see {@link WithdrawnTerm} for the schema that checks fields such as `kind` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Withdrawn"
    readonly reason: Definition.Encoded
    readonly since: string
  }
}

/**
 * A term's retirement: its successor, or why it has none
 *
 * **Details**
 *
 * A term's retirement (decision 33): replaced by a successor, or withdrawn with a reason. A retired term keeps its
 * label and definition and stays in the module for good, since a stored IRI or notation may still name it.
 *
 * @see {@link Deprecation.Encoded} for the input alternatives `ReplacedTerm.Encoded` and `WithdrawnTerm.Encoded`
 * @category models
 */
export const Deprecation = DeprecationKind.mapMembers(() => Tuple.make(ReplacedTerm, WithdrawnTerm)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Deprecation", { description: "A term's retirement: its successor, or why it has none" })
)
export type Deprecation = typeof Deprecation.Type

export declare namespace Deprecation {
  /**
   * `Deprecation` on the wire.
   *
   * @see {@link Deprecation} for the schema that distinguishes the cases `ReplacedTerm.Encoded` and `WithdrawnTerm.Encoded`
   * @category models
   */
  export type Encoded = ReplacedTerm.Encoded | WithdrawnTerm.Encoded
}

// ---------------------------------------------------------------------------------------------------------------
// A class's parent and identity
// ---------------------------------------------------------------------------------------------------------------

const ParentKind = LiteralKit(["Gist", "Local", "None"])

/**
 * A class under one projected gist class
 *
 * **Details**
 *
 * A class directly under one gist class the vocabulary's gist projection admits.
 *
 * @see {@link GistParent.Encoded} for the `kind` and `name` fields
 * @category models
 */
export class GistParent extends S.Opaque<GistParent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Gist"),
    name: GistName.pipe(S.annotateKey({ description: "A gist class the vocabulary's gist projection lists" }))
  }).pipe($I.annotate("GistParent", { description: "A class under one projected gist class" }))
) {}

export declare namespace GistParent {
  /**
   * `GistParent` on the wire.
   *
   * @see {@link GistParent} for the schema that checks the `kind` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Gist"
    readonly name: GistName.Encoded
  }
}

/**
 * A subclass of a class of the same vocabulary
 *
 * **Details**
 *
 * A class directly under another class of the same vocabulary.
 *
 * @see {@link LocalParent.Encoded} for the `kind` and `key` fields
 * @category models
 */
export class LocalParent extends S.Opaque<LocalParent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Local"),
    key: ClassKey.pipe(S.annotateKey({ description: "The class of this vocabulary this one narrows" }))
  }).pipe($I.annotate("LocalParent", { description: "A subclass of a class of the same vocabulary" }))
) {}

export declare namespace LocalParent {
  /**
   * `LocalParent` on the wire.
   *
   * @see {@link LocalParent} for the schema that checks the `kind` and `key` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Local"
    readonly key: ClassKey.Encoded
  }
}

/**
 * A top class with no gist parent, and why
 *
 * **Details**
 *
 * A class with no parent, and why. Its reason is compared with the vocabulary's committed exception list, which says
 * who allowed it; the list is a file apart from the vocabulary, not part of it.
 *
 * @see {@link NoParent.Encoded} for the `kind` and `reason` fields
 * @category models
 */
export class NoParent extends S.Opaque<NoParent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("None"),
    reason: Definition.pipe(S.annotateKey({ description: "Why no gist class fits, as the exception list states it" }))
  }).pipe($I.annotate("NoParent", { description: "A top class with no gist parent, and why" }))
) {}

export declare namespace NoParent {
  /**
   * `NoParent` on the wire.
   *
   * @see {@link NoParent} for the schema that checks the `kind` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "None"
    readonly reason: Definition.Encoded
  }
}

/**
 * A class's one parent, or the stated reason it has none
 *
 * **Details**
 *
 * A class's one identity-bearing parent: a gist class, a class of the vocabulary, or none with the reason.
 *
 * @see {@link ParentLink.Encoded} for the input alternatives including `GistParent.Encoded` and `LocalParent.Encoded`
 * @category models
 */
export const ParentLink = ParentKind.mapMembers(() => Tuple.make(GistParent, LocalParent, NoParent)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ParentLink", { description: "A class's one parent, or the stated reason it has none" })
)
export type ParentLink = typeof ParentLink.Type

export declare namespace ParentLink {
  /**
   * `ParentLink` on the wire.
   *
   * @see {@link ParentLink} for the schema that distinguishes the cases including `GistParent.Encoded` and `LocalParent.Encoded`
   * @category models
   */
  export type Encoded = GistParent.Encoded | LocalParent.Encoded | NoParent.Encoded
}

const IdentityKind = LiteralKit(["Stated", "Inherited"])

/**
 * An identity criterion written out, with its basis
 *
 * **Details**
 *
 * What makes two instances of the class the same one, written out, and the properties of the vocabulary it rests on.
 * The sentence is for people; `restsOn` is what rule C16 reads (report 05's V18, decision 146), so a criterion on a name
 * or an email is refused by what it states, not by a word match on its sentence. An empty `restsOn` states no basis the
 * vocabulary has, as a criterion on a body no record holds does.
 *
 * @see {@link StatedIdentity.Encoded} for fields such as `kind` and `criterion`
 * @category models
 */
export class StatedIdentity extends S.Opaque<StatedIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Stated"),
    criterion: Definition.pipe(S.annotateKey({ description: "What makes two instances the same one" })),
    restsOn: S.Array(PropertyKey.annotateKey({ description: "A property of the vocabulary the criterion reads" })).pipe(
      S.annotateKey({
        description: "The properties of the vocabulary the criterion reads (rule C16); empty, it reads none of them"
      }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("StatedIdentity", { description: "An identity criterion written out, with its basis" }))
) {}

export declare namespace StatedIdentity {
  /**
   * `StatedIdentity` on the wire.
   *
   * @see {@link StatedIdentity} for the schema that checks fields such as `kind` and `criterion`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Stated"
    readonly criterion: Definition.Encoded
    readonly restsOn?: ReadonlyArray<PropertyKey.Encoded>
  }
}

/**
 * The identity criterion of the class's parent
 *
 * **Details**
 *
 * The class takes its identity criterion from its parent, which must then be a class of the same vocabulary.
 *
 * @see {@link InheritedIdentity.Encoded} for the `kind` field
 * @see {@link LocalParent} for the required parent in the same vocabulary
 * @category models
 */
export class InheritedIdentity extends S.Opaque<InheritedIdentity, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Inherited") }).pipe(
    $I.annotate("InheritedIdentity", { description: "The identity criterion of the class's parent" })
  )
) {}

export declare namespace InheritedIdentity {
  /**
   * `InheritedIdentity` on the wire.
   *
   * @see {@link InheritedIdentity} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Inherited"
  }
}

/**
 * What makes two instances of a class the same one
 *
 * **Details**
 *
 * A class's one identity criterion: stated, or inherited from its parent.
 *
 * @see {@link IdentityCriterion.Encoded} for the input alternatives `StatedIdentity.Encoded` and `InheritedIdentity.Encoded`
 * @category models
 */
export const IdentityCriterion = IdentityKind.mapMembers(() => Tuple.make(StatedIdentity, InheritedIdentity)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("IdentityCriterion", { description: "What makes two instances of a class the same one" })
)
export type IdentityCriterion = typeof IdentityCriterion.Type

export declare namespace IdentityCriterion {
  /**
   * `IdentityCriterion` on the wire.
   *
   * @see {@link IdentityCriterion} for the schema that distinguishes the cases `StatedIdentity.Encoded` and `InheritedIdentity.Encoded`
   * @category models
   */
  export type Encoded = StatedIdentity.Encoded | InheritedIdentity.Encoded
}

// ---------------------------------------------------------------------------------------------------------------
// A property's range
// ---------------------------------------------------------------------------------------------------------------

class ExternalRange extends S.Opaque<ExternalRange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("External"),
    key: GistName.pipe(S.annotateKey({ description: "A gist class, or Unspecified when no range is asserted" }))
  }).pipe($I.annotate("ExternalRange", { description: "An external or unspecified object range" }))
) {}

declare namespace ExternalRange {
  export interface Encoded {
    readonly kind: "External"
    readonly key: GistName.Encoded
  }
}

const RangeKind = LiteralKit(["Class", "Scheme", "External"])

/**
 * Values that are instances of one class
 *
 * **Details**
 *
 * The values of an object property are instances of one class of the vocabulary.
 *
 * @see {@link ClassRange.Encoded} for the `kind` and `key` fields
 * @category models
 */
export class ClassRange extends S.Opaque<ClassRange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Class"),
    key: ClassKey.pipe(S.annotateKey({ description: "The class of the property's values" }))
  }).pipe($I.annotate("ClassRange", { description: "Values that are instances of one class" }))
) {}

export declare namespace ClassRange {
  /**
   * `ClassRange` on the wire.
   *
   * @see {@link ClassRange} for the schema that checks the `kind` and `key` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Class"
    readonly key: ClassKey.Encoded
  }
}

/**
 * Values that are concepts of one scheme
 *
 * **Details**
 *
 * The values of an object property are concepts of one scheme of the vocabulary; no `rdfs:range` is written.
 *
 * @see {@link SchemeRange.Encoded} for the `kind` and `key` fields
 * @category models
 */
export class SchemeRange extends S.Opaque<SchemeRange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Scheme"),
    key: SchemeKey.pipe(S.annotateKey({ description: "The scheme the property's values are concepts of" }))
  }).pipe($I.annotate("SchemeRange", { description: "Values that are concepts of one scheme" }))
) {}

export declare namespace SchemeRange {
  /**
   * `SchemeRange` on the wire.
   *
   * @see {@link SchemeRange} for the schema that checks the `kind` and `key` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Scheme"
    readonly key: SchemeKey.Encoded
  }
}

/**
 * The class or the scheme an object property's values come from
 *
 * **Details**
 *
 * {@link ClassRange} selects instances of a class. {@link SchemeRange} selects concepts of a scheme.
 * The third case uses the private `ExternalRange` schema. Its public `External` record has a
 * {@link GistName} key, set to `Unspecified` when no range is asserted.
 *
 * @see {@link RangeTarget.Encoded} for the encoded class, scheme and external alternatives
 * @category models
 */
export const RangeTarget = RangeKind.mapMembers(() => Tuple.make(ClassRange, SchemeRange, ExternalRange)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RangeTarget", { description: "The class or the scheme an object property's values come from" })
)
export type RangeTarget = typeof RangeTarget.Type

export declare namespace RangeTarget {
  /**
   * `RangeTarget` on the wire.
   *
   * @see {@link RangeTarget} for the schema that distinguishes the cases including `ClassRange.Encoded` and `SchemeRange.Encoded`
   * @category models
   */
  export type Encoded = ClassRange.Encoded | SchemeRange.Encoded | ExternalRange.Encoded
}

/**
 * The gist property a property sits under
 *
 * **Details**
 *
 * The gist property a property sits under (`rdfs:subPropertyOf`, decision 16): one on the vocabulary's gist list, whose
 * domain and range the property's own fall under (rule C9).
 *
 * @see {@link GistPropertyParent.Encoded} for the `kind` and `name` fields
 * @category models
 */
export class GistPropertyParent extends S.Opaque<GistPropertyParent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Gist"),
    name: GistPropertyName.pipe(S.annotateKey({ description: "A gist property the vocabulary's gist list holds" }))
  }).pipe($I.annotate("GistPropertyParent", { description: "The gist property a property sits under" }))
) {}

export declare namespace GistPropertyParent {
  /**
   * `GistPropertyParent` on the wire.
   *
   * @see {@link GistPropertyParent} for the schema that checks the `kind` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Gist"
    readonly name: GistPropertyName.Encoded
  }
}

/**
 * Where a property no record fills is shown in use
 *
 * **Details**
 *
 * Where a property's use is shown when no record fills it: `Fixture`, a test graph only. Absent, a record must name
 * the property.
 *
 * @see {@link Evidence.Encoded} for the `"Fixture"` input for Evidence
 * @category models
 */
export const Evidence = LiteralKit(["Fixture"]).pipe(
  $I.annotate("Evidence", { description: "Where a property no record fills is shown in use" })
)
export type Evidence = typeof Evidence.Type

export declare namespace Evidence {
  /**
   * `Evidence` on the wire.
   *
   * @see {@link Evidence} for the schema that checks the `"Fixture"` input for Evidence
   * @category models
   */
  export type Encoded = "Fixture"
}

/**
 * A label no identity criterion may rest on: a name or an email
 *
 * **Details**
 *
 * What kind of label a property's values are, when they are one that is given to a thing rather than one that tells
 * it apart: a `Name` people call it by, or an `Email` address it is reached at. Two parties may share a name and one
 * party may change its address, so no identity criterion may rest on such a property (rule C16, report 05's V18,
 * decision 146). The property carries the fact, so the rule names no term of any vocabulary.
 *
 * @see {@link Designation.Encoded} for the input alternatives `"Name"` and `"Email"`
 * @category models
 */
export const Designation = LiteralKit(["Name", "Email"]).pipe(
  $I.annotate("Designation", { description: "A label no identity criterion may rest on: a name or an email" })
)
export type Designation = typeof Designation.Type

export declare namespace Designation {
  /**
   * `Designation` on the wire.
   *
   * @see {@link Designation} for the schema that distinguishes the cases `"Name"` and `"Email"`
   * @category models
   */
  export type Encoded = "Name" | "Email"
}

// ---------------------------------------------------------------------------------------------------------------
// The terms
// ---------------------------------------------------------------------------------------------------------------

const termFields = {
  prefLabel: Label.pipe(S.annotateKey({ description: "The one name people read (skos:prefLabel)" })),
  altLabels: S.Array(Label.annotateKey({ description: "Another name people use for it" })).pipe(
    S.annotateKey({ description: "Other names people use for it (skos:altLabel)" }),
    S.withConstructorDefault(Effect.succeed([])),
    S.withDecodingDefaultTypeKey(Effect.succeed([]))
  ),
  definition: Definition.pipe(
    S.annotateKey({ description: "What it means: genus, then difference (skos:definition)" })
  ),
  ratification: Ratification.pipe(S.annotateKey({ description: "The decision that accepted it" })),
  deprecation: Deprecation.pipe(
    S.annotateKey({ description: "Its retirement, when it is retired (decision 33); absent while it is live" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  )
} as const

const propertyFields = {
  ...termFields,
  domain: ClassKey.pipe(
    S.annotateKey({ description: "The class of the property's subjects; absent when none is declared" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  ),
  subPropertyOf: GistPropertyParent.pipe(
    S.annotateKey({ description: "The gist property it sits under (decision 16); absent, it sits under none" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  ),
  evidence: Evidence.pipe(
    S.annotateKey({ description: "Where it is shown in use when no record fills it" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  ),
  designation: Designation.pipe(
    S.annotateKey({
      description:
        "What kind of label its values are, a name or an email, which no criterion may rest on; absent, neither"
    }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  )
} as const

/**
 * One OWL class of the vocabulary
 *
 * **Details**
 *
 * One OWL class: its one identity-bearing parent, the local categories it also falls under (decision 12), its kind
 * tag and its identity criterion. A category supplies no criterion, so a class tagged `Category` states none and every
 * other class states or inherits one (rule C7). A class whose records store no id (decision 135) says so with
 * `storesId`: a record of it names it on its own annotations alone, and the lift mints no node of it, since an IRI made
 * from another record's id would say something nobody decided.
 *
 * @see {@link ClassTerm.Encoded} for the `parent`, `identity` and `storesId` fields
 * @see {@link IdentityCriterion} for the rules for stating or inheriting an identity
 * @see {@link ParentLink} for how the class names its identity-bearing parent
 * @category models
 */
export class ClassTerm extends S.Opaque<ClassTerm, { readonly brand: unique symbol }>()(
  S.Struct({
    ...termFields,
    tag: KindTag.pipe(S.annotateKey({ description: "The category its instances fall under" })),
    storesId: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether its records store an id its IRIs are made from; absent, they do (decision 135)"
      }),
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true))
    ),
    parent: ParentLink.pipe(S.annotateKey({ description: "Its one identity-bearing parent, or why it has none" })),
    categoryParents: S.Array(ClassKey.annotateKey({ description: "A local class tagged category" })).pipe(
      S.annotateKey({ description: "The local categories it also falls under, beside its one parent (decision 12)" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    identity: IdentityCriterion.pipe(
      S.annotateKey({ description: "What makes two instances the same one; absent on a category" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("ClassTerm", { description: "One OWL class of the vocabulary" }))
) {}

export declare namespace ClassTerm {
  /**
   * `ClassTerm` on the wire.
   *
   * @see {@link ClassTerm} for the schema that checks the `parent`, `identity` and `storesId` fields
   * @category models
   */
  export interface Encoded {
    readonly prefLabel: Label.Encoded
    readonly altLabels?: ReadonlyArray<Label.Encoded>
    readonly definition: Definition.Encoded
    readonly ratification: Ratification.Encoded
    readonly deprecation?: Deprecation.Encoded
    readonly tag: KindTag.Encoded
    readonly storesId?: boolean
    readonly parent: ParentLink.Encoded
    readonly categoryParents?: ReadonlyArray<ClassKey.Encoded>
    readonly identity?: IdentityCriterion.Encoded
  }
}

/** The encoded side of `propertyFields`, which a relation and an attribute share. */
interface PropertyFieldsEncoded {
  readonly prefLabel: Label.Encoded
  readonly altLabels?: ReadonlyArray<Label.Encoded>
  readonly definition: Definition.Encoded
  readonly ratification: Ratification.Encoded
  readonly deprecation?: Deprecation.Encoded
  readonly domain?: ClassKey.Encoded
  readonly subPropertyOf?: GistPropertyParent.Encoded
  readonly evidence?: Evidence.Encoded
  readonly designation?: Designation.Encoded
}

/**
 * A relation, stated in one direction only
 *
 * **Details**
 *
 * A relation, stated in one direction only: there is no field for an inverse, so none can be written.
 *
 * @see {@link ObjectPropertyTerm.Encoded} for the `range` field
 * @category models
 */
export class ObjectPropertyTerm extends S.Opaque<ObjectPropertyTerm, { readonly brand: unique symbol }>()(
  S.Struct({
    ...propertyFields,
    range: RangeTarget.pipe(S.annotateKey({ description: "The class of its values, or the scheme they come from" }))
  }).pipe($I.annotate("ObjectPropertyTerm", { description: "A relation, stated in one direction only" }))
) {}

export declare namespace ObjectPropertyTerm {
  /**
   * `ObjectPropertyTerm` on the wire.
   *
   * @see {@link ObjectPropertyTerm} for the schema that checks the `range` field
   * @category models
   */
  export interface Encoded extends PropertyFieldsEncoded {
    readonly range: RangeTarget.Encoded
  }
}

/**
 * An attribute with a literal datatype
 *
 * **Details**
 *
 * An attribute of instances of one class, with the literal datatype it is written as.
 *
 * @see {@link DatatypePropertyTerm.Encoded} for the `datatype` field
 * @category models
 */
export class DatatypePropertyTerm extends S.Opaque<DatatypePropertyTerm, { readonly brand: unique symbol }>()(
  S.Struct({
    ...propertyFields,
    datatype: XsdDatatype.pipe(S.annotateKey({ description: "The literal datatype its values are written as" }))
  }).pipe($I.annotate("DatatypePropertyTerm", { description: "An attribute with a literal datatype" }))
) {}

export declare namespace DatatypePropertyTerm {
  /**
   * `DatatypePropertyTerm` on the wire.
   *
   * @see {@link DatatypePropertyTerm} for the schema that checks the `datatype` field
   * @category models
   */
  export interface Encoded extends PropertyFieldsEncoded {
    readonly datatype: XsdDatatype.Encoded
  }
}

/**
 * One code of a concept scheme
 *
 * **Details**
 *
 * One code of a concept scheme. Its notation is its key in the scheme, not a field. Where the code is also an
 * individual of a class (a code that is also an instance the vocabulary counts), that class is named.
 *
 * @see {@link Concept.Encoded} for the labels and optional `alsoInstanceOf` class
 * @see {@link ConceptScheme} for where the notation serves as the key
 * @category models
 */
export class Concept extends S.Opaque<Concept, { readonly brand: unique symbol }>()(
  S.Struct({
    ...termFields,
    alsoInstanceOf: ClassKey.pipe(
      S.annotateKey({ description: "The class of the vocabulary this code is also an individual of" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("Concept", { description: "One code of a concept scheme" }))
) {}

export declare namespace Concept {
  /**
   * `Concept` on the wire.
   *
   * @see {@link Concept} for the schema that checks the labels and optional `alsoInstanceOf` class
   * @category models
   */
  export interface Encoded {
    readonly prefLabel: Label.Encoded
    readonly altLabels?: ReadonlyArray<Label.Encoded>
    readonly definition: Definition.Encoded
    readonly ratification: Ratification.Encoded
    readonly deprecation?: Deprecation.Encoded
    readonly alsoInstanceOf?: ClassKey.Encoded
  }
}

/**
 * One code list
 *
 * **Details**
 *
 * One code list: its concepts keyed by notation. A record keeps the order its keys were written in, except that a
 * notation that is a whole number with no leading zero ("1", "12") comes first, in numeric order; an order of display
 * for such codes is not held here.
 *
 * @see {@link ConceptScheme.Encoded} for the `closed` flag and `concepts` keyed by notation
 * @see {@link Concept} for the value stored at each notation
 * @category models
 */
export class ConceptScheme extends S.Opaque<ConceptScheme, { readonly brand: unique symbol }>()(
  S.Struct({
    ...termFields,
    closed: S.Boolean.pipe(S.annotateKey({ description: "Every value a record may hold is listed" })),
    // Rewrap the annotated member because Opaque rebuilds as its underlying struct.
    concepts: S.Record(
      Notation.annotateKey({ description: "A concept's notation" }),
      Concept.annotateKey({ description: "One concept in the scheme" }).pipe(S.Opaque<Concept>())
    ).pipe(
      S.annotateKey({
        description:
          "Its codes, keyed by notation, in the order written, but whole-number notations first, in numeric order"
      })
    )
  }).pipe($I.annotate("ConceptScheme", { description: "One code list" }))
) {}

export declare namespace ConceptScheme {
  /**
   * `ConceptScheme` on the wire.
   *
   * @see {@link ConceptScheme} for the schema that checks the `closed` flag and `concepts` keyed by notation
   * @category models
   */
  export interface Encoded {
    readonly prefLabel: Label.Encoded
    readonly altLabels?: ReadonlyArray<Label.Encoded>
    readonly definition: Definition.Encoded
    readonly ratification: Ratification.Encoded
    readonly deprecation?: Deprecation.Encoded
    readonly closed: boolean
    readonly concepts: { readonly [notation: string]: Concept.Encoded }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The gist projection and the vocabulary
// ---------------------------------------------------------------------------------------------------------------

// The spelling patterns below admit a host no URL has (https://999.999.999.999/): each IRI must also parse as an https
// URL. The string is kept as written, for RDF's identity and rendering.
const parsesAsHttpsUrl = S.makeFilter(
  (iri: string) => O.exists(S.decodeOption(S.URLFromString)(iri), (url) => url.protocol === "https:"),
  { expected: "an https IRI that parses as a URL, its host among the rest" }
)

/**
 * The IRI every local key is appended to
 *
 * **Details**
 *
 * An absolute https IRI ending in `/`, with no query, every local key is appended to. It does not know any one
 * project's host.
 *
 * **Example** (Ending the namespace before appending a local key)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Namespace } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(Namespace)
 * accepts("https://example.org/library/ontology/")
 * // => true
 * accepts("https://example.org/library/ontology")
 * // => false
 * ```
 *
 * @see {@link Namespace.Encoded} for the namespace supplied as a string
 * @see {@link BaseIri} for the related IRI that excludes the trailing slash
 * @category models
 */
export const Namespace = S.String.check(
  S.isPattern(/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9-]+)+\/$/),
  S.isMaxLength(200),
  parsesAsHttpsUrl
).pipe($I.annotate("Namespace", { description: "The IRI every local key is appended to" }))
export type Namespace = typeof Namespace.Type

export declare namespace Namespace {
  /**
   * `Namespace` on the wire.
   *
   * @see {@link Namespace} for the schema that checks the namespace supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The one IRI every other IRI of the vocabulary is derived from
 *
 * **Details**
 *
 * The one base IRI a vocabulary's other IRIs are derived from: absolute, https, with no trailing `/`.
 *
 * **Example** (Keeping the base IRI free of a trailing slash)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { BaseIri } from "@beep/vocabulary/Model"
 *
 * const accepts = S.is(BaseIri)
 * accepts("https://example.org/library")
 * // => true
 * accepts("https://example.org/library/")
 * // => false
 * ```
 *
 * @see {@link BaseIri.Encoded} for the base iri supplied as a string
 * @see {@link Namespace} for the related IRI that requires a trailing slash
 * @category models
 */
export const BaseIri = S.String.check(
  S.isPattern(/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9-]+)*$/),
  S.isMaxLength(200),
  parsesAsHttpsUrl
).pipe($I.annotate("BaseIri", { description: "The one IRI every other IRI of the vocabulary is derived from" }))
export type BaseIri = typeof BaseIri.Type

export declare namespace BaseIri {
  /**
   * `BaseIri` on the wire.
   *
   * @see {@link BaseIri} for the schema that checks the base iri supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One admitted gist class, as a name and a link
 *
 * **Details**
 *
 * One gist class the vocabulary admits, as a name and a link only: its gist parent when it has one on the list.
 *
 * @see {@link GistClass.Encoded} for the `parent` field
 * @category models
 */
export class GistClass extends S.Opaque<GistClass, { readonly brand: unique symbol }>()(
  S.Struct({
    parent: GistName.pipe(
      S.annotateKey({ description: "Its gist parent, itself on the list; absent at a gist top class" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("GistClass", { description: "One admitted gist class, as a name and a link" }))
) {}

export declare namespace GistClass {
  /**
   * `GistClass` on the wire.
   *
   * @see {@link GistClass} for the schema that checks the `parent` field
   * @category models
   */
  export interface Encoded {
    readonly parent?: GistName.Encoded
  }
}

const GistPropertyKind = LiteralKit(["Object", "Datatype"])

const gistDomain = GistName.pipe(
  S.annotateKey({ description: "The gist class gist declares as its domain, held for rule C9 and never projected" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)

/**
 * A gist relation a property may sit under
 *
 * **Details**
 *
 * One gist relation the vocabulary's properties may sit under. Its domain and range are what gist declares, read from
 * the pinned release and held only so rule C9 can compare a sub-property with them; decision 16 never copies them into
 * the generated files.
 *
 * @see {@link GistObjectProperty.Encoded} for fields such as `kind` and `domain`
 * @category models
 */
export class GistObjectProperty extends S.Opaque<GistObjectProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Object"),
    domain: gistDomain,
    range: GistName.pipe(
      S.annotateKey({ description: "The gist class gist declares as its range, held for rule C9 and never projected" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("GistObjectProperty", { description: "A gist relation a property may sit under" }))
) {}

export declare namespace GistObjectProperty {
  /**
   * `GistObjectProperty` on the wire.
   *
   * @see {@link GistObjectProperty} for the schema that checks fields such as `kind` and `domain`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Object"
    readonly domain?: GistName.Encoded
    readonly range?: GistName.Encoded
  }
}

/**
 * A gist attribute a property may sit under
 *
 * **Details**
 *
 * One gist attribute the vocabulary's properties may sit under, with the domain and the datatype gist declares.
 *
 * @see {@link GistDatatypeProperty.Encoded} for fields such as `kind` and `domain`
 * @category models
 */
export class GistDatatypeProperty extends S.Opaque<GistDatatypeProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Datatype"),
    domain: gistDomain,
    range: XsdDatatype.pipe(
      S.annotateKey({ description: "The datatype gist declares as its range, held for rule C9 and never projected" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("GistDatatypeProperty", { description: "A gist attribute a property may sit under" }))
) {}

export declare namespace GistDatatypeProperty {
  /**
   * `GistDatatypeProperty` on the wire.
   *
   * @see {@link GistDatatypeProperty} for the schema that checks fields such as `kind` and `domain`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Datatype"
    readonly domain?: GistName.Encoded
    readonly range?: XsdDatatype.Encoded
  }
}

/**
 * One admitted gist property, with gist's domain and range
 *
 * **Details**
 *
 * One gist property the vocabulary admits: a relation or an attribute, with the domain and range gist declares.
 *
 * @see {@link GistProperty.Encoded} for the input alternatives `GistObjectProperty.Encoded` and `GistDatatypeProperty.Encoded`
 * @category models
 */
export const GistProperty = GistPropertyKind.mapMembers(() =>
  Tuple.make(GistObjectProperty, GistDatatypeProperty)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("GistProperty", { description: "One admitted gist property, with gist's domain and range" })
)
export type GistProperty = typeof GistProperty.Type

export declare namespace GistProperty {
  /**
   * `GistProperty` on the wire.
   *
   * @see {@link GistProperty} for the schema that distinguishes the cases `GistObjectProperty.Encoded` and `GistDatatypeProperty.Encoded`
   * @category models
   */
  export type Encoded = GistObjectProperty.Encoded | GistDatatypeProperty.Encoded
}

/**
 * The gist names a vocabulary admits
 *
 * **Details**
 *
 * The gist names a vocabulary admits: the parents its classes name and their named ancestors, the disjoint pairs gist
 * states between them, as names and links only, and the gist properties its properties sit under. No label or
 * definition of gist's; a gist property's domain and range are held for rule C9 and never projected (decision 16).
 *
 * @see {@link GistProjection.Encoded} for fields such as `version` and `namespace`
 * @category models
 */
export class GistProjection extends S.Opaque<GistProjection, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.SemVerFromString.pipe(S.annotateKey({ description: "The pinned gist release" })),
    namespace: Namespace.pipe(S.annotateKey({ description: "The gist namespace IRI" })),
    versionIri: S.String.check(
      S.isPattern(/^https:\/\/[A-Za-z0-9.-]+(?:\/[A-Za-z0-9._-]+)+$/),
      S.isMaxLength(200),
      parsesAsHttpsUrl
    ).pipe(
      S.annotateKey({ description: "The IRI of the pinned gist release, written as the generated ontology's source" })
    ),
    classes: S.Record(
      GistName.annotateKey({ description: "A gist class's local name" }),
      GistClass.annotateKey({ description: "One admitted gist class" }).pipe(S.Opaque<GistClass>())
    ).pipe(S.annotateKey({ description: "The admitted gist classes, by local name" })),
    disjointPairs: S.Array(
      S.Tuple([
        GistName.annotateKey({ description: "One class of the pair" }),
        GistName.annotateKey({ description: "The other class of the pair" })
      ]).annotateKey({ description: "Two gist classes gist states share no instance" })
    ).pipe(S.annotateKey({ description: "The disjoint pairs gist states between admitted classes, and no others" })),
    properties: S.Record(
      GistPropertyName.annotateKey({ description: "A gist property's local name" }),
      GistProperty.annotateKey({ description: "One admitted gist property" })
    ).pipe(
      S.annotateKey({
        description: "The admitted gist properties, by local name; none unless a property sits under one"
      }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    )
  }).pipe($I.annotate("GistProjection", { description: "The gist names a vocabulary admits" }))
) {}

export declare namespace GistProjection {
  /**
   * `GistProjection` on the wire.
   *
   * @see {@link GistProjection} for the schema that checks fields such as `version` and `namespace`
   * @category models
   */
  export interface Encoded {
    readonly version: string
    readonly namespace: Namespace.Encoded
    readonly versionIri: string
    readonly classes: { readonly [name: string]: GistClass.Encoded }
    readonly disjointPairs: ReadonlyArray<readonly [GistName.Encoded, GistName.Encoded]>
    readonly properties?: { readonly [name: string]: GistProperty.Encoded }
  }
}

/**
 * Every term under one namespace
 *
 * **Details**
 *
 * Every term under one namespace, keyed by local name. Decode a hand-written literal with
 * `{ onExcessProperty: "error", errors: "all" }`: a record drops a key its key schema refuses unless excess keys are
 * errors, so a misspelt key would otherwise disappear.
 *
 * @see {@link Vocabulary.Encoded} for fields such as `base` and `namespace`
 * @category models
 */
export class Vocabulary extends S.Opaque<Vocabulary, { readonly brand: unique symbol }>()(
  S.Struct({
    base: BaseIri.pipe(S.annotateKey({ description: "The one IRI every other IRI is derived from" })),
    namespace: Namespace.pipe(S.annotateKey({ description: "The IRI every local key is appended to" })),
    version: S.SemVerFromString.pipe(
      S.annotateKey({ description: "The vocabulary's version, written by hand: 0.y.0 before publication" })
    ),
    gist: GistProjection.pipe(S.annotateKey({ description: "The gist names the vocabulary admits" })),
    classes: S.Record(
      ClassKey.annotateKey({ description: "A class's local name" }),
      ClassTerm.annotateKey({ description: "One class of the vocabulary" }).pipe(S.Opaque<ClassTerm>())
    ).pipe(S.annotateKey({ description: "The classes, by key" })),
    objectProperties: S.Record(
      PropertyKey.annotateKey({ description: "A relation's local name" }),
      ObjectPropertyTerm.annotateKey({ description: "One relation of the vocabulary" }).pipe(
        S.Opaque<ObjectPropertyTerm>()
      )
    ).pipe(S.annotateKey({ description: "The relations, by key" })),
    datatypeProperties: S.Record(
      PropertyKey.annotateKey({ description: "An attribute's local name" }),
      DatatypePropertyTerm.annotateKey({ description: "One attribute of the vocabulary" }).pipe(
        S.Opaque<DatatypePropertyTerm>()
      )
    ).pipe(S.annotateKey({ description: "The attributes, by key" })),
    schemes: S.Record(
      SchemeKey.annotateKey({ description: "A scheme's local name" }),
      ConceptScheme.annotateKey({ description: "One code list of the vocabulary" }).pipe(S.Opaque<ConceptScheme>())
    ).pipe(S.annotateKey({ description: "The code lists, by key" }))
  }).pipe($I.annotate("Vocabulary", { description: "Every term under one namespace" }))
) {
  static readonly decodeEffect = S.decodeEffect(Vocabulary)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Vocabulary)
}

export declare namespace Vocabulary {
  /**
   * `Vocabulary` on the wire.
   *
   * @see {@link Vocabulary} for the schema that checks fields such as `base` and `namespace`
   * @category models
   */
  export interface Encoded {
    readonly base: BaseIri.Encoded
    readonly namespace: Namespace.Encoded
    readonly version: string
    readonly gist: GistProjection.Encoded
    readonly classes: { readonly [key: string]: ClassTerm.Encoded }
    readonly objectProperties: { readonly [key: string]: ObjectPropertyTerm.Encoded }
    readonly datatypeProperties: { readonly [key: string]: DatatypePropertyTerm.Encoded }
    readonly schemes: { readonly [key: string]: ConceptScheme.Encoded }
  }
}
