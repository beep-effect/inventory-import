/**
 * An ontology: every named class and property of a namespace, with what is said of each gathered in one place. What a
 * reader must not break: a name stated in several places is one term carrying everything said of it, and the order
 * terms are first met in is the order they are listed and exported in.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import { constVoid, dual } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type {
  AggregateLike,
  ClassExpression,
  ClassInput,
  Declared,
  NamedClass,
  NamedProperty,
  PropertyExpression
} from "./Expression.ts"
import { Annotations, TermTypeId, namedOf, termOf, toClass, withClassFields, withPropertyFields } from "./Expression.ts"
import type { Store } from "./Store.ts"

/**
 * Type-level identity of an ontology's store in an Effect's requirements.
 *
 * @category models
 */
export interface StoreKey<Name extends string> {
  readonly "~alchemy/Ontology/Store": Name
}

/**
 * Which individuals of a kind of thing the caller may read, as a class expression. It is an Effect, so it can ask who
 * is calling.
 *
 * @category models
 */
export interface Readable<Needs = never> {
  readonly kind: NamedClass
  readonly rule: Effect.Effect<ClassInput<any>, never, Needs>
}

/**
 * An ontology's terms: what its expressions and exports are read from.
 *
 * @category models
 */
export interface Terms {
  readonly name: string
  /** What each term's name is appended to for its IRI, ending in `#` or `/`. */
  readonly namespace: string
  readonly classes: R.ReadonlyRecord<string, NamedClass>
  readonly properties: R.ReadonlyRecord<string, NamedProperty>
}

/**
 * Every named class and property of a namespace. `Needs` is what a read of it requires beside its store: whatever its
 * `readable` rules ask for.
 *
 * @category models
 */
export interface Ontology<Name extends string = string, Needs = never> extends Terms {
  /** Phantom: the ontology's name as a type. */
  readonly Name: Name
  /** Who may read each kind of thing, by the kind's name. A kind without a rule is read by nobody. */
  readonly readable: R.ReadonlyRecord<string, Readable<Needs>>
  /** The service that holds the ontology's facts. Provide it with a store Layer. */
  readonly Store: Context.Service<StoreKey<Name>, Store>
  readonly [TermTypeId]: Ontology<Name, Needs>

  new (_: never): Declared
}

/**
 * Say which individuals of a kind of thing the caller may read. The rule is a class expression, so it is applied
 * inside the query: a set is filtered where it is computed, and a count never includes what was left out.
 *
 * **Example** (A customer reads the accounts they hold; an agent reads any)
 *
 * ```ts
 * export const AccountReadable = Ontology.readable(
 *   Account,
 *   Effect.gen(function* () {
 *     const actor = yield* CurrentActor
 *     return Actor.match(actor, { Customer: ({ customerId }) => Ontology.value(HeldBy, customerId), Agent: () => Account })
 *   })
 * )
 * ```
 *
 * @category constructors
 */
export const readable: {
  <Needs>(
    rule: Effect.Effect<ClassInput<any>, never, Needs>
  ): (kind: NamedClass<string, any> | AggregateLike<any>) => Readable<Needs>
  <Needs>(
    kind: NamedClass<string, any> | AggregateLike<any>,
    rule: Effect.Effect<ClassInput<any>, never, Needs>
  ): Readable<Needs>
} = dual(
  2,
  <Needs>(
    kind: NamedClass<string, any> | AggregateLike<any>,
    rule: Effect.Effect<ClassInput<any>, never, Needs>
  ): Readable<Needs> => ({ kind: namedOf(kind), rule })
)

/**
 * What an ontology is gathered from: its namespace, and the classes, properties and reading rules it lists.
 *
 * @category models
 */
export interface Given<Needs = never> {
  readonly namespace?: string
  readonly classes?: ReadonlyArray<ClassInput<any>>
  readonly properties?: ReadonlyArray<NamedProperty<string, any, any>>
  readonly readable?: ReadonlyArray<Readable<Needs>>
}

const unique = <T>(items: ReadonlyArray<T>): ReadonlyArray<T> => A.dedupeWith(items, (a, b) => a === b)

const ontologyOf = <Name extends string, Needs>(
  fields: Pick<Ontology<Name, Needs>, "name" | "namespace" | "classes" | "properties" | "readable">
): Ontology<Name, Needs> => {
  class Term {
    static readonly namespace = fields.namespace
    static readonly classes = fields.classes
    static readonly properties = fields.properties
    static readonly readable = fields.readable
    static readonly Store = Context.Service<StoreKey<Name>, Store>()(`alchemy/Ontology/Store/${fields.name}`)
    declare static readonly Name: Name
    declare static readonly [TermTypeId]: Ontology<Name, Needs>
  }
  Object.defineProperty(Term, "name", { value: fields.name })
  Object.defineProperty(Term, TermTypeId, { value: Term })
  return Term
}

