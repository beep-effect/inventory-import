/**
 * What gate 5 and the lift both read from the vocabulary and from a schema's own annotations: a CURIE's local name,
 * the class, scheme or property a local name is, and the term a schema points at. One home, so the gate that checks a
 * mark and the lift that follows it cannot read a mark differently.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import type { Vocabulary } from "@beep/vocabulary/Model"
import { RangeTarget, XsdDatatype } from "@beep/vocabulary/Model"
import { MarkReading, readSchemaMark } from "@beep/vocabulary/Pointer"

import { $I } from "./identity.ts"

const PropertyKind = LiteralKit(["Object", "Datatype"]).pipe(
  $I.annotate("PropertyKind", { description: "A relation or a literal-valued property" })
)
const fields = {
  key: S.String.pipe(S.annotateKey({ description: "The local name of the property" })),
  domain: S.Option(S.String).pipe(S.annotateKey({ description: "The declared domain, if any" }))
}

class ObjectProperty extends S.Opaque<ObjectProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Object"),
    ...fields,
    range: RangeTarget.pipe(S.annotateKey({ description: "The class or scheme of the target" }))
  }).pipe($I.annotate("ObjectProperty", { description: "A property relating two things" }))
) {}

class DatatypeProperty extends S.Opaque<DatatypeProperty, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Datatype"),
    ...fields,
    datatype: XsdDatatype.pipe(S.annotateKey({ description: "The datatype of the literal" }))
  }).pipe($I.annotate("DatatypeProperty", { description: "A property taking a literal value" }))
) {}

/**
 * A vocabulary property and the constraints on its values
 *
 * @category models
 */
export const Property = PropertyKind.mapMembers(() =>
  Tuple.make(
    ObjectProperty.annotateKey({ description: "A relation with a class or scheme range" }).pipe(
      S.Opaque<ObjectProperty>()
    ),
    DatatypeProperty.annotateKey({ description: "An attribute with a datatype range" }).pipe(
      S.Opaque<DatatypeProperty>()
    )
  )
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Property", { description: "A vocabulary property and the constraints on its values" }),
  withStatics((schema) => ({
    rangesOverClass: (property: ObjectProperty | DatatypeProperty, key: string): boolean =>
      schema.guards.Object(property) && RangeTarget.guards.Class(property.range) && property.range.key === key
  }))
)
/** Runtime type of {@link Property}. */
export type Property = typeof Property.Type
export declare namespace Property {
  /**
   * `Property` on the wire.
   *
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Object"
        readonly key: string
        readonly domain: O.Option<string>
        readonly range: RangeTarget.Encoded
      }
    | {
        readonly kind: "Datatype"
        readonly key: string
        readonly domain: O.Option<string>
        readonly datatype: XsdDatatype.Encoded
      }
}

/**
 * A CURIE's prefix and local name
 *
 * **Details**
 *
 * The first colon separates the parts.
 *
 * @category models
 */
export class CurieParts extends S.Opaque<CurieParts, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.String.check(S.isPattern(/^[^:]*$/)).pipe(S.annotateKey({ description: "The prefix, before the colon" })),
    local: S.String.pipe(S.annotateKey({ description: "The local name, after the first colon" }))
  }).pipe($I.annotate("CurieParts", { description: "A CURIE's prefix and local name" }))
) {}

export declare namespace CurieParts {
  /**
   * `CurieParts` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly prefix: string
    readonly local: string
  }
}

/**
 * A qualified name decoded as its prefix and local name
 *
 * **Details**
 *
 * The local name can itself contain a colon.
 *
 * @category models
 */
export const Curie = S.String.check(S.isPattern(/:/, { expected: "a CURIE, prefix:local" })).pipe(
  S.annotateKey({ description: "A CURIE, prefix:local" }),
  S.decodeTo(
    CurieParts,
    SchemaTransformation.transform({
      decode: (curie) => ({ prefix: Str.replace(/:.*$/s, "")(curie), local: Str.replace(/^[^:]*:/, "")(curie) }),
      encode: ({ prefix, local }) => `${prefix}:${local}`
    })
  ),
  $I.annotate("Curie", { description: "A qualified name decoded as its prefix and local name" })
)
/** Runtime type of {@link Curie}. */
export type Curie = typeof Curie.Type
export declare namespace Curie {
  /**
   * `Curie` on the wire.
   *
   * @category models
   */
  export type Encoded = string
}

/** A CURIE's local name when it carries the vocabulary's prefix.
 *
 * @category getters
 */
export const localOf =
  (prefix: string) =>
  (curie: string): O.Option<string> =>
    O.map(
      O.filter(S.decodeOption(Curie)(curie), (parts) => parts.prefix === prefix),
      (parts) => parts.local
    )

/** A local name when the vocabulary has a class of that name.
 *
 * @category getters
 */
export const classOf: {
  (local: string): (vocabulary: Vocabulary) => O.Option<string>
  (vocabulary: Vocabulary, local: string): O.Option<string>
} = dual(2, (vocabulary: Vocabulary, local: string): O.Option<string> =>
  R.has(vocabulary.classes, local) ? O.some(local) : O.none()
)

/**
 * Whether the class of that local name stores no id (decision 135): a record of it names it on its own annotations
 * alone, and the lift mints no node of it. False for a class that stores one, and for a name that is no class.
 *
 * @category predicates
 */
export const storesNoId: {
  (local: string): (vocabulary: Vocabulary) => boolean
  (vocabulary: Vocabulary, local: string): boolean
} = dual(2, (vocabulary: Vocabulary, local: string): boolean =>
  O.exists(R.get(vocabulary.classes, local), (term) => !term.storesId)
)

/** A local name when the vocabulary has a scheme of that name.
 *
 * @category getters
 */
export const schemeOf: {
  (local: string): (vocabulary: Vocabulary) => O.Option<string>
  (vocabulary: Vocabulary, local: string): O.Option<string>
} = dual(2, (vocabulary: Vocabulary, local: string): O.Option<string> =>
  R.has(vocabulary.schemes, local) ? O.some(local) : O.none()
)

/** Reads a schema's concept notation for a literal, defaulting to the literal's exact spelling.
 *
 * @category getters
 */
export const notationOf: {
  (ast: SchemaAST.AST): (literal: string) => string
  (literal: string, ast: SchemaAST.AST): string
} = dual(2, (literal: string, ast: SchemaAST.AST): string => {
  const notations = SchemaAST.resolve(ast)?.["conceptNotations"]
  return P.hasProperty(notations, literal) && P.isString(notations[literal]) ? notations[literal] : literal
})

/** The property of that local name, object or datatype, when the vocabulary has one.
 *
 * @category getters
 */
export const propertyOf: {
  (local: string): (vocabulary: Vocabulary) => O.Option<Property>
  (vocabulary: Vocabulary, local: string): O.Option<Property>
} = dual(2, (vocabulary: Vocabulary, local: string): O.Option<Property> =>
  O.orElse(
    O.map(R.get(vocabulary.objectProperties, local), (term) =>
      ObjectProperty.make({
        key: local,
        domain: term.domain,
        range: term.range
      })
    ),
    () =>
      O.map(R.get(vocabulary.datatypeProperties, local), (term) =>
        DatatypeProperty.make({
          key: local,
          domain: term.domain,
          datatype: term.datatype
        })
      )
  )
)

/** The term a node's own schema annotations point at, when they point at one.
 *
 * @category getters
 */
export const schemaTermOf = (ast: SchemaAST.AST): O.Option<string> => {
  const mark = readSchemaMark(ast)
  return MarkReading.guards.Term(mark) ? O.some(mark.term) : O.none()
}
