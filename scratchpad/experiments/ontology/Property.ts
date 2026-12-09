/**
 * Property expressions, and the characteristics and axioms said of a named property. What a reader must not break:
 * each combinator reads a declared property through `termOf`, so a class declared from a property and the property
 * are one term.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { Characteristic, ClassInput, IndividualOf, NamedProperty, PropertyExpression } from "./Expression.ts"
import {
  Annotations,
  InverseOf,
  PropertyChain,
  namedProperty,
  termOf,
  toClass,
  withPropertyFields
} from "./Expression.ts"

/**
 * A property with a name: from each individual of `domain` to individuals of `range`, or to values of it when `range`
 * is an Effect Schema.
 *
 * **Example** (An account is held by one customer)
 *
 * ```ts
 * export class HeldBy extends Ontology.Property("HeldBy", Account, Customer).pipe(Ontology.functional) {}
 * ```
 *
 * @category constructors
 */
export const make: {
  <D extends ClassInput, R extends ClassInput>(
    domain: D,
    range: R,
    annotations?: Annotations.Encoded
  ): <const Name extends string>(name: Name) => NamedProperty<Name, IndividualOf<D>, IndividualOf<R>>
  <const Name extends string, D extends ClassInput, R extends ClassInput>(
    name: Name,
    domain: D,
    range: R,
    annotations?: Annotations.Encoded
  ): NamedProperty<Name, IndividualOf<D>, IndividualOf<R>>
} = dual(
  (args: IArguments) => P.isString(args[0]) && args.length >= 3,
  <const Name extends string, D extends ClassInput, R extends ClassInput>(
    name: Name,
    domain: D,
    range: R,
    annotations?: Annotations.Encoded
  ): NamedProperty<Name, IndividualOf<D>, IndividualOf<R>> =>
    namedProperty<Name, IndividualOf<D>, IndividualOf<R>>({
      name,
      domain: toClass(domain),
      range: toClass(range),
      characteristics: [],
      subPropertyOf: [],
      superPropertyOf: [],
      inverseOf: [],
      sources: [],
      annotations: Annotations.given(annotations)
    })
)

const characteristic =
  (added: Characteristic) =>
  <Name extends string, D, R>(self: NamedProperty<Name, D, R>): NamedProperty<Name, D, R> => {
    const term = termOf(self)
    return A.contains(term.characteristics, added)
      ? term
      : withPropertyFields(term, { characteristics: A.append(term.characteristics, added) })
  }

/**
 * Each individual has at most one value (OWL `FunctionalObjectProperty`).
 *
 * @category combinators
 */
export const functional = characteristic("Functional")

/**
 * Each value belongs to at most one individual (OWL `InverseFunctionalObjectProperty`).
 *
 * @category combinators
 */
export const inverseFunctional = characteristic("InverseFunctional")

/**
 * From a to b and from b to c means from a to c (OWL `TransitiveObjectProperty`).
 *
 * @category combinators
 */
export const transitive = characteristic("Transitive")

/**
 * From a to b means from b to a (OWL `SymmetricObjectProperty`).
 *
 * @category combinators
 */
export const symmetric = characteristic("Symmetric")

/**
 * From a to b means never from b to a (OWL `AsymmetricObjectProperty`).
 *
 * @category combinators
 */
export const asymmetric = characteristic("Asymmetric")

/**
 * No individual is related to itself (OWL `IrreflexiveObjectProperty`).
 *
 * @category combinators
 */
export const irreflexive = characteristic("Irreflexive")

/**
 * The property the other way round (OWL `ObjectInverseOf`, Manchester `inverse`).
 *
 * @category combinators
 */
export const inverse = <D, R>(self: PropertyExpression<D, R>): PropertyExpression<R, D> =>
  self instanceof InverseOf ? self.property : new InverseOf({ property: termOf(self) })

/**
 * One property followed by another (OWL `ObjectPropertyChain`): from a to c when the first goes from a to some b and
 * the second from b to c.
 *
 * @category combinators
 */
export const compose: {
  <M, R>(that: PropertyExpression<M, R>): <D>(self: PropertyExpression<D, M>) => PropertyChain<D, R>
  <D, M, R>(self: PropertyExpression<D, M>, that: PropertyExpression<M, R>): PropertyChain<D, R>
} = dual(
  2,
  (self: PropertyExpression, that: PropertyExpression): PropertyChain =>
    new PropertyChain({
      properties: A.flatMap(A.make(self, that), (part) =>
        part instanceof PropertyChain ? part.properties : A.of(termOf(part))
      )
    })
)

