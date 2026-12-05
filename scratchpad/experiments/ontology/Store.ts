/**
 * Where an ontology's facts are kept and its expressions answered. A store
 * is a Layer, so the database behind it can change without anything else
 * changing.
 *
 * A store's own reads apply no `readable` rule: they are for what acts as
 * the system. What acts for someone reads through `Ontology.members` and
 * its siblings.
 *
 * @module
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import type { Evaluation, Violation } from "./Evaluate.ts"
import { evaluate } from "./Evaluate.ts"
import type { ClassExpression, NamedClass, NamedProperty, PropertyExpression } from "./Expression.ts"
import { keyOf, termOf } from "./Expression.ts"
import type { Ontology, StoreKey } from "./Vocabulary.ts"

/** The store could not be reached, or refused a call. */
export class StoreError extends S.TaggedError<StoreError, { readonly brand: unique symbol }>()("StoreError", {
  message: S.String,
  cause: S.optionalKey(S.Unknown)
}) {}

/**
 * The expression describes individuals without naming any, so its members
 * cannot be listed: a datatype or a complement on its own. Intersect it
 * with a class that can be.
 */
export class NotListable extends S.TaggedError<NotListable, { readonly brand: unique symbol }>()("NotListable", {}) {}

/** An ontology's facts, and the answers its expressions have over them. */
export interface Store {
  /**
   * State a pair of a property. For a functional property it replaces the
   * subject's value; otherwise it adds one.
   */
  readonly assert: (
    property: NamedProperty<string, any, any>,
    subject: unknown,
    value: unknown
  ) => Effect.Effect<void, StoreError>
  /** Take back one pair of a property, or every pair of the subject when `value` is left out. */
  readonly retract: (
    property: NamedProperty<string, any, any>,
    subject: unknown,
    value?: unknown
  ) => Effect.Effect<void, StoreError>
  /** State that an individual is of a named class. */
  readonly declare: (cls: NamedClass<string, any>, individual: unknown) => Effect.Effect<void, StoreError>
  /** Take back that an individual is of a named class. */
  readonly undeclare: (cls: NamedClass<string, any>, individual: unknown) => Effect.Effect<void, StoreError>
  /** The individuals of a class. */
  readonly members: (expression: ClassExpression) => Effect.Effect<ReadonlyArray<unknown>, StoreError | NotListable>
  /** Whether an individual, or a data value, is of a class. */
  readonly has: (expression: ClassExpression, individual: unknown) => Effect.Effect<boolean, StoreError>
  /** A subject's values of a property. */
  readonly values: (property: PropertyExpression, subject: unknown) => Effect.Effect<ReadonlyArray<unknown>, StoreError>
  /** The subjects with a value of a property. */
  readonly subjects: (property: PropertyExpression, value: unknown) => Effect.Effect<ReadonlyArray<unknown>, StoreError>
  /** Every rule of the ontology the facts break. */
  readonly violations: Effect.Effect<ReadonlyArray<Violation>, StoreError>
}

/**
 * A store that reads every term it is handed through `termOf`, so a class
 * declared from a term is the term.
 *
 * @internal
 */
export const ofTerms = (store: Store): Store => ({
  assert: (property, subject, value) => store.assert(termOf(property), subject, value),
  retract: (property, subject, value) => store.retract(termOf(property), subject, value),
  declare: (cls, individual) => store.declare(termOf(cls), individual),
  undeclare: (cls, individual) => store.undeclare(termOf(cls), individual),
  members: (expression) => store.members(termOf(expression)),
  has: (expression, individual) => store.has(termOf(expression), individual),
  values: (property, subject) => store.values(termOf(property), subject),
  subjects: (property, value) => store.subjects(termOf(property), value),
  violations: store.violations
})

/**
 * A store that keeps an ontology's facts in memory and evaluates every
 * expression over them. It is the reference a database-backed store must
 * agree with, and what tests run on. Its facts are gone when its Layer is.
 *
 * **Example:** Provide an ontology's store
 * ```typescript
 * program.pipe(Effect.provide(Ontology.MemoryStore(BankOntology)));
 * ```
 *
 * @layer
 * @provides Ontology.Store
 */
export const MemoryStore = <Name extends string>(ontology: Ontology<Name, any>): Layer.Layer<StoreKey<Name>> =>
  Layer.sync(ontology.Store, (): Store => {
    const pairs = new Map<string, Map<string, Map<string, readonly [unknown, unknown]>>>()
    const individuals = new Map<string, Map<string, unknown>>()
    // The answers over the facts as they are now, dropped on every write.
    let current: Evaluation | undefined
    const evaluation = (): Evaluation =>
      (current ??= evaluate(ontology, {
        pairs: (property) => A.flatMap([...(pairs.get(property)?.values() ?? [])], (values) => [...values.values()]),
        individuals: (cls) => individuals.get(cls)?.values() ?? []
      }))
    const write = (change: () => void) =>
      Effect.sync(() => {
        change()
        current = undefined
      })
    const of = <V>(map: Map<string, Map<string, V>>, key: string): Map<string, V> => {
      let found = map.get(key)
      if (found === undefined) map.set(key, (found = new Map()))
      return found
    }
    return ofTerms({
      assert: (property, subject, value) =>
        write(() => {
          const values = of(of(pairs, property.name), keyOf(subject))
          if (A.contains(property.characteristics, "Functional")) values.clear()
          values.set(keyOf(value), [subject, value])
        }),
      retract: (property, subject, value) =>
        write(() => {
          const subjects = pairs.get(property.name)
          if (value === undefined) subjects?.delete(keyOf(subject))
          else subjects?.get(keyOf(subject))?.delete(keyOf(value))
        }),
      declare: (cls, individual) => write(() => void of(individuals, cls.name).set(keyOf(individual), individual)),
      undeclare: (cls, individual) => write(() => void individuals.get(cls.name)?.delete(keyOf(individual))),
      members: (expression) =>
        Effect.suspend(() => {
          const members = evaluation().members(expression)
          return members === undefined ? Effect.fail(NotListable.make({})) : Effect.succeed(members)
        }),
      has: (expression, individual) => Effect.sync(() => evaluation().has(expression, individual)),
      values: (property, subject) => Effect.sync(() => evaluation().values(property, subject)),
      subjects: (property, value) => Effect.sync(() => evaluation().subjects(property, value)),
      violations: Effect.sync(() => evaluation().violations())
    })
  })
