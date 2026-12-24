/**
 * What an ontology's expressions mean over a set of facts, evaluated closed-world: only what the facts say, or what
 * follows from them, is true, which is what lets a restriction be checked and `not` be answered. It is pure and holds
 * everything in memory; a store that keeps facts in a database may use it over what it loads, or compile expressions to
 * its own query language. What a reader must not break: a database-backed store gives the answers this module gives.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { constVoid, dual, memoize, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type {
  AllValuesFrom,
  Cardinality,
  ClassExpression,
  HasSelf,
  HasValue,
  InverseOf,
  NamedClass,
  NamedProperty,
  PropertyChain,
  PropertyExpression,
  SomeValuesFrom
} from "./Expression.ts"
import {
  Characteristic,
  domainOf,
  isDatatype,
  isNamedClass,
  isNamedProperty,
  keyOf,
  satisfies,
  termOf
} from "./Expression.ts"
import type { Terms } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"

/**
 * What is known: each property's stated pairs, and each class's stated individuals.
 *
 * @category models
 */
export interface Facts {
  /** The pairs stated of a named property, each from a subject to a value. */
  readonly pairs: (property: string) => Iterable<readonly [subject: unknown, value: unknown]>
  /** The individuals stated to be of a named class. */
  readonly individuals: (cls: string) => Iterable<unknown>
}

/**
 * Which kind of rule of an ontology the facts break.
 *
 * @see {@link ViolationRule.Encoded} for the `"SubClassOf" | "DisjointClasses" | "Range" | "Functional" | "InverseFunctional" | "Asymmetric" | "Irreflexive"` input
 * @category schemas
 */
export const ViolationRule = LiteralKit([
  "SubClassOf",
  "DisjointClasses",
  "Range",
  "Functional",
  "InverseFunctional",
  "Asymmetric",
  "Irreflexive"
]).pipe($I.annotate("ViolationRule", { description: "Which kind of rule of an ontology the facts break." }))

/**
 * One kind of rule.
 *
 * @category models
 */
export type ViolationRule = typeof ViolationRule.Type

export declare namespace ViolationRule {
  /**
   * A kind of rule as it is encoded.
   *
   * @see {@link ViolationRule} for the schema that distinguishes the cases including `"SubClassOf"` and `"DisjointClasses"`
   * @category models
   */
  export type Encoded =
    | "SubClassOf"
    | "DisjointClasses"
    | "Range"
    | "Functional"
    | "InverseFunctional"
    | "Asymmetric"
    | "Irreflexive"
}

/**
 * A rule of the ontology that the facts break.
 *
 * @see {@link Violation.Encoded} for fields such as `term` and `rule`
 * @category models
 */
export class Violation extends S.Opaque<Violation, { readonly brand: unique symbol }>()(
  S.Struct({
    term: S.String.pipe(S.annotateKey({ description: "The class or property the rule is stated on" })),
    rule: ViolationRule.pipe(S.annotateKey({ description: "Which kind of rule" })),
    individual: S.Unknown.pipe(S.annotateKey({ description: "The individual the rule does not hold of" })),
    detail: S.Array(S.Unknown).pipe(
      S.annotateKey({
        description: "What breaks it: the values a functional property has, or the class the individual is not of"
      })
    )
  }).pipe($I.annotate("Violation", { description: "A rule of the ontology that the facts break." }))
) {}

export declare namespace Violation {
  /**
   * A violation as it is encoded.
   *
   * @see {@link Violation} for the schema that checks fields such as `term` and `rule`
   * @category models
   */
  export interface Encoded {
    readonly term: string
    readonly rule: ViolationRule.Encoded
    readonly individual: unknown
    readonly detail: ReadonlyArray<unknown>
  }
}

/** One pair of a property, from a subject to a value. */
type Pair = readonly [subject: unknown, value: unknown]

/** Pairs filed under one side's key, then the other side's. */
type Index = MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, Pair>>

const file =
  (index: Index) =>
  (key: string) =>
  (entry: readonly [string, Pair]): void => {
    const found = MutableHashMap.get(index, key)
    if (O.isSome(found)) MutableHashMap.set(found.value, entry[0], entry[1])
    else MutableHashMap.set(index, key, MutableHashMap.make(entry))
  }

/** The values of a map, in the order their keys were first set. */
const valuesOf = <V>(map: MutableHashMap.MutableHashMap<string, V>): ReadonlyArray<V> =>
  map.pipe(MutableHashMap.values, A.fromIterable)

