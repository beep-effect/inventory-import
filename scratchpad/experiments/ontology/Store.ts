/**
 * Where an ontology's facts are kept and its expressions answered. A store is a Layer, so the database behind it can
 * change without anything else changing. A store's own reads apply no `readable` rule: they are for what acts as the
 * system, and what acts for someone reads through `Ontology.members` and its siblings. What a reader must not break:
 * every store reads each term it is handed through `termOf`, and answers as `MemoryStore` does.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, memoize } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { Evaluation, Facts, Violation } from "./Evaluate.ts"
import { evaluate } from "./Evaluate.ts"
import type { ClassExpression, NamedClass, NamedProperty, PropertyExpression } from "./Expression.ts"
import { keyOf, termOf } from "./Expression.ts"
import type { Ontology, StoreKey } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"

/**
 * The store could not be reached, or refused a call.
 *
 * @see {@link StoreError.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class StoreError extends S.TaggedError<StoreError, { readonly brand: unique symbol }>($I.id("StoreError"))(
  "StoreError",
  {
    message: S.String.pipe(S.annotateKey({ description: "What the store was asked, and how it refused" })),
    cause: S.optionalKey(S.Defect({ includeStack: true })).pipe(
      S.annotateKey({ description: "What the database or its driver failed with" })
    )
  },
  { description: "The store could not be reached, or refused a call." }
) {}

export declare namespace StoreError {
  /**
   * A store error as it is encoded.
   *
   * @see {@link StoreError} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StoreError"
    readonly message: string
    readonly cause?: unknown
  }
}

/**
 * The expression describes individuals without naming any, so its members cannot be listed.
 *
 * **Details**
 *
 * A datatype or complement alone does not identify individuals. Intersect the expression with a class whose
 * members can be listed.
 *
 * @see {@link NotListable.Encoded} for the `_tag` field
 * @category errors
 */
export class NotListable extends S.TaggedError<NotListable, { readonly brand: unique symbol }>($I.id("NotListable"))(
  "NotListable",
  {},
  { description: "The expression describes individuals without naming any, so its members cannot be listed." }
) {}

