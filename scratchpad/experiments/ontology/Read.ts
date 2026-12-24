/**
 * Reads of an ontology on behalf of whoever is calling: each applies the ontology's `readable` rules, so a caller sees
 * the individuals they may read and no others, and a kind of thing with no rule is read by nobody. What a reader must
 * not break: a class's definition is evaluated over every fact and the rules only decide which of its individuals are
 * returned, so a class means the same to every caller.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { and, or } from "./Class.ts"
import { kindsOf } from "./Evaluate.ts"
import type { ClassExpression, ClassInput, IndividualOf, PropertyExpression } from "./Expression.ts"
import { domainOf, isDataProperty, rangeOf, termOf, toClass } from "./Expression.ts"
import type { NotListable, StoreError } from "./Store.ts"
import type { Ontology, StoreKey } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"

/**
 * The caller may not read this individual, or the kind has no reading rule.
 *
 * **Details**
 *
 * When a `readable` rule exists, it excludes this individual for the current caller.
 *
 * @see {@link NotReadable.Encoded} for the `_tag` and `kind` fields
 * @category errors
 */
export class NotReadable extends S.TaggedError<NotReadable, { readonly brand: unique symbol }>($I.id("NotReadable"))(
  "NotReadable",
  {
    kind: S.String.pipe(S.annotateKey({ description: "The kind of thing that was asked for" }))
  },
  { description: "The caller may not read this individual, or the kind has no reading rule." }
) {}

