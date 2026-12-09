/**
 * Class expressions and the axioms said of a named class. Every combinator takes its subject first, or last through
 * `pipe`, and is named after its keyword in OWL's Manchester syntax. What a reader must not break: each combinator
 * reads a declared class through `termOf`, so `class X extends Ontology.Class("X") {}` and the term it extends are one
 * class.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import type {
  AggregateLike,
  Cardinality,
  CardinalityFields,
  ClassInput,
  IndividualOf,
  NamedClass,
  PropertyExpression
} from "./Expression.ts"
import {
  AllValuesFrom,
  Annotations,
  ComplementOf,
  ExactCardinality,
  HasSelf,
  HasValue,
  IntersectionOf,
  MaxCardinality,
  MinCardinality,
  OneOf,
  SomeValuesFrom,
  UnionOf,
  isProperty,
  namedClass,
  namedOf,
  termOf,
  toClass,
  withClassFields
} from "./Expression.ts"

/**
 * A class with a name. On its own it has the individuals said to be of it (`Ontology.declare`); pipe `equivalentTo`
 * to compute them from an expression, or `subClassOf` to say what must hold of each.
 *
 * **Example** (A class computed from an expression)
 *
 * ```ts
 * export class Overdrawn extends Ontology.Class("Overdrawn").pipe(
 *   Ontology.equivalentTo(Ontology.and(Account, Ontology.some(Balance, Cents.check(Schema.isLessThan(0)))))
 * ) {}
 * ```
 *
 * @category constructors
 */
export const make: {
  (annotations?: Annotations.Encoded): <const Name extends string>(name: Name) => NamedClass<Name, unknown>
  <const Name extends string>(name: Name, annotations?: Annotations.Encoded): NamedClass<Name, unknown>
} = dual(
  (args: IArguments) => P.isString(args[0]),
  <const Name extends string>(name: Name, annotations?: Annotations.Encoded): NamedClass<Name, unknown> =>
    namedClass<Name>({
      name,
      id: O.none(),
      subClassOf: [],
      equivalentTo: [],
      disjointWith: [],
      annotations: Annotations.given(annotations)
    })
)

/** A named class, or an aggregate standing for one. */
type Named<Name extends string = string, I = unknown> =
  | NamedClass<Name, I>
  | (AggregateLike<I> & { readonly aggregateName: Name })

type NameOf<C> =
  C extends NamedClass<infer Name, any>
    ? Name
    : C extends { readonly aggregateName: infer Name extends string }
      ? Name
      : string

/**
 * Every individual of the class is one of `other` (OWL `SubClassOf`). A restriction as `other` is what must hold of
 * each individual, and `Ontology.violations` reports the ones it does not hold of.
 *
 * @category combinators
 */
export const subClassOf: {
  <C extends ClassInput>(
    other: C
  ): <S extends Named>(self: S) => NamedClass<NameOf<S>, IndividualOf<S> & IndividualOf<C>>
  <S extends Named, C extends ClassInput>(self: S, other: C): NamedClass<NameOf<S>, IndividualOf<S> & IndividualOf<C>>
} = dual(2, (self: Named, other: ClassInput): NamedClass => {
  const cls = namedOf(self)
  return withClassFields(cls, { subClassOf: A.append(cls.subClassOf, toClass(other)) })
})

/**
 * The class has exactly the individuals of `other` (OWL `EquivalentClasses`): its members are computed.
 *
 * @category combinators
 */
export const equivalentTo: {
  <C extends ClassInput>(
    other: C
  ): <S extends Named>(self: S) => NamedClass<NameOf<S>, IndividualOf<S> & IndividualOf<C>>
  <S extends Named, C extends ClassInput>(self: S, other: C): NamedClass<NameOf<S>, IndividualOf<S> & IndividualOf<C>>
} = dual(2, (self: Named, other: ClassInput): NamedClass => {
  const cls = namedOf(self)
  return withClassFields(cls, { equivalentTo: A.append(cls.equivalentTo, toClass(other)) })
})

/**
 * The class shares no individual with `other` (OWL `DisjointClasses`).
 *
 * @category combinators
 */
export const disjointWith: {
  (other: ClassInput): <S extends Named>(self: S) => NamedClass<NameOf<S>, IndividualOf<S>>
  <S extends Named>(self: S, other: ClassInput): NamedClass<NameOf<S>, IndividualOf<S>>
} = dual(2, (self: Named, other: ClassInput): NamedClass => {
  const cls = namedOf(self)
  return withClassFields(cls, { disjointWith: A.append(cls.disjointWith, toClass(other)) })
})

/**
 * The individuals of both (OWL `ObjectIntersectionOf`, Manchester `and`). `and(and(A, B), C)` is one intersection of
 * three, as OWL writes it.
 *
 * @category combinators
 */
export const and: {
  <B extends ClassInput>(that: B): <A extends ClassInput>(self: A) => IntersectionOf<IndividualOf<A> & IndividualOf<B>>
  <A extends ClassInput, B extends ClassInput>(self: A, that: B): IntersectionOf<IndividualOf<A> & IndividualOf<B>>
} = dual(
  2,
  (self: ClassInput, that: ClassInput): IntersectionOf =>
    new IntersectionOf({
      operands: A.flatMap([self, that], (input) => {
        const operand = toClass(input)
        return operand instanceof IntersectionOf ? operand.operands : [operand]
      })
    })
)