const filedUnder =
  (index: Index) =>
  (key: string): ReadonlyArray<Pair> =>
    index.pipe(
      MutableHashMap.get(key),
      A.fromOption,
      A.flatMap((pairs) => valuesOf(pairs))
    )

const groupsOf = (index: Index): ReadonlyArray<A.NonEmptyReadonlyArray<Pair>> =>
  index.pipe(
    valuesOf,
    A.map((pairs) => valuesOf(pairs)),
    A.filter((group): group is A.NonEmptyReadonlyArray<Pair> => A.isReadonlyArrayNonEmpty(group))
  )

const swapped = (pairs: ReadonlyArray<Pair>): ReadonlyArray<Pair> => A.map(pairs, ([s, v]) => [v, s] as const)

/** A property's pairs, indexed both ways, each pair kept once by its subject's and its value's keys. */
class Pairs {
  readonly bySubject: Index = MutableHashMap.empty()
  readonly byValue: Index = MutableHashMap.empty()

  static of(pairs: Iterable<Pair>): Pairs {
    const made = new Pairs()
    made.addAll(pairs)
    return made
  }

  has(pair: Pair): boolean {
    return this.bySubject.pipe(MutableHashMap.get(keyOf(pair[0])), O.exists(MutableHashMap.has(keyOf(pair[1]))))
  }

  /** Add a pair; whether it was new. */
  add(pair: Pair): boolean {
    if (this.has(pair)) return false
    const subject = keyOf(pair[0])
    const value = keyOf(pair[1])
    file(this.bySubject)(subject)([value, pair])
    file(this.byValue)(value)([subject, pair])
    return true
  }

  /** Add every pair; whether any was new. */
  addAll(pairs: Iterable<Pair>): boolean {
    return A.reduce(pairs, false, (grew, pair) => this.add(pair) || grew)
  }

  all(): ReadonlyArray<Pair> {
    return this.bySubject.pipe(groupsOf, A.flatten)
  }

  values(subject: unknown): ReadonlyArray<unknown> {
    return A.map(filedUnder(this.bySubject)(keyOf(subject)), ([, value]) => value)
  }

  subjects(value: unknown): ReadonlyArray<unknown> {
    return A.map(filedUnder(this.byValue)(keyOf(value)), ([subject]) => subject)
  }
}

/** Each pair followed by a step: from a subject to every value the step goes to from the pair's value. */
const through =
  (step: Pairs) =>
  (pairs: ReadonlyArray<Pair>): ReadonlyArray<Pair> =>
    A.flatMap(pairs, ([s, middle]) => A.map(step.values(middle), (v) => [s, v] as const))

/** The individuals of a list once each by key, at the place each key was first met and as last met. */
const byKey = (individuals: Iterable<unknown>): ReadonlyArray<unknown> =>
  pipe(
    A.fromIterable(individuals),
    A.map((individual) => [keyOf(individual), individual] as const),
    MutableHashMap.fromIterable,
    valuesOf
  )

const bySize = Order.mapInput(Order.Number, (members: ReadonlyArray<unknown>) => members.length)

/** A restriction on a property's values. */
type Restriction = SomeValuesFrom | AllValuesFrom | HasValue | HasSelf | Cardinality

/**
 * The answers an ontology gives over one set of facts.
 *
 * @category models
 */
export interface Evaluation {
  /**
   * The individuals of a class. None when they cannot be listed: a datatype, a complement, or an expression made only
   * of those, describes individuals without naming any.
   */
  readonly members: (expression: ClassExpression) => O.Option<ReadonlyArray<unknown>>
  /** Whether an individual, or a data value, is of a class. */
  readonly has: {
    (individual: unknown): (expression: ClassExpression) => boolean
    (expression: ClassExpression, individual: unknown): boolean
  }
  /** A subject's values of a property. */
  readonly values: {
    (subject: unknown): (property: PropertyExpression) => ReadonlyArray<unknown>
    (property: PropertyExpression, subject: unknown): ReadonlyArray<unknown>
  }
  /** The subjects with a value of a property. */
  readonly subjects: {
    (value: unknown): (property: PropertyExpression) => ReadonlyArray<unknown>
    (property: PropertyExpression, value: unknown): ReadonlyArray<unknown>
  }
  /** Every rule of the ontology the facts break. */
  readonly violations: () => ReadonlyArray<Violation>
}

/**
 * Evaluate an ontology over a set of facts. Answers are computed once and kept.
 *
 * @category constructors
 */