/** Every named term an ontology's listed terms mention, each name merged into one term, in the order first met. */
const gather = (
  given: Pick<Given<unknown>, "classes" | "properties" | "readable">
): Pick<Terms, "classes" | "properties"> => {
  const classes = MutableHashMap.empty<string, NamedClass>()
  const properties = MutableHashMap.empty<string, NamedProperty>()
  const seen = new WeakSet<object>()

  const mergeClass = (expression: NamedClass): NamedClass =>
    classes.pipe(
      MutableHashMap.get(expression.name),
      O.match({
        onNone: () => expression,
        onSome: (known) =>
          withClassFields(known, {
            id: O.orElse(known.id, () => expression.id),
            subClassOf: unique(A.appendAll(known.subClassOf, expression.subClassOf)),
            equivalentTo: unique(A.appendAll(known.equivalentTo, expression.equivalentTo)),
            disjointWith: unique(A.appendAll(known.disjointWith, expression.disjointWith)),
            annotations: Annotations.orElse(known.annotations, expression.annotations)
          })
      })
    )

  const mergeProperty = (expression: NamedProperty): NamedProperty =>
    properties.pipe(
      MutableHashMap.get(expression.name),
      O.match({
        onNone: () => expression,
        onSome: (known) =>
          withPropertyFields(known, {
            characteristics: unique(A.appendAll(known.characteristics, expression.characteristics)),
            subPropertyOf: unique(A.appendAll(known.subPropertyOf, expression.subPropertyOf)),
            superPropertyOf: unique(A.appendAll(known.superPropertyOf, expression.superPropertyOf)),
            inverseOf: unique(A.appendAll(known.inverseOf, expression.inverseOf)),
            sources: unique(A.appendAll(known.sources, expression.sources)),
            annotations: Annotations.orElse(known.annotations, expression.annotations)
          })
      })
    )

  const firstMet = (expression: object): boolean => {
    const first = !seen.has(expression)
    seen.add(expression)
    return first
  }

  const visitClass = (expression: ClassExpression): void =>
    firstMet(expression)
      ? Match.valueTags(expression, {
          Class: (named) => {
            MutableHashMap.set(classes, named.name, mergeClass(named))
            A.forEach(A.appendAll(A.appendAll(named.subClassOf, named.equivalentTo), named.disjointWith), visitClass)
          },
          Datatype: constVoid,
          OneOf: constVoid,
          IntersectionOf: ({ operands }) => A.forEach(operands, visitClass),
          UnionOf: ({ operands }) => A.forEach(operands, visitClass),
          ComplementOf: ({ operand }) => visitClass(operand),
          SomeValuesFrom: ({ filler, property }) => {
            visitProperty(property)
            visitClass(filler)
          },
          AllValuesFrom: ({ filler, property }) => {
            visitProperty(property)
            visitClass(filler)
          },
          HasValue: ({ property }) => visitProperty(property),
          HasSelf: ({ property }) => visitProperty(property),
          MinCardinality: ({ filler, property }) => {
            visitProperty(property)
            O.map(filler, visitClass)
          },
          MaxCardinality: ({ filler, property }) => {
            visitProperty(property)
            O.map(filler, visitClass)
          },
          ExactCardinality: ({ filler, property }) => {
            visitProperty(property)
            O.map(filler, visitClass)
          }
        })
      : undefined

  const visitProperty = (expression: PropertyExpression): void =>
    firstMet(expression)
      ? Match.valueTags(expression, {
          Property: (named) => {
            MutableHashMap.set(properties, named.name, mergeProperty(named))
            visitClass(named.domain)
            visitClass(named.range)
            A.forEach(
              A.appendAll(A.appendAll(named.subPropertyOf, named.superPropertyOf), named.inverseOf),
              visitProperty
            )
          },
          InverseOf: ({ property }) => visitProperty(property),
          PropertyChain: ({ properties: parts }) => A.forEach(parts, visitProperty)
        })
      : undefined

  A.forEach(A.flatten(A.fromNullishOr(given.classes)), (input) => visitClass(toClass(input)))
  A.forEach(A.flatten(A.fromNullishOr(given.properties)), (property) => visitProperty(termOf(property)))
  A.forEach(A.flatten(A.fromNullishOr(given.readable)), (rule) => visitClass(rule.kind))
  return { classes: R.fromEntries(classes), properties: R.fromEntries(properties) }
}

/**
 * Gather the listed classes and properties, and every named term they mention, into one ontology. A name stated in
 * several places (an aggregate used bare in one expression, and with `subClassOf` in another) is one term carrying
 * everything said of it.
 *
 * **Example** (The bank's ontology)
 *
 * ```ts
 * export class BankOntology extends Ontology.Graph("Bank", {
 *   namespace: "https://acme.example/bank#",
 *   classes: [Overdrawn, PremiumCustomer],
 *   properties: [HeldBy, Balance]
 * }) {}
 * ```
 *
 * @category constructors
 */
export const make: {
  <Needs = never>(given: Given<Needs>): <const Name extends string>(name: Name) => Ontology<Name, Needs>
  <const Name extends string, Needs = never>(name: Name, given: Given<Needs>): Ontology<Name, Needs>
} = dual(2, <const Name extends string, Needs = never>(name: Name, given: Given<Needs>): Ontology<Name, Needs> =>
  ontologyOf<Name, Needs>({
    name,
    namespace: A.headNonEmpty(A.append(A.fromNullishOr(given.namespace), `urn:${name}#`)),
    ...gather(given),
    readable: R.fromEntries(A.map(A.flatten(A.fromNullishOr(given.readable)), (rule) => [rule.kind.name, rule]))
  })
)