export declare namespace NotReadable {
  /**
   * A refusal to read as it is encoded.
   *
   * @see {@link NotReadable} for the schema that checks the `_tag` and `kind` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotReadable"
    readonly kind: string
  }
}

/** What the caller may read of an expression's kinds, as one class expression. */
const readableOf = <Needs>(ontology: Ontology<string, Needs>) =>
  Effect.fn(function* (expression: ClassExpression): Effect.fn.Return<ClassExpression, NotReadable, Needs> {
    const allowed = yield* Effect.forEach(
      kindsOf(ontology, expression),
      (kind) =>
        O.match(R.get(ontology.readable, kind.name), {
          onNone: (): Effect.Effect<ClassExpression, NotReadable, Needs> =>
            Effect.fail(NotReadable.make({ kind: kind.name })),
          onSome: ({ rule }) => Effect.map(rule, (resolved): ClassExpression => and(kind, toClass(resolved)))
        }),
      { concurrency: 1 }
    )
    return yield* A.match(allowed, {
      onEmpty: () => Effect.fail(NotReadable.make({ kind: "an expression of no kind" })),
      onNonEmpty: (all) =>
        Effect.succeed(
          A.reduce(A.tailNonEmpty(all), A.headNonEmpty(all), (union, one): ClassExpression => or(union, one))
        )
    })
  })

/** Fails with `NotReadable` unless the caller may read the individual as one of the expression's kinds. */
const mayRead =
  <Needs>(ontology: Ontology<string, Needs>) =>
  (expression: ClassExpression) =>
    Effect.fn(function* (
      individual: unknown
    ): Effect.fn.Return<void, NotReadable | StoreError, StoreKey<string> | Needs> {
      const store = yield* ontology.Store
      const allowed = yield* readableOf(ontology)(expression)
      if (!(yield* store.has(allowed, individual))) {
        return yield* NotReadable.make({
          kind: A.join(
            A.map(kindsOf(ontology, expression), (kind) => kind.name),
            " or "
          )
        })
      }
    })

/**
 * The individuals of a class the caller may read.
 *
 * **Example** (The overdrawn accounts of whoever is calling)
 *
 * ```ts
 * const accounts = yield* Ontology.members(Overdrawn, BankOntology)
 * ```
 *
 * @category getters
 */
export const members: {
  <Name extends string, Needs>(
    ontology: Ontology<Name, Needs>
  ): <C extends ClassInput<any>>(
    self: C
  ) => Effect.Effect<ReadonlyArray<IndividualOf<C>>, NotReadable | NotListable | StoreError, StoreKey<Name> | Needs>
  <C extends ClassInput<any>, Name extends string, Needs>(
    self: C,
    ontology: Ontology<Name, Needs>
  ): Effect.Effect<ReadonlyArray<IndividualOf<C>>, NotReadable | NotListable | StoreError, StoreKey<Name> | Needs>
} = dual(
  2,
  Effect.fn(function* <Needs>(
    self: ClassInput,
    ontology: Ontology<string, Needs>
  ): Effect.fn.Return<ReadonlyArray<unknown>, NotReadable | NotListable | StoreError, StoreKey<string> | Needs> {
    const store = yield* ontology.Store
    const expression = toClass(self)
    const allowed = yield* readableOf(ontology)(expression)
    return yield* store.members(and(expression, allowed))
  })
)

/**
 * Whether an individual is of a class. Fails with `NotReadable` when the caller may not read the individual, so "not
 * yours" is never taken for "no".
 *
 * @category getters
 */
export const has: {
  <C extends ClassInput<any>, Name extends string, Needs>(
    individual: IndividualOf<C>,
    ontology: Ontology<Name, Needs>
  ): (self: C) => Effect.Effect<boolean, NotReadable | StoreError, StoreKey<Name> | Needs>
  <C extends ClassInput<any>, Name extends string, Needs>(
    self: C,
    individual: IndividualOf<C>,
    ontology: Ontology<Name, Needs>
  ): Effect.Effect<boolean, NotReadable | StoreError, StoreKey<Name> | Needs>
} = dual(
  3,
  Effect.fn(function* <Needs>(
    self: ClassInput,
    individual: unknown,
    ontology: Ontology<string, Needs>
  ): Effect.fn.Return<boolean, NotReadable | StoreError, StoreKey<string> | Needs> {
    const store = yield* ontology.Store
    const expression = toClass(self)
    yield* mayRead(ontology)(expression)(individual)
    return yield* store.has(expression, individual)
  })
)

/**
 * A subject's values of a property. The caller must be allowed to read the subject; values that are individuals are
 * left out unless they may be read too.
 *
 * @category getters
 */
export const values: {
  <D, Name extends string, Needs>(
    subject: D,
    ontology: Ontology<Name, Needs>
  ): <Rng>(
    self: PropertyExpression<D, Rng>
  ) => Effect.Effect<ReadonlyArray<Rng>, NotReadable | StoreError, StoreKey<Name> | Needs>
  <D, Rng, Name extends string, Needs>(
    self: PropertyExpression<D, Rng>,
    subject: NoInfer<D>,
    ontology: Ontology<Name, Needs>
  ): Effect.Effect<ReadonlyArray<Rng>, NotReadable | StoreError, StoreKey<Name> | Needs>
} = dual(
  3,
  Effect.fn(function* <Needs>(
    given: PropertyExpression,
    subject: unknown,
    ontology: Ontology<string, Needs>
  ): Effect.fn.Return<ReadonlyArray<unknown>, NotReadable | StoreError, StoreKey<string> | Needs> {
    const self = termOf(given)
    const store = yield* ontology.Store
    yield* mayRead(ontology)(domainOf(self))(subject)
    const found = yield* store.values(self, subject)
    if (isDataProperty(self)) return found
    const allowed = yield* self.pipe(rangeOf, readableOf(ontology))
    return yield* Effect.filter(found, (value) => store.has(allowed, value))
  })
)

/**
 * The subjects with a value of a property, among those the caller may read.
 *
 * @category getters
 */
export const subjects: {
  <Rng, Name extends string, Needs>(
    value: Rng,
    ontology: Ontology<Name, Needs>
  ): <D>(
    self: PropertyExpression<D, Rng>
  ) => Effect.Effect<ReadonlyArray<D>, NotReadable | StoreError, StoreKey<Name> | Needs>
  <D, Rng, Name extends string, Needs>(
    self: PropertyExpression<D, Rng>,
    value: NoInfer<Rng>,
    ontology: Ontology<Name, Needs>
  ): Effect.Effect<ReadonlyArray<D>, NotReadable | StoreError, StoreKey<Name> | Needs>
} = dual(
  3,
  Effect.fn(function* <Needs>(
    given: PropertyExpression,
    value: unknown,
    ontology: Ontology<string, Needs>
  ): Effect.fn.Return<ReadonlyArray<unknown>, NotReadable | StoreError, StoreKey<string> | Needs> {
    const self = termOf(given)
    const store = yield* ontology.Store
    const allowed = yield* self.pipe(domainOf, readableOf(ontology))
    const found = yield* store.subjects(self, value)
    return yield* Effect.filter(found, (subject) => store.has(allowed, subject))
  })
)
