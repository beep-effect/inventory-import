/**
 * The guards on the split of the thread's graph into a hand-written part and a lifted part (report 14 section 4.4).
 * A question could pass on hand-written triples with the lift never run; these say when a hand-written text has
 * taken over what the lift writes, and when a property that claims the fixture as its evidence is used by none of it.
 *
 * **Details**
 *
 * Do not break: what the lift writes is read from the lifted triples themselves, never from a list kept here, so a
 * record whose marks change moves the guard with it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { Vocabulary } from "@beep/vocabulary/Model"

import type { Triple } from "./Graph.schema.ts"

/**
 * Guard 1: the hand-written triples that state what the lift states. A triple is one only when the lift states that
 * property of that subject, the type included (report 18 section 7). A predicate alone is not enough (decision 171):
 * the lift writes a tenant's `name`, and the fixture writes a person's, whom no record identifies; a fixture may state
 * by hand a property the lift writes on other subjects. None when the hand-written part holds only what no record
 * holds.
 *
 * @category getters
 */
export const overreach: {
  /**
   * Data-last. Detecting a fixture that repeats a lifted statement.
   *
   * **Example** (Detecting a fixture that repeats a lifted statement)
   *
   * ```ts
   * import { overreach } from "./Fixture.rules.ts"
   * import { link } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
   * overreach([triple])([triple]).length // => 1
   * ```
   */
  (lifted: ReadonlyArray<Triple>): (handWritten: ReadonlyArray<Triple>) => ReadonlyArray<Triple>
  /**
   * Data-first. Detecting a fixture that repeats a lifted statement.
   *
   * **Example** (Detecting a fixture that repeats a lifted statement)
   *
   * ```ts
   * import { overreach } from "./Fixture.rules.ts"
   * import { link } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
   * overreach([triple], [triple]).length // => 1
   * ```
   */
  (handWritten: ReadonlyArray<Triple>, lifted: ReadonlyArray<Triple>): ReadonlyArray<Triple>
} = dual(2, (handWritten: ReadonlyArray<Triple>, lifted: ReadonlyArray<Triple>): ReadonlyArray<Triple> => {
  const stated = (triple: Triple): boolean =>
    A.some(lifted, (given) => given.subject === triple.subject && given.predicate === triple.predicate)
  return A.filter(handWritten, stated)
})

/**
 * Guard 3: the keys of the properties that state `evidence: "Fixture"` and are the predicate of no hand-written
 * triple. Gate 5's rule P11 lets such a property go unfilled by any record because the fixture uses it; a key here
 * is a property nothing uses.
 *
 * @category getters
 */
export const unshown: {
  /**
   * Data-last. Checking for missing fixture evidence.
   *
   * **Example** (Checking for missing fixture evidence)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as A from "effect/Array"
   * import { threadContext, threadHandWritten } from "./Thread.rules.ts"
   * import { readTurtle } from "./Turtle.rules.ts"
   * import { unshown } from "./Fixture.rules.ts"
   *
   * const { vocabulary } = await Effect.runPromise(threadContext)
   * const written = await Effect.runPromise(readTurtle(vocabulary.base, threadHandWritten))
   * A.contains(unshown([])(vocabulary), "membershipOf") // => true
   * A.contains(unshown(written)(vocabulary), "membershipOf") // => false
   * ```
   */
  (handWritten: ReadonlyArray<Triple>): (vocabulary: Vocabulary) => ReadonlyArray<string>
  /**
   * Data-first. Checking for missing fixture evidence.
   *
   * **Example** (Checking for missing fixture evidence)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as A from "effect/Array"
   * import { threadContext, threadHandWritten } from "./Thread.rules.ts"
   * import { readTurtle } from "./Turtle.rules.ts"
   * import { unshown } from "./Fixture.rules.ts"
   *
   * const { vocabulary } = await Effect.runPromise(threadContext)
   * const written = await Effect.runPromise(readTurtle(vocabulary.base, threadHandWritten))
   * A.contains(unshown(vocabulary, []), "membershipOf") // => true
   * A.contains(unshown(vocabulary, written), "membershipOf") // => false
   * ```
   */
  (vocabulary: Vocabulary, handWritten: ReadonlyArray<Triple>): ReadonlyArray<string>
} = dual(2, (vocabulary: Vocabulary, handWritten: ReadonlyArray<Triple>): ReadonlyArray<string> => {
  const stated = A.map(handWritten, (triple) => triple.predicate)
  const claiming = A.filter(
    [...R.toEntries(vocabulary.objectProperties), ...R.toEntries(vocabulary.datatypeProperties)],
    ([, property]) => O.contains(property.evidence, "Fixture")
  )
  return A.filter(
    A.map(claiming, ([key]) => key),
    (key) => !A.contains(stated, `${vocabulary.namespace}${key}`)
  )
})