export const evaluate: {
  (facts: Facts): (ontology: Terms) => Evaluation
  (ontology: Terms, facts: Facts): Evaluation
} = dual(2, (ontology: Terms, facts: Facts): Evaluation => {
  /** Every named property's pairs, grown until nothing a characteristic, an inverse, a sub-property or a chain implies is missing. */
  const extensionsOf = memoize((terms: Terms): MutableHashMap.MutableHashMap<string, Pairs> => {
    const properties = R.values(terms.properties)
    const made = MutableHashMap.fromIterable(
      A.map(properties, (property) => [property.name, Pairs.of(facts.pairs(property.name))] as const)
    )
    const named = (expression: PropertyExpression): ReadonlyArray<Pairs> =>
      isNamedProperty(expression) ? made.pipe(MutableHashMap.get(expression.name), A.fromOption) : []
    const read = (expression: PropertyExpression): ReadonlyArray<Pair> =>
      Match.valueTags(expression, {
        Property: (property) => A.flatMap(named(property), (pairs) => pairs.all()),
        InverseOf: ({ property }) => property.pipe(read, swapped),
        PropertyChain: ({ properties: parts }) =>
          A.reduce(A.tailNonEmpty(parts), read(A.headNonEmpty(parts)), (pairs, next) =>
            through(Pairs.of(read(next)))(pairs)
          )
      })
    const growWith =
      (property: NamedProperty) =>
      (own: Pairs): ReadonlyArray<boolean> => [
        A.contains(property.characteristics, "Symmetric") && own.addAll(swapped(own.all())),
        A.contains(property.characteristics, "Transitive") && own.addAll(through(own)(own.all())),
        ...A.map(property.superPropertyOf, (sub) => own.addAll(read(sub))),
        ...A.flatMap(property.subPropertyOf, (sup) =>
          sup.pipe(
            named,
            A.map((target) => target.addAll(own.all()))
          )
        ),
        ...A.flatMap(property.inverseOf, (other) => [
          own.addAll(other.pipe(read, swapped)),
          ...other.pipe(
            named,
            A.map((target) => target.addAll(swapped(own.all())))
          )
        ])
      ]
    const grew = (property: NamedProperty): boolean => A.contains(A.flatMap(named(property), growWith(property)), true)
    const settle = (): void => {
      if (A.contains(A.map(properties, grew), true)) settle()
    }
    settle()
    return made
  })

  const pairsNamed = (name: string): Pairs => {
    const found = MutableHashMap.get(extensionsOf(ontology), name)
    return O.isSome(found) ? found.value : new Pairs()
  }

  const derivedOf = memoize((expression: InverseOf | PropertyChain): Pairs =>
    Match.valueTags(expression, {
      InverseOf: ({ property }) => Pairs.of(swapped(pairsOf(property).all())),
      PropertyChain: ({ properties }) =>
        Pairs.of(
          A.reduce(A.tailNonEmpty(properties), pairsOf(A.headNonEmpty(properties)).all(), (current, next) =>
            through(pairsOf(next))(current)
          )
        )
    })
  )

  const pairsOf = (expression: PropertyExpression): Pairs =>
    isNamedProperty(expression) ? pairsNamed(expression.name) : derivedOf(expression)

  const namedMembers = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<string, unknown>>()
  const inProgress = MutableHashSet.empty<string>()

  /** The individuals of a named class, by key. */
  const membersOfNamed = (name: string): MutableHashMap.MutableHashMap<string, unknown> => {
    const known = MutableHashMap.get(namedMembers, name)
    if (O.isSome(known)) return known.value
    // A class defined through itself contributes nothing more to itself.
    if (MutableHashSet.has(inProgress, name)) return MutableHashMap.empty()
    MutableHashSet.add(inProgress, name)
    const found = MutableHashMap.empty<string, unknown>()
    const add = (individuals: Iterable<unknown>): void =>
      A.forEach(A.fromIterable(individuals), (individual) => {
        MutableHashMap.set(found, keyOf(individual), individual)
      })
    const isNamed = (expression: ClassExpression): boolean => isNamedClass(expression) && expression.name === name
    add(facts.individuals(name))
    A.forEach(
      A.flatMap(A.fromOption(R.get(ontology.classes, name)), (cls) => cls.equivalentTo),
      (definition) => definition.pipe(membersOf, A.fromOption, A.flatten, add)
    )
    // What is said to be a subclass of it, or equivalent to it, is of it.
    A.forEach(R.values(ontology.classes), (other) => {
      if (other.name !== name && (A.some(other.subClassOf, isNamed) || A.some(other.equivalentTo, isNamed))) {
        membersOfNamed(other.name).pipe(MutableHashMap.values, add)
      }
    })
    // The subject of a property is of its domain, and its value of its range.
    A.forEach(R.values(ontology.properties), (property) => {
      if (isNamed(property.domain)) add(A.map(pairsOf(property).all(), ([subject]) => subject))
      if (isNamed(property.range)) add(A.map(pairsOf(property).all(), ([, value]) => value))
    })
    MutableHashSet.remove(inProgress, name)
    // Only an answer no class in progress was left out of is kept.
    if (MutableHashSet.size(inProgress) === 0) MutableHashMap.set(namedMembers, name, found)
    return found
  }

  const count =
    (expression: Cardinality) =>
    (subject: unknown): number => {
      const values = pairsOf(expression.property).values(subject)
      return O.match(expression.filler, {
        onNone: () => values.length,
        onSome: (filler) => A.filter(values, has(filler)).length
      })
    }

  const has =
    (expression: ClassExpression) =>
    (individual: unknown): boolean =>
      Match.valueTags(expression, {
        Class: (cls) => MutableHashMap.has(membersOfNamed(cls.name), keyOf(individual)),
        Datatype: ({ schema }) => satisfies(schema, individual),
        IntersectionOf: ({ operands }) => A.every(operands, (operand) => has(operand)(individual)),
        UnionOf: ({ operands }) => A.some(operands, (operand) => has(operand)(individual)),
        ComplementOf: ({ operand }) => !has(operand)(individual),
        OneOf: ({ individuals }) => A.some(individuals, (one) => keyOf(one) === keyOf(individual)),
        SomeValuesFrom: ({ filler, property }) => A.some(pairsOf(property).values(individual), has(filler)),
        AllValuesFrom: ({ filler, property }) => A.every(pairsOf(property).values(individual), has(filler)),
        HasValue: ({ property, value }) => pairsOf(property).has([individual, value]),
        HasSelf: ({ property }) => pairsOf(property).has([individual, individual]),
        MinCardinality: (restriction) => count(restriction)(individual) >= restriction.cardinality,
        MaxCardinality: (restriction) => count(restriction)(individual) <= restriction.cardinality,
        ExactCardinality: (restriction) => count(restriction)(individual) === restriction.cardinality
      })

  /** The subjects of a restriction's property it holds of. */
  const having = (restriction: Restriction): ReadonlyArray<unknown> =>
    pairsOf(restriction.property).bySubject.pipe(
      groupsOf,
      A.map((group) => A.headNonEmpty(group)[0]),
      A.filter(has(restriction))
    )

  /** The members of a restriction's property's domain it holds of, when the domain can be listed. */
  const ofDomain = (restriction: Restriction): O.Option<ReadonlyArray<unknown>> =>
    restriction.property.pipe(domainOf, membersOf, O.map(A.filter(has(restriction))))

  const membersOf = (expression: ClassExpression): O.Option<ReadonlyArray<unknown>> =>
    Match.valueTags(expression, {
      Class: (cls) => membersOfNamed(cls.name).pipe(valuesOf, O.some),
      Datatype: () => O.none(),
      ComplementOf: () => O.none(),
      OneOf: ({ individuals }) => O.some(individuals),
      // List the smallest operand that can be listed, and keep what the rest hold of.
      IntersectionOf: (intersection) =>
        O.map(
          A.head(A.sort(A.filterMap(intersection.operands, Filter.fromPredicateOption(membersOf)), bySize)),
          A.filter(has(intersection))
        ),
      UnionOf: ({ operands }) => O.map(O.all(A.map(operands, membersOf)), (listed) => byKey(A.flatten(listed))),
      SomeValuesFrom: (restriction) => restriction.pipe(having, O.some),
      HasValue: ({ property, value }) => O.some(pairsOf(property).subjects(value)),
      HasSelf: (restriction) => restriction.pipe(having, O.some),
      // One with no value at all is among them, so the whole domain is asked.
      AllValuesFrom: ofDomain,
      MaxCardinality: ofDomain,
      MinCardinality: (restriction) =>
        restriction.cardinality === 0 ? ofDomain(restriction) : restriction.pipe(having, O.some),
      ExactCardinality: (restriction) =>
        restriction.cardinality === 0 ? ofDomain(restriction) : restriction.pipe(having, O.some)
    })

  const classViolations = (cls: NamedClass): ReadonlyArray<Violation> => {
    const members = membersOfNamed(cls.name).pipe(valuesOf)
    return [
      ...A.flatMap(cls.subClassOf, (required) =>
        A.map(A.filter(members, P.not(has(required))), (individual) =>
          Violation.make({ term: cls.name, rule: "SubClassOf", individual, detail: [required] })
        )
      ),
      ...A.flatMap(cls.disjointWith, (other) =>
        A.map(A.filter(members, has(other)), (individual) =>
          Violation.make({ term: cls.name, rule: "DisjointClasses", individual, detail: [other] })
        )
      )
    ]
  }

  const propertyViolations = (property: NamedProperty): ReadonlyArray<Violation> => {
    const pairs = pairsOf(property)
    const said = (rule: ViolationRule) => (individual: unknown) => (detail: ReadonlyArray<unknown>) =>
      Violation.make({ term: property.name, rule, individual, detail })
    const many = (index: Index) =>
      index.pipe(
        groupsOf,
        A.filter((group) => A.isReadonlyArrayNonEmpty(A.tailNonEmpty(group)))
      )
    const outOfRange = isDatatype(property.range)
      ? A.filter(pairs.all(), ([, value]) => !has(property.range)(value))
      : []
    return [
      ...A.map(outOfRange, ([subject, value]) => said("Range")(subject)([value])),
      ...A.flatMap(property.characteristics, (characteristic) =>
        Characteristic.match(characteristic, {
          Functional: () =>
            pairs.bySubject.pipe(
              many,
              A.map((group) => said("Functional")(A.headNonEmpty(group)[0])(A.map(group, ([, value]) => value)))
            ),
          InverseFunctional: () =>
            pairs.byValue.pipe(
              many,
              A.map((group) =>
                said("InverseFunctional")(A.headNonEmpty(group)[1])(A.map(group, ([subject]) => subject))
              )
            ),
          Irreflexive: () =>
            A.map(
              A.filter(pairs.all(), ([subject, value]) => keyOf(subject) === keyOf(value)),
              ([subject, value]) => said("Irreflexive")(subject)([value])
            ),
          Asymmetric: () =>
            A.map(
              A.filter(pairs.all(), ([subject, value]) => pairs.has([value, subject])),
              ([subject, value]) => said("Asymmetric")(subject)([value])
            ),
          Transitive: (): ReadonlyArray<Violation> => [],
          Symmetric: (): ReadonlyArray<Violation> => []
        })
      )
    ]
  }

  return {
    members: (expression) => membersOf(termOf(expression)),
    has: dual(2, (expression: ClassExpression, individual: unknown): boolean => has(termOf(expression))(individual)),
    values: dual(2, (property: PropertyExpression, subject: unknown): ReadonlyArray<unknown> =>
      pairsOf(termOf(property)).values(subject)
    ),
    subjects: dual(2, (property: PropertyExpression, value: unknown): ReadonlyArray<unknown> =>
      pairsOf(termOf(property)).subjects(value)
    ),
    violations: () => [
      ...A.flatMap(R.values(ontology.classes), classViolations),
      ...A.flatMap(R.values(ontology.properties), propertyViolations)
    ]
  }
})

