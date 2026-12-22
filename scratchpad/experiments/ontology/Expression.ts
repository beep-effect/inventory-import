/**
 * The ontology's two kinds of value: class expressions and property expressions. Each node is named after its node in
 * the OWL 2 structural specification, so an export to OWL is a fold over it. OWL keeps an `Object*` and a `Data*` twin
 * of most nodes; here there is one, and whether it is the object or the data form follows from the property's range: a
 * named class, or an Effect Schema. What a reader must not break: a named class or property is a constructor, so
 * `class X extends Ontology.Class("X") {}` declares it, and every function handed a term reads it through `termOf`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual, memoize } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Pipeable from "effect/Pipeable"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"
import { JsonText } from "./internal/text.ts"

/**
 * Marks a class expression.
 *
 * @category symbols
 */
export const ClassTypeId = "~alchemy/Ontology/Class"

/**
 * Marks a property expression.
 *
 * @category symbols
 */
export const PropertyTypeId = "~alchemy/Ontology/Property"

/**
 * Marks a named term, and gives a class declared from it the term it stands for.
 *
 * @category symbols
 */
export const TermTypeId = "~alchemy/Ontology/Term"

/**
 * What a named class or property carries for people and tools.
 *
 * **Details**
 *
 * The annotations give the meaning of the term and its own IRI.
 *
 * @see {@link Annotations.Encoded} for the `description` and `iri` fields
 * @category models
 */