/**
 * Every pair of the property is a pair of `other` (OWL `SubObjectPropertyOf`).
 *
 * @category combinators
 */
export const subPropertyOf: {
  <D, R>(other: PropertyExpression<D, R>): <P extends NamedProperty<string, D, R>>(self: P) => P
  <P extends NamedProperty<string, D, R>, D, R>(self: P, other: PropertyExpression<D, R>): P
} = dual(2, (self: NamedProperty, other: PropertyExpression): NamedProperty => {
  const term = termOf(self)
  return withPropertyFields(term, { subPropertyOf: A.append(term.subPropertyOf, termOf(other)) })
})

/**
 * Every pair of `other` is a pair of the property. With a chain as `other`, the property is derived from it (OWL
 * `SubObjectPropertyOf` of an `ObjectPropertyChain`).
 *
 * @category combinators
 */
export const superPropertyOf: {
  <D, R>(other: PropertyExpression<D, R>): <P extends NamedProperty<string, D, R>>(self: P) => P
  <P extends NamedProperty<string, D, R>, D, R>(self: P, other: PropertyExpression<D, R>): P
} = dual(2, (self: NamedProperty, other: PropertyExpression): NamedProperty => {
  const term = termOf(self)
  return withPropertyFields(term, { superPropertyOf: A.append(term.superPropertyOf, termOf(other)) })
})

/**
 * The property is `other` the other way round (OWL `InverseObjectProperties`).
 *
 * @category combinators
 */
export const inverseOf: {
  <D, R>(other: PropertyExpression<R, D>): <P extends NamedProperty<string, D, R>>(self: P) => P
  <P extends NamedProperty<string, D, R>, D, R>(self: P, other: PropertyExpression<R, D>): P
} = dual(2, (self: NamedProperty, other: PropertyExpression): NamedProperty => {
  const term = termOf(self)
  return withPropertyFields(term, { inverseOf: A.append(term.inverseOf, termOf(other)) })
})

/**
 * An event class of `@alchemy.run/domain`, read by its shape: the schema of its events, and its tag.
 *
 * @category models
 */
export type EventLike = S.Top & { readonly tag: string }

/**
 * A property's value is stated by an event. `read` is given a recorded event: None when the event's own schema refuses
 * it, else the value it states, or None when it states none and the value is taken back.
 *
 * @category models
 */
export class AssertedBy extends Data.TaggedClass("AssertedBy")<{
  readonly event: EventLike
  readonly read: (input: unknown) => O.Option<O.Option<unknown>>
}> {}

/** Refuses a value that is not of the property's range. */
type InRange<P extends NamedProperty<string, any, any>, V> = [Exclude<V, undefined>] extends [P["Range"]]
  ? unknown
  : never

/**
 * Say which event sets the property: when the event is recorded on an aggregate instance, the instance has the value
 * `value` returns, or no value when it returns `undefined`. The event must be one of the aggregate the property is a
 * property of.
 *
 * **Example** (Opening an account says who holds it; closing it takes that back)
 *
 * ```ts
 * export class HeldBy extends Ontology.Property("HeldBy", Account, Customer).pipe(
 *   Ontology.functional,
 *   Ontology.on(AccountOpened, (event) => event.customerId),
 *   Ontology.on(AccountClosed, () => undefined)
 * ) {}
 * ```
 *
 * @category combinators
 */
export const on: {
  <E extends EventLike, V>(
    event: E,
    value: (event: E["Type"]) => V
  ): <P extends NamedProperty<string, any, any>>(self: P & InRange<P, V>) => P
  <P extends NamedProperty<string, any, any>, E extends EventLike, V>(
    self: P & InRange<P, V>,
    event: E,
    value: (event: E["Type"]) => V
  ): P
} = dual(
  3,
  <E extends EventLike>(self: NamedProperty, event: E, value: (event: E["Type"]) => unknown): NamedProperty => {
    const isEvent = S.is(event)
    return withSource(
      self,
      new AssertedBy({
        event,
        read: (input) => (isEvent(input) ? O.some(O.fromUndefinedOr(value(input))) : O.none())
      })
    )
  }
)

/**
 * Say where a property's pairs come from. Read by whatever binds the ontology to data.
 *
 * @category combinators
 */
export const withSource: {
  (source: unknown): <P extends NamedProperty<string, any, any>>(self: P) => P
  <P extends NamedProperty<string, any, any>>(self: P, source: unknown): P
} = dual(2, (self: NamedProperty, source: unknown): NamedProperty => {
  const term = termOf(self)
  return withPropertyFields(term, { sources: A.append(term.sources, source) })
})