export declare namespace NotListable {
  /**
   * A refusal to list as it is encoded.
   *
   * @see {@link NotListable} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotListable"
  }
}

/**
 * The answers an ontology's expressions have over its facts.
 *
 * @category models
 */
export interface StoreReads {
  /** The individuals of a class. */
  readonly members: (expression: ClassExpression) => Effect.Effect<ReadonlyArray<unknown>, StoreError | NotListable>
  /** Whether an individual, or a data value, is of a class. */
  readonly has: {
    (individual: unknown): (expression: ClassExpression) => Effect.Effect<boolean, StoreError>
    (expression: ClassExpression, individual: unknown): Effect.Effect<boolean, StoreError>
  }
  /** A subject's values of a property. */
  readonly values: {
    (subject: unknown): (property: PropertyExpression) => Effect.Effect<ReadonlyArray<unknown>, StoreError>
    (property: PropertyExpression, subject: unknown): Effect.Effect<ReadonlyArray<unknown>, StoreError>
  }
  /** The subjects with a value of a property. */
  readonly subjects: {
    (value: unknown): (property: PropertyExpression) => Effect.Effect<ReadonlyArray<unknown>, StoreError>
    (property: PropertyExpression, value: unknown): Effect.Effect<ReadonlyArray<unknown>, StoreError>
  }
  /** Every rule of the ontology the facts break. */
  readonly violations: Effect.Effect<ReadonlyArray<Violation>, StoreError>
}

/**
 * An ontology's facts, and the answers its expressions have over them.
 *
 * @category models
 */
export interface Store extends StoreReads {
  /** State a pair of a property. For a functional property it replaces the subject's value; otherwise it adds one. */
  readonly assert: {
    (subject: unknown, value: unknown): (property: NamedProperty<string, any, any>) => Effect.Effect<void, StoreError>
    (property: NamedProperty<string, any, any>, subject: unknown, value: unknown): Effect.Effect<void, StoreError>
  }
  /** Take back one pair of a property, or every pair of the subject when `value` is None. */
  readonly retract: {
    (
      subject: unknown,
      value: O.Option<unknown>
    ): (property: NamedProperty<string, any, any>) => Effect.Effect<void, StoreError>
    (
      property: NamedProperty<string, any, any>,
      subject: unknown,
      value: O.Option<unknown>
    ): Effect.Effect<void, StoreError>
  }
  /** State that an individual is of a named class. */
  readonly declare: {
    (individual: unknown): (cls: NamedClass<string, any>) => Effect.Effect<void, StoreError>
    (cls: NamedClass<string, any>, individual: unknown): Effect.Effect<void, StoreError>
  }
  /** Take back that an individual is of a named class. */
  readonly undeclare: {
    (individual: unknown): (cls: NamedClass<string, any>) => Effect.Effect<void, StoreError>
    (cls: NamedClass<string, any>, individual: unknown): Effect.Effect<void, StoreError>
  }
}

/**
 * The answers over an evaluation of the facts, which `evaluation` makes when each answer is asked for.
 *
 * @category constructors
 * @internal
 */
export const readsOver = (evaluation: Effect.Effect<Evaluation, StoreError>): StoreReads => {
  const members: StoreReads["members"] = (expression) =>
    Effect.flatMap(evaluation, (answers) =>
      answers.members(expression).pipe(
        Effect.fromOption,
        Effect.mapError(() => NotListable.make({}))
      )
    )
  const has: StoreReads["has"] = dual(2, (expression: ClassExpression, individual: unknown) =>
    Effect.map(evaluation, (answers) => answers.has(expression, individual))
  )
  const values: StoreReads["values"] = dual(2, (property: PropertyExpression, subject: unknown) =>
    Effect.map(evaluation, (answers) => answers.values(property, subject))
  )
  const subjects: StoreReads["subjects"] = dual(2, (property: PropertyExpression, value: unknown) =>
    Effect.map(evaluation, (answers) => answers.subjects(property, value))
  )
  const violations: StoreReads["violations"] = Effect.map(evaluation, (answers) => answers.violations())
  return { members, has, values, subjects, violations }
}

/**
 * A store that reads every term it is handed through `termOf`, so a class declared from a term is the term.
 *
 * @category combinators
 * @internal
 */
export const ofTerms = (store: Store): Store => ({
  assert: dual(3, (property: NamedProperty<string, any, any>, subject: unknown, value: unknown) =>
    store.assert(termOf(property), subject, value)
  ),
  retract: dual(3, (property: NamedProperty<string, any, any>, subject: unknown, value: O.Option<unknown>) =>
    store.retract(termOf(property), subject, value)
  ),
  declare: dual(2, (cls: NamedClass<string, any>, individual: unknown) => store.declare(termOf(cls), individual)),
  undeclare: dual(2, (cls: NamedClass<string, any>, individual: unknown) => store.undeclare(termOf(cls), individual)),
  members: (expression) => store.members(termOf(expression)),
  has: dual(2, (expression: ClassExpression, individual: unknown) => store.has(termOf(expression), individual)),
  values: dual(2, (property: PropertyExpression, subject: unknown) => store.values(termOf(property), subject)),
  subjects: dual(2, (property: PropertyExpression, value: unknown) => store.subjects(termOf(property), value)),
  violations: store.violations
})

/** One pair of a property, from a subject to a value. */
type Pair = readonly [subject: unknown, value: unknown]

/** The facts as they are at one moment: a write makes a new one. */
class Moment {}

/** The entries under a key of a map of maps, made empty the first time the key is asked for. */
const slot =
  <V>(index: MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, V>>) =>
  (key: string): MutableHashMap.MutableHashMap<string, V> => {
    const found = MutableHashMap.get(index, key)
    if (O.isSome(found)) return found.value
    const made = MutableHashMap.empty<string, V>()
    MutableHashMap.set(index, key, made)
    return made
  }

/**
 * A store that keeps an ontology's facts in memory and evaluates every expression over them. It is the reference a
 * database-backed store must agree with, and what tests run on. Its facts are gone when its Layer is.
 *
 * **Example** (Provide an ontology's store)
 *
 * ```ts
 * program.pipe(Effect.provide(Ontology.MemoryStore(BankOntology)))
 * ```
 *
 * @category layers
 */
export const MemoryStore = <Name extends string>(ontology: Ontology<Name, any>): Layer.Layer<StoreKey<Name>> =>
  Layer.sync(ontology.Store, (): Store => {
    const pairs = MutableHashMap.empty<
      string,
      MutableHashMap.MutableHashMap<string, MutableHashMap.MutableHashMap<string, Pair>>
    >()
    const individuals = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<string, unknown>>()
    const facts: Facts = {
      pairs: (property) =>
        pairs.pipe(
          MutableHashMap.get(property),
          A.fromOption,
          A.flatMap((subjects) =>
            subjects.pipe(
              MutableHashMap.values,
              A.fromIterable,
              A.flatMap((values) => values.pipe(MutableHashMap.values, A.fromIterable))
            )
          )
        ),
      individuals: (cls) =>
        individuals.pipe(
          MutableHashMap.get(cls),
          A.fromOption,
          A.flatMap((members) => members.pipe(MutableHashMap.values, A.fromIterable))
        )
    }
    // The answers over the facts as they are now, made again after every write.
    const now = MutableRef.make(new Moment())
    const answers = memoize<Moment, Evaluation>(() => evaluate(ontology, facts))
    const evaluation = (): Evaluation => now.pipe(MutableRef.get, answers)
    const write = (change: () => void) =>
      Effect.sync(() => {
        change()
        MutableRef.set(now, new Moment())
      })
    return ofTerms({
      assert: dual(3, (property: NamedProperty<string, any, any>, subject: unknown, value: unknown) =>
        write(() => {
          const values = slot(slot(pairs)(property.name))(keyOf(subject))
          if (A.contains(property.characteristics, "Functional")) MutableHashMap.clear(values)
          MutableHashMap.set(values, keyOf(value), [subject, value] as const)
        })
      ),
      retract: dual(3, (property: NamedProperty<string, any, any>, subject: unknown, value: O.Option<unknown>) =>
        write(() => {
          const subjects = MutableHashMap.get(pairs, property.name)
          O.match(value, {
            onNone: () => O.map(subjects, MutableHashMap.remove(keyOf(subject))),
            onSome: (one) =>
              subjects.pipe(O.flatMap(MutableHashMap.get(keyOf(subject))), O.map(MutableHashMap.remove(keyOf(one))))
          })
        })
      ),
      declare: dual(2, (cls: NamedClass<string, any>, individual: unknown) =>
        write(() => {
          MutableHashMap.set(slot(individuals)(cls.name), keyOf(individual), individual)
        })
      ),
      undeclare: dual(2, (cls: NamedClass<string, any>, individual: unknown) =>
        write(() => {
          individuals.pipe(MutableHashMap.get(cls.name), O.map(MutableHashMap.remove(keyOf(individual))))
        })
      ),
      ...readsOver(Effect.sync(evaluation))
    })
  })
