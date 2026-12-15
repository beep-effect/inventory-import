/**
 * One effectful arrow for NLP operations: a named `A -> Effect<B, E, R>`.
 *
 * **Details**
 *
 * Operations form a Kleisli category at a fixed error and requirement channel: {@link compose} is associative and a
 * {@link pure} identity is its unit. Every combinator suspends its components' `run`, so building a composite runs no
 * user code and a component that throws when called is a defect of the composite's effect. Only a {@link Pure} arrow
 * commutes with every other operation; {@link commute} is the one interchange and accepts only a `Pure` witness.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import type { TermIri } from "@beep/rdf/Term"

/**
 * A named effectful arrow from `A` to `B`.
 *
 * **Example** (Declare a counting operation)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 * import type { Operation } from "@beep/nlp-processing/Operation"
 *
 * const count: Operation<string, number> = {
 *   name: TermIri.make(iri("operation:Tokenize")),
 *   run: (text) => Effect.succeed(text.length)
 * }
 *
 * Effect.runSync(count.run("abc"))
 * // => 3
 * ```
 *
 * @category models
 */
export interface Operation<A, B, E = never, R = never> {
  readonly name: TermIri
  readonly run: (input: A) => Effect.Effect<B, E, R>
}

/**
 * The brand key only {@link pure} sets on an operation.
 *
 * **Example** (Read the brand key)
 *
 * ```ts
 * import { PureTypeId } from "@beep/nlp-processing/Operation"
 *
 * PureTypeId
 * // => "~@beep/nlp-processing/Operation/Pure"
 * ```
 *
 * @category constants
 */
export const PureTypeId = "~@beep/nlp-processing/Operation/Pure" as const

/**
 * The type of {@link PureTypeId}.
 *
 * @category models
 */
export type PureTypeId = typeof PureTypeId

/**
 * An operation built by {@link pure} from a total function.
 *
 * **Details**
 *
 * The brand is what lets {@link commute} reorder it; no effectful arrow can carry it, because only {@link pure} sets
 * it.
 *
 * @category models
 */
export interface Pure<A, B> extends Operation<A, B> {
  readonly [PureTypeId]: PureTypeId
}

/**
 * Lift a total function into a {@link Pure} operation.
 *
 * **Details**
 *
 * The run is `Effect.sync(() => f(input))`, so a throwing `f` is a defect inside the effect rather than an exception
 * at call time.
 *
 * **Example** (Lift a string length)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 * import { pure } from "@beep/nlp-processing/Operation"
 *
 * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
 *
 * Effect.runSync(length.run("word"))
 * // => 4
 * ```
 *
 * @category constructors
 */
export const pure = <A, B>(spec: { readonly name: TermIri; readonly f: (input: A) => B }): Pure<A, B> => ({
  [PureTypeId]: PureTypeId,
  name: spec.name,
  run: (input) => Effect.sync(() => spec.f(input))
})

/**
 * Kleisli composition at a fixed error and requirement channel.
 *
 * **Details**
 *
 * The composite runs `self`, then `that` on its value, and takes the name given.
 *
 * @category combinators
 */
export const compose: {
  /**
   * Data-last: the second arrow and the composite's name first, for a pipe.
   *
   * **Example** (Exclaim then count, in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { compose, pure } from "@beep/nlp-processing/Operation"
   *
   * const exclaim = pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => `${text}!` })
   * const count = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   * const both = pipe(exclaim, compose(count, TermIri.make(iri("operation:Tokenize"))))
   *
   * Effect.runSync(both.run("ab"))
   * // => 3
   * ```
   */
  <B, C, E, R>(that: Operation<B, C, E, R>, name: TermIri): <A>(self: Operation<A, B, E, R>) => Operation<A, C, E, R>
  /**
   * Data-first: both arrows and the composite's name.
   *
   * **Example** (Exclaim then count)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { compose, pure } from "@beep/nlp-processing/Operation"
   *
   * const exclaim = pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => `${text}!` })
   * const count = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   *
   * Effect.runSync(compose(exclaim, count, TermIri.make(iri("operation:Tokenize"))).run("ab"))
   * // => 3
   * ```
   */
  <A, B, C, E, R>(self: Operation<A, B, E, R>, that: Operation<B, C, E, R>, name: TermIri): Operation<A, C, E, R>
} = dual(
  3,
  <A, B, C, E, R>(self: Operation<A, B, E, R>, that: Operation<B, C, E, R>, name: TermIri): Operation<A, C, E, R> => ({
    name,
    run: (input) =>
      Effect.suspend(() => self.run(input)).pipe(Effect.flatMap((value) => Effect.suspend(() => that.run(value))))
  })
)

/**
 * Map the value of an operation with a total function, keeping its name.
 *
 * @category combinators
 */
export const map: {
  /**
   * Data-last: the function first, for a pipe.
   *
   * **Example** (Double a length, in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { map, pure } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   *
   * Effect.runSync(pipe(length, map((n: number) => n * 2)).run("abc"))
   * // => 6
   * ```
   */
  <B, C>(f: (value: B) => C): <A, E, R>(self: Operation<A, B, E, R>) => Operation<A, C, E, R>
  /**
   * Data-first: the operation and the function.
   *
   * **Example** (Double a length)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { map, pure } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   *
   * Effect.runSync(map(length, (n) => n * 2).run("abc"))
   * // => 6
   * ```
   */
  <A, B, C, E, R>(self: Operation<A, B, E, R>, f: (value: B) => C): Operation<A, C, E, R>
} = dual(2, <A, B, C, E, R>(self: Operation<A, B, E, R>, f: (value: B) => C): Operation<A, C, E, R> => ({
  name: self.name,
  run: (input) => Effect.suspend(() => self.run(input)).pipe(Effect.map(f))
}))