/**
 * The individuals of either (OWL `ObjectUnionOf`, Manchester `or`). `or(or(A, B), C)` is one union of three.
 *
 * @category combinators
 */
export const or: {
  <B extends ClassInput>(that: B): <A extends ClassInput>(self: A) => UnionOf<IndividualOf<A> | IndividualOf<B>>
  <A extends ClassInput, B extends ClassInput>(self: A, that: B): UnionOf<IndividualOf<A> | IndividualOf<B>>
} = dual(
  2,
  (self: ClassInput, that: ClassInput): UnionOf =>
    new UnionOf({
      operands: A.flatMap([self, that], (input) => {
        const operand = toClass(input)
        return operand instanceof UnionOf ? operand.operands : [operand]
      })
    })
)

/**
 * The individuals that are not of the class (OWL `ObjectComplementOf`, Manchester `not`). It is evaluated over what
 * is known: an individual nothing says is of the class is not of it.
 *
 * @category combinators
 */
export const not = <A extends ClassInput>(self: A): ComplementOf<IndividualOf<A>> =>
  new ComplementOf<IndividualOf<A>>({ operand: toClass(self) })

/**
 * Exactly these individuals (OWL `ObjectOneOf`).
 *
 * @category constructors
 */
export const oneOf = <const I>(...individuals: ReadonlyArray<I>): OneOf<I> => new OneOf<I>({ individuals })

/** What a filler is refused with when its individuals are not values of the property. */
interface NotInRange<R> {
  readonly "the filler's individuals are not values of the property, whose range is": R
}

type Fits<C, R> = [IndividualOf<C>] extends [R] ? unknown : NotInRange<R>

/**
 * The individuals with at least one value of the property in `filler` (OWL `ObjectSomeValuesFrom`, Manchester
 * `some`).
 *
 * @category combinators
 */
export const some: {
  <C extends ClassInput>(filler: C): <D, R>(property: PropertyExpression<D, R> & Fits<C, R>) => SomeValuesFrom<D>
  <D, R, C extends ClassInput>(property: PropertyExpression<D, R> & Fits<C, R>, filler: C): SomeValuesFrom<D>
} = dual(
  2,
  (property: PropertyExpression, filler: ClassInput): SomeValuesFrom =>
    new SomeValuesFrom({ property: termOf(property), filler: toClass(filler) })
)

/**
 * The individuals whose every value of the property is in `filler` (OWL `ObjectAllValuesFrom`, Manchester `only`).
 * One with no value at all is among them.
 *
 * @category combinators
 */
export const only: {
  <C extends ClassInput>(filler: C): <D, R>(property: PropertyExpression<D, R> & Fits<C, R>) => AllValuesFrom<D>
  <D, R, C extends ClassInput>(property: PropertyExpression<D, R> & Fits<C, R>, filler: C): AllValuesFrom<D>
} = dual(
  2,
  (property: PropertyExpression, filler: ClassInput): AllValuesFrom =>
    new AllValuesFrom({ property: termOf(property), filler: toClass(filler) })
)

/**
 * The individuals with this value of the property (OWL `ObjectHasValue`, Manchester `value`).
 *
 * @category combinators
 */
export const value: {
  <const V>(
    value: V
  ): <D, R>(property: PropertyExpression<D, R> & ([V] extends [R] ? unknown : NotInRange<R>)) => HasValue<D>
  <D, R, const V>(
    property: PropertyExpression<D, R> & ([V] extends [R] ? unknown : NotInRange<R>),
    value: V
  ): HasValue<D>
} = dual(
  2,
  (property: PropertyExpression, value: unknown): HasValue => new HasValue({ property: termOf(property), value })
)

/**
 * The individuals the property relates to themselves (OWL `ObjectHasSelf`).
 *
 * @category combinators
 */
export const self = <D, R>(property: PropertyExpression<D, R>): HasSelf<D> =>
  new HasSelf<D>({ property: termOf(property) })

/**
 * A count of a property's values, the property first or last through `pipe`.
 *
 * @category models
 */
export interface Count {
  <C extends ClassInput = never>(
    count: number,
    filler?: C
  ): <D, R>(property: PropertyExpression<D, R> & ([C] extends [never] ? unknown : Fits<C, R>)) => Cardinality<D>
  <D, R, C extends ClassInput = never>(
    property: PropertyExpression<D, R> & ([C] extends [never] ? unknown : Fits<C, R>),
    count: number,
    filler?: C
  ): Cardinality<D>
}

const counted = (made: (fields: CardinalityFields) => Cardinality): Count =>
  dual(
    (args: IArguments) => isProperty(args[0]),
    (property: PropertyExpression, count: number, filler?: ClassInput): Cardinality =>
      made({ property: termOf(property), cardinality: count, filler: O.map(O.fromUndefinedOr(filler), toClass) })
  )

/**
 * The individuals with at least `count` values of the property, counted within `filler` when given (OWL
 * `ObjectMinCardinality`, Manchester `min`).
 *
 * @category combinators
 */
export const min: Count = counted((fields) => new MinCardinality(fields))

/**
 * The individuals with at most `count` values of the property (OWL `ObjectMaxCardinality`, Manchester `max`). One
 * with no value is among them.
 *
 * @category combinators
 */
export const max: Count = counted((fields) => new MaxCardinality(fields))

/**
 * The individuals with exactly `count` values of the property (OWL `ObjectExactCardinality`, Manchester `exactly`).
 *
 * @category combinators
 */
export const exactly: Count = counted((fields) => new ExactCardinality(fields))