export class Annotations extends S.Opaque<Annotations, { readonly brand: unique symbol }>()(
  S.Struct({
    description: S.String.pipe(
      S.annotateKey({ description: "What the term means, in a sentence. Shown to people and to agents." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    iri: S.String.pipe(
      S.annotateKey({
        description: "The term's IRI. Without it, the ontology's namespace followed by the term's name."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("Annotations", { description: "What a named class or property carries for people and tools." }))
) {
  /**
   * The annotations a declaration was given as written, none when it was given none.
   *
   * @category constructors
   */
  static readonly given = (written: Annotations.Encoded | undefined): Annotations =>
    O.match(O.fromUndefinedOr(written), {
      onNone: () => Annotations.make({}),
      onSome: (input) =>
        Annotations.make({ description: O.fromUndefinedOr(input.description), iri: O.fromUndefinedOr(input.iri) })
    })

  /**
   * The annotations `self` states, each one it leaves out taken from `that`.
   *
   * @category combinators
   */
  static readonly orElse: {
    (that: Annotations): (self: Annotations) => Annotations
    (self: Annotations, that: Annotations): Annotations
  } = dual(2, (self: Annotations, that: Annotations): Annotations =>
    Annotations.make({
      description: O.orElse(self.description, () => that.description),
      iri: O.orElse(self.iri, () => that.iri)
    })
  )
}

export declare namespace Annotations {
  /**
   * The annotations as a declaration writes them.
   *
   * @see {@link Annotations} for the schema that checks the `description` and `iri` fields
   * @category models
   */
  export interface Encoded {
    readonly description?: string
    readonly iri?: string
  }
}

/**
 * What may be said of a property (OWL's property characteristics).
 *
 * @see {@link Characteristic.Encoded} for the `"Functional" | "InverseFunctional" | "Transitive" | "Symmetric" | "Asymmetric" | "Irreflexive"` input
 * @category schemas
 */
export const Characteristic = LiteralKit([
  "Functional",
  "InverseFunctional",
  "Transitive",
  "Symmetric",
  "Asymmetric",
  "Irreflexive"
]).pipe(
  $I.annotate("Characteristic", { description: "What may be said of a property (OWL's property characteristics)." })
)

/**
 * One OWL property characteristic.
 *
 * @category models
 */
export type Characteristic = typeof Characteristic.Type

export declare namespace Characteristic {
  /**
   * A characteristic as it is encoded.
   *
   * @see {@link Characteristic} for the schema that distinguishes the cases including `"Functional"` and `"InverseFunctional"`
   * @category models
   */
  export type Encoded = "Functional" | "InverseFunctional" | "Transitive" | "Symmetric" | "Asymmetric" | "Irreflexive"
}

/**
 * The aggregate and view shapes recognized by the ontology reader.
 *
 * **Details**
 *
 * The reader identifies these shapes in `@alchemy.run/domain` declarations.
 *
 * @see {@link DomainKind.Encoded} for the `"Aggregate" | "View"` input
 * @category schemas
 */
export const DomainKind = LiteralKit(["Aggregate", "View"]).pipe(
  $I.annotate("DomainKind", { description: "The aggregate and view shapes recognized by the ontology reader." })
)

/**
 * One kind of thing of `@alchemy.run/domain`.
 *
 * @category models
 */
export type DomainKind = typeof DomainKind.Type

export declare namespace DomainKind {
  /**
   * A domain kind as it is encoded.
   *
   * @see {@link DomainKind} for the schema that distinguishes the cases `"Aggregate"` and `"View"`
   * @category models
   */
  export type Encoded = "Aggregate" | "View"
}

/**
 * What `class Balance extends Ontology.Property(…) {}` makes instances of. Nothing constructs one: a term is declared
 * as a class for its name and its type, and is used as a value.
 *
 * @category models
 */
export interface Declared {
  readonly [TermTypeId]?: never
}

interface ClassBase<I> extends Pipeable.Pipeable {
  readonly [ClassTypeId]: typeof ClassTypeId
  /** Phantom: the type of the class's individuals (an id, or a data value). */
  readonly Type: I
}

/**
 * What a named class is made from: its name and what is said of it.
 *
 * @category models
 */
export type NamedClassFields = Pick<
  NamedClass,
  "name" | "id" | "subClassOf" | "equivalentTo" | "disjointWith" | "annotations"
>

/**
 * A class with a name (OWL `Class`): a set of individuals, said to be so (`declare`) or computed from its
 * `equivalentTo` expressions. A class made from an aggregate carries the schema of its ids.
 *
 * @category models
 */
export interface NamedClass<Name extends string = string, I = unknown> extends ClassBase<I> {
  readonly _tag: "Class"
  /** Phantom: the class's name as a type. */
  readonly Name: Name
  readonly name: string
  /** The schema of its individuals' ids, when it is a kind of thing. */
  readonly id: O.Option<S.Top>
  /** Every individual of the class is one of each of these (`SubClassOf`). */
  readonly subClassOf: ReadonlyArray<ClassExpression>
  /** The class has exactly the individuals of each of these (`EquivalentClasses`). */
  readonly equivalentTo: ReadonlyArray<ClassExpression>
  /** The class shares no individual with any of these (`DisjointClasses`). */
  readonly disjointWith: ReadonlyArray<ClassExpression>
  readonly annotations: Annotations
  readonly [TermTypeId]: NamedClass<Name, I>

  new (_: never): Declared
}

/**
 * A named class made from its fields: a constructor, so that a class can be declared from it.
 *
 * @category constructors
 */
export const namedClass = <Name extends string = string, I = unknown>(
  fields: NamedClassFields
): NamedClass<Name, I> => {
  class Term {
    static readonly _tag = "Class"
    static readonly [ClassTypeId] = ClassTypeId
    static readonly id = fields.id
    static readonly subClassOf = fields.subClassOf
    static readonly equivalentTo = fields.equivalentTo
    static readonly disjointWith = fields.disjointWith
    static readonly annotations = fields.annotations
    static readonly pipe = Pipeable.Prototype.pipe
    declare static readonly Name: Name
    declare static readonly Type: I
    declare static readonly [TermTypeId]: NamedClass<Name, I>
  }
  Object.defineProperty(Term, "name", { value: fields.name })
  Object.defineProperty(Term, TermTypeId, { value: Term })
  return Term
}

/**
 * The same named class with some of what is said of it replaced.
 *
 * @category combinators
 */
export const withClassFields: {
  (fields: Partial<NamedClassFields>): <Name extends string, I>(self: NamedClass<Name, I>) => NamedClass<Name, I>
  <Name extends string, I>(self: NamedClass<Name, I>, fields: Partial<NamedClassFields>): NamedClass<Name, I>
} = dual(
  2,
  <Name extends string, I>(self: NamedClass<Name, I>, fields: Partial<NamedClassFields>): NamedClass<Name, I> =>
    namedClass<Name, I>({
      name: self.name,
      id: self.id,
      subClassOf: self.subClassOf,
      equivalentTo: self.equivalentTo,
      disjointWith: self.disjointWith,
      annotations: self.annotations,
      ...fields
    })
)

/**
 * The values of an Effect Schema (OWL `Datatype`, with its checks as facets).
 *
 * @category models
 */
export class Datatype<I = unknown> extends Data.TaggedClass("Datatype")<{ readonly schema: S.Top }> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals of every operand (`ObjectIntersectionOf`).
 *
 * @category models
 */
export class IntersectionOf<I = unknown> extends Data.TaggedClass("IntersectionOf")<{
  readonly operands: ReadonlyArray<ClassExpression>
}> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals of any operand (`ObjectUnionOf`).
 *
 * @category models
 */
export class UnionOf<I = unknown> extends Data.TaggedClass("UnionOf")<{
  readonly operands: ReadonlyArray<ClassExpression>
}> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals that are not of the operand (`ObjectComplementOf`).
 *
 * @category models
 */
export class ComplementOf<I = unknown> extends Data.TaggedClass("ComplementOf")<{ readonly operand: ClassExpression }> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * Exactly the listed individuals (`ObjectOneOf`).
 *
 * @category models
 */
export class OneOf<I = unknown> extends Data.TaggedClass("OneOf")<{ readonly individuals: ReadonlyArray<unknown> }> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals with at least one value of the property in the filler (`ObjectSomeValuesFrom`).
 *
 * @category models
 */
export class SomeValuesFrom<I = unknown> extends Data.TaggedClass("SomeValuesFrom")<{
  readonly property: PropertyExpression
  readonly filler: ClassExpression
}> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals whose every value of the property is in the filler (`ObjectAllValuesFrom`).
 *
 * @category models
 */
export class AllValuesFrom<I = unknown> extends Data.TaggedClass("AllValuesFrom")<{
  readonly property: PropertyExpression
  readonly filler: ClassExpression
}> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals with this value of the property (`ObjectHasValue`).
 *
 * @category models
 */
export class HasValue<I = unknown> extends Data.TaggedClass("HasValue")<{
  readonly property: PropertyExpression
  readonly value: unknown
}> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals the property relates to themselves (`ObjectHasSelf`).
 *
 * @category models
 */
export class HasSelf<I = unknown> extends Data.TaggedClass("HasSelf")<{ readonly property: PropertyExpression }> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * What a count of a property's values is made of: the property, the count, and the filler the values are counted
 * within, when there is one.
 *
 * @category models
 */
export interface CardinalityFields {
  readonly property: PropertyExpression
  readonly cardinality: number
  readonly filler: O.Option<ClassExpression>
}

/**
 * The individuals with at least `cardinality` values of the property (`ObjectMinCardinality`).
 *
 * @category models
 */
export class MinCardinality<I = unknown> extends Data.TaggedClass("MinCardinality")<CardinalityFields> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals with at most `cardinality` values of the property (`ObjectMaxCardinality`).
 *
 * @category models
 */
export class MaxCardinality<I = unknown> extends Data.TaggedClass("MaxCardinality")<CardinalityFields> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals with exactly `cardinality` values of the property (`ObjectExactCardinality`).
 *
 * @category models
 */
export class ExactCardinality<I = unknown> extends Data.TaggedClass("ExactCardinality")<CardinalityFields> {
  readonly [ClassTypeId] = ClassTypeId
  declare readonly Type: I
}

/**
 * The individuals with a number of values of the property, counted within the filler when there is one.
 *
 * @category models
 */
export type Cardinality<I = unknown> = MinCardinality<I> | MaxCardinality<I> | ExactCardinality<I>

/**
 * A set of individuals: a named class, an Effect Schema's values, or an expression over them.
 *
 * @category models
 */
export type ClassExpression<I = unknown> =
  | NamedClass<string, I>
  | Datatype<I>
  | IntersectionOf<I>
  | UnionOf<I>
  | ComplementOf<I>
  | OneOf<I>
  | SomeValuesFrom<I>
  | AllValuesFrom<I>
  | HasValue<I>
  | HasSelf<I>
  | Cardinality<I>

interface PropertyBase<D, R> extends Pipeable.Pipeable {
  readonly [PropertyTypeId]: typeof PropertyTypeId
  /** Phantom: the type of the individuals the property is of. */
  readonly Domain: D
  /** Phantom: the type of its values. */
  readonly Range: R
}

/**
 * What a named property is made from: its name, its domain and range, and what is said of it.
 *
 * @category models
 */
export type NamedPropertyFields = Pick<
  NamedProperty,
  | "name"
  | "domain"
  | "range"
  | "characteristics"
  | "subPropertyOf"
  | "superPropertyOf"
  | "inverseOf"
  | "sources"
  | "annotations"
>

/**
 * A property with a name (OWL `ObjectProperty` or `DataProperty`): a set of pairs, each from an individual of its
 * domain to an individual or a value of its range.
 *
 * @category models
 */
export interface NamedProperty<Name extends string = string, D = unknown, R = unknown> extends PropertyBase<D, R> {
  readonly _tag: "Property"
  /** Phantom: the property's name as a type. */
  readonly Name: Name
  readonly name: string
  readonly domain: ClassExpression
  readonly range: ClassExpression
  readonly characteristics: ReadonlyArray<Characteristic>
  /** Every pair of the property is a pair of each of these (`SubObjectPropertyOf`). */
  readonly subPropertyOf: ReadonlyArray<PropertyExpression>
  /** Every pair of each of these, a chain included, is a pair of the property. */
  readonly superPropertyOf: ReadonlyArray<PropertyExpression>
  /** The property has each of these the other way round (`InverseObjectProperties`). */
  readonly inverseOf: ReadonlyArray<PropertyExpression>
  /** Where its pairs come from, as whatever binds the ontology to data reads them. */
  readonly sources: ReadonlyArray<unknown>
  readonly annotations: Annotations
  readonly [TermTypeId]: NamedProperty<Name, D, R>

  new (_: never): Declared
}

/**
 * A named property made from its fields: a constructor, so that a property can be declared from it.
 *
 * @category constructors
 */
export const namedProperty = <Name extends string = string, D = unknown, R = unknown>(
  fields: NamedPropertyFields
): NamedProperty<Name, D, R> => {
  class Term {
    static readonly _tag = "Property"
    static readonly [PropertyTypeId] = PropertyTypeId
    static readonly domain = fields.domain
    static readonly range = fields.range
    static readonly characteristics = fields.characteristics
    static readonly subPropertyOf = fields.subPropertyOf
    static readonly superPropertyOf = fields.superPropertyOf
    static readonly inverseOf = fields.inverseOf
    static readonly sources = fields.sources
    static readonly annotations = fields.annotations
    static readonly pipe = Pipeable.Prototype.pipe
    declare static readonly Name: Name
    declare static readonly Domain: D
    declare static readonly Range: R
    declare static readonly [TermTypeId]: NamedProperty<Name, D, R>
  }
  Object.defineProperty(Term, "name", { value: fields.name })
  Object.defineProperty(Term, TermTypeId, { value: Term })
  return Term
}

/**
 * The same named property with some of what is said of it replaced.
 *
 * @category combinators
 */
export const withPropertyFields: {
  (
    fields: Partial<NamedPropertyFields>
  ): <Name extends string, D, R>(self: NamedProperty<Name, D, R>) => NamedProperty<Name, D, R>
  <Name extends string, D, R>(
    self: NamedProperty<Name, D, R>,
    fields: Partial<NamedPropertyFields>
  ): NamedProperty<Name, D, R>
} = dual(
  2,
  <Name extends string, D, R>(
    self: NamedProperty<Name, D, R>,
    fields: Partial<NamedPropertyFields>
  ): NamedProperty<Name, D, R> =>
    namedProperty<Name, D, R>({
      name: self.name,
      domain: self.domain,
      range: self.range,
      characteristics: self.characteristics,
      subPropertyOf: self.subPropertyOf,
      superPropertyOf: self.superPropertyOf,
      inverseOf: self.inverseOf,
      sources: self.sources,
      annotations: self.annotations,
      ...fields
    })
)

/**
 * A property the other way round (`ObjectInverseOf`).
 *
 * @category models
 */
export class InverseOf<D = unknown, R = unknown> extends Data.TaggedClass("InverseOf")<{
  readonly property: PropertyExpression<R, D>
}> {
  readonly [PropertyTypeId] = PropertyTypeId
  declare readonly Domain: D
  declare readonly Range: R
}

/**
 * One property followed by the next (`ObjectPropertyChain`).
 *
 * @category models
 */
export class PropertyChain<D = unknown, R = unknown> extends Data.TaggedClass("PropertyChain")<{
  readonly properties: A.NonEmptyReadonlyArray<PropertyExpression>
}> {
  readonly [PropertyTypeId] = PropertyTypeId
  declare readonly Domain: D
  declare readonly Range: R
}

/**
 * A set of pairs: a named property, its inverse, or a chain.
 *
 * @category models
 */
export type PropertyExpression<D = unknown, R = unknown> =
  | NamedProperty<string, D, R>
  | InverseOf<D, R>
  | PropertyChain<D, R>

/**
 * An aggregate of `@alchemy.run/domain`, read by its shape so this module needs nothing of that package: a kind of
 * thing, identified by its id.
 *
 * @category models
 */
export interface AggregateLike<I = unknown> {
  readonly kind: "Aggregate"
  readonly aggregateName: string
  readonly definition: { readonly id: S.Top & { readonly Type: I } }
}

/**
 * What may stand where a class is expected: an expression, an Effect Schema, or an aggregate.
 *
 * @category models
 */
export type ClassInput<I = unknown> = ClassExpression<I> | AggregateLike<I> | (S.Top & { readonly Type: I })

/**
 * The type of a class's individuals.
 *
 * @category models
 */
export type IndividualOf<C> =
  C extends ClassBase<infer I> ? I : C extends AggregateLike<infer I> ? I : C extends S.Top ? C["Type"] : never

/**
 * Is this a class expression?
 *
 * @category guards
 */
export const isClass = (u: unknown): u is ClassExpression => P.hasProperty(u, ClassTypeId)

/**
 * Is this a property expression?
 *
 * @category guards
 */
export const isProperty = (u: unknown): u is PropertyExpression => P.hasProperty(u, PropertyTypeId)

/**
 * Is this class expression a named class?
 *
 * @category guards
 */
export const isNamedClass = (expression: ClassExpression): expression is NamedClass => TermTypeId in expression

/**
 * Is this class expression an Effect Schema's values?
 *
 * @category guards
 */
export const isDatatype = (expression: ClassExpression): expression is Datatype => expression instanceof Datatype

/**
 * Is this property expression a named property?
 *
 * @category guards
 */
export const isNamedProperty = (expression: PropertyExpression): expression is NamedProperty => TermTypeId in expression

/**
 * Is this property expression a chain?
 *
 * @category guards
 */
export const isChain = (expression: PropertyExpression): expression is PropertyChain =>
  expression instanceof PropertyChain

const isAggregate = (u: unknown): u is AggregateLike =>
  P.hasProperty(u, "kind") &&
  DomainKind.is.Aggregate(u.kind) &&
  P.hasProperty(u, "aggregateName") &&
  P.isString(u.aggregateName)

/**
 * The term a value stands for: a class declared from a term stands for that term, whatever the class is called.
 *
 * @category getters
 */
export function termOf<T extends { readonly [TermTypeId]: unknown }>(value: T): T[typeof TermTypeId]
/**
 * Anything that is not a declared term stands for itself.
 *
 * @category getters
 */
export function termOf<T>(value: T): T
export function termOf(value: unknown): unknown {
  return P.hasProperty(value, TermTypeId) ? value[TermTypeId] : value
}

/**
 * The class an aggregate stands for: one per aggregate, so the same aggregate is the same node wherever it is used.
 */
const aggregateClass = memoize((aggregate: AggregateLike): NamedClass =>
  namedClass({
    name: aggregate.aggregateName,
    id: O.some(aggregate.definition.id),
    subClassOf: [],
    equivalentTo: [],
    disjointWith: [],
    annotations: Annotations.make({})
  })
)

/** The datatype of a schema: one per schema, so the same schema is the same node wherever it is used. */
const datatypeOf = memoize((schema: S.Top): Datatype => new Datatype({ schema }))

/**
 * The class an input stands for.
 *
 * @category constructors
 */
export const toClass = (input: ClassInput): ClassExpression =>
  isClass(input) ? termOf(input) : isAggregate(input) ? aggregateClass(input) : datatypeOf(input)

/**
 * The named class a named class or an aggregate stands for.
 *
 * @category constructors
 */
export const namedOf = (input: NamedClass<string, any> | AggregateLike<any>): NamedClass =>
  TermTypeId in input ? input[TermTypeId] : aggregateClass(input)

/**
 * The class a property's subjects are of.
 *
 * @category getters
 */
export const domainOf = (property: PropertyExpression): ClassExpression =>
  Match.valueTags(property, {
    Property: (named) => named.domain,
    InverseOf: (inverse) => rangeOf(inverse.property),
    PropertyChain: (chain) => domainOf(A.headNonEmpty(chain.properties))
  })

/**
 * The class a property's values are of.
 *
 * @category getters
 */
export const rangeOf = (property: PropertyExpression): ClassExpression =>
  Match.valueTags(property, {
    Property: (named) => named.range,
    InverseOf: (inverse) => domainOf(inverse.property),
    PropertyChain: (chain) => rangeOf(A.lastNonEmpty(chain.properties))
  })

/**
 * Whether a property's values are data (an Effect Schema's), not individuals.
 *
 * @category predicates
 */
export const isDataProperty = (property: PropertyExpression): boolean => property.pipe(rangeOf, isDatatype)

/**
 * A value as a map key: a string as itself, anything else as its type and JSON.
 *
 * @category getters
 */
export const keyOf = (value: unknown): string =>
  P.isString(value)
    ? `s:${value}`
    : O.match(S.encodeUnknownOption(JsonText)(value), {
        onNone: () => `${typeof value}:undefined`,
        onSome: (json) => `${typeof value}:${json}`
      })

/**
 * Whether two values are the same individual or the same data value.
 *
 * @category predicates
 */
export const sameValue: {
  (b: unknown): (a: unknown) => boolean
  (a: unknown, b: unknown): boolean
} = dual(2, (a: unknown, b: unknown): boolean => keyOf(a) === keyOf(b))

/**
 * Does a value satisfy an Effect Schema?
 *
 * @category predicates
 */
export const satisfies: {
  (value: unknown): (schema: S.Top) => boolean
  (schema: S.Top, value: unknown): boolean
} = dual(2, (schema: S.Top, value: unknown): boolean => S.is(schema)(value))