/**
 * Run two operations on the same input, left first, and pair their values.
 *
 * @category combinators
 */
export const product: {
  /**
   * Data-last: the right arrow and the composite's name first, for a pipe.
   *
   * **Example** (Pair a length and an exclamation, in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { product, pure } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   * const exclaim = pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => `${text}!` })
   *
   * Effect.runSync(pipe(length, product(exclaim, length.name)).run("ab"))
   * // => [2, "ab!"]
   * ```
   */
  <A, C, E, R>(
    that: Operation<A, C, E, R>,
    name: TermIri
  ): <B>(self: Operation<A, B, E, R>) => Operation<A, readonly [B, C], E, R>
  /**
   * Data-first: both arrows and the composite's name.
   *
   * **Example** (Pair a length and an exclamation)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { product, pure } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   * const exclaim = pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => `${text}!` })
   *
   * Effect.runSync(product(length, exclaim, length.name).run("ab"))
   * // => [2, "ab!"]
   * ```
   */
  <A, B, C, E, R>(
    self: Operation<A, B, E, R>,
    that: Operation<A, C, E, R>,
    name: TermIri
  ): Operation<A, readonly [B, C], E, R>
} = dual(
  3,
  <A, B, C, E, R>(
    self: Operation<A, B, E, R>,
    that: Operation<A, C, E, R>,
    name: TermIri
  ): Operation<A, readonly [B, C], E, R> => ({
    name,
    run: (input) =>
      Effect.all([Effect.suspend(() => self.run(input)), Effect.suspend(() => that.run(input))], { concurrency: 1 })
  })
)

/**
 * Run `q` before the pure `p` and return the pair in {@link product} order.
 *
 * **Details**
 *
 * This is the interchange a caller may claim only with a {@link Pure} witness: for a pure `p`, `commute(p, q)`
 * observes the same as `product(p, q)`.
 *
 * @category combinators
 */
export const commute: {
  /**
   * Data-last: the effectful arrow and the composite's name first, for a pipe.
   *
   * **Example** (Reorder around a pure witness, in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { commute, pure } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   * const exclaim = pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => `${text}!` })
   *
   * Effect.runSync(pipe(length, commute(exclaim, length.name)).run("ab"))
   * // => [2, "ab!"]
   * ```
   */
  <A, C, E, R>(q: Operation<A, C, E, R>, name: TermIri): <B>(p: Pure<A, B>) => Operation<A, readonly [B, C], E, R>
  /**
   * Data-first: the pure witness, the effectful arrow and the composite's name.
   *
   * **Example** (Reorder around a pure witness)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { commute, pure } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   * const exclaim = pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => `${text}!` })
   *
   * Effect.runSync(commute(length, exclaim, length.name).run("ab"))
   * // => [2, "ab!"]
   * ```
   */
  <A, B, C, E, R>(p: Pure<A, B>, q: Operation<A, C, E, R>, name: TermIri): Operation<A, readonly [B, C], E, R>
} = dual(
  3,
  <A, B, C, E, R>(p: Pure<A, B>, q: Operation<A, C, E, R>, name: TermIri): Operation<A, readonly [B, C], E, R> => ({
    name,
    run: (input) =>
      Effect.zipWith(
        Effect.suspend(() => q.run(input)),
        Effect.suspend(() => p.run(input)),
        (c, b): readonly [B, C] => [b, c]
      )
  })
)

/**
 * Run an operation over every element, left to right, one at a time.
 *
 * @category combinators
 */
export const traverse: {
  /**
   * Data-last: the composite's name first, for a pipe.
   *
   * **Example** (Measure every line, in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { pure, traverse } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   *
   * Effect.runSync(pipe(length, traverse(length.name)).run(["a", "bc"]))
   * // => [1, 2]
   * ```
   */
  (name: TermIri): <A, B, E, R>(self: Operation<A, B, E, R>) => Operation<ReadonlyArray<A>, ReadonlyArray<B>, E, R>
  /**
   * Data-first: the operation and the composite's name.
   *
   * **Example** (Measure every line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   * import { pure, traverse } from "@beep/nlp-processing/Operation"
   *
   * const length = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
   *
   * Effect.runSync(traverse(length, length.name).run(["a", "bc"]))
   * // => [1, 2]
   * ```
   */
  <A, B, E, R>(self: Operation<A, B, E, R>, name: TermIri): Operation<ReadonlyArray<A>, ReadonlyArray<B>, E, R>
} = dual(
  2,
  <A, B, E, R>(self: Operation<A, B, E, R>, name: TermIri): Operation<ReadonlyArray<A>, ReadonlyArray<B>, E, R> => ({
    name,
    run: (inputs) => Effect.forEach(inputs, (input) => Effect.suspend(() => self.run(input)), { concurrency: 1 })
  })
)