/**
 * The named classes an expression's individuals are kinds of: what they are, before any restriction.
 *
 * @category getters
 */
export const kindsOf: {
  (expression: ClassExpression): (ontology: Terms) => ReadonlyArray<NamedClass>
  (ontology: Terms, expression: ClassExpression): ReadonlyArray<NamedClass>
} = dual(2, (ontology: Terms, expression: ClassExpression): ReadonlyArray<NamedClass> => {
  const found = MutableHashMap.empty<string, NamedClass>()
  const seen = MutableHashSet.empty<string>()
  const fromDomain = (restriction: Restriction): void => restriction.property.pipe(domainOf, visit)
  const visit = (expression: ClassExpression): void =>
    Match.valueTags(expression, {
      Class: (named) => {
        if (MutableHashSet.has(seen, named.name)) return
        MutableHashSet.add(seen, named.name)
        const known = R.get(ontology.classes, named.name)
        const cls = O.isSome(known) ? known.value : named
        const parents = A.appendAll(cls.equivalentTo, cls.subClassOf)
        if (O.isSome(cls.id) || A.isReadonlyArrayEmpty(parents)) MutableHashMap.set(found, cls.name, cls)
        else A.forEach(parents, visit)
      },
      IntersectionOf: ({ operands }) => A.forEach(operands, visit),
      UnionOf: ({ operands }) => A.forEach(operands, visit),
      ComplementOf: constVoid,
      Datatype: constVoid,
      OneOf: constVoid,
      SomeValuesFrom: fromDomain,
      AllValuesFrom: fromDomain,
      HasValue: fromDomain,
      HasSelf: fromDomain,
      MinCardinality: fromDomain,
      MaxCardinality: fromDomain,
      ExactCardinality: fromDomain
    })
  visit(termOf(expression))
  return found.pipe(MutableHashMap.values, A.fromIterable)
})
