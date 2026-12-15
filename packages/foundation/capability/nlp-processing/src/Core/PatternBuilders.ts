/**
 * Builders for patterns and their elements, the helpers that read and reshape a pattern, and patches that rewrite its
 * literal elements.
 *
 * **Details**
 *
 * Every element builder takes its choices either as one array or as separate arguments. A builder throws when the
 * choices do not make a valid element: a literal builder given only part-of-speech tags or entity types, or any builder
 * given only empty choices. A change to a pattern's elements drops its mark, since the marked positions no longer mean
 * the same elements.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import { dual, identity, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { MarkRange, NamedEntityType, PatternElement, UniversalPOSTag } from "./Pattern.schema.ts"
import { EntityPatternElement, LiteralPatternElement, POSPatternElement, Pattern } from "./Pattern.schema.ts"

type LiteralReplacer = (values: ReadonlyArray<string>) => PatternElement

type MakePart = string | ReadonlyArray<PatternElement>

const flattenChoices = <C extends string>(choices: ReadonlyArray<C | ReadonlyArray<C>>): ReadonlyArray<C> =>
  A.flatMap(choices, (choice) => (P.isString(choice) ? A.of(choice) : choice))

const plainChoices = (choices: ReadonlyArray<string | ReadonlyArray<string>>): ReadonlyArray<string> =>
  A.filter(flattenChoices(choices), Str.isNonEmpty)

// The lone empty choice stands in for no choices at all, so the element's own check refuses it as before.
const choicesOrBlank = <C extends string>(choices: ReadonlyArray<C>): readonly [C | "", ...ReadonlyArray<C | "">] =>
  A.isReadonlyArrayNonEmpty(choices) ? choices : [""]

const toElements = (pattern: Pattern): ReadonlyArray<PatternElement> => Chunk.toReadonlyArray(pattern.elements)

const makePattern = ({
  elements,
  id
}: {
  readonly elements: ReadonlyArray<PatternElement>
  readonly id: string
}): Pattern =>
  Pattern.make({
    elements: Chunk.fromIterable(elements),
    id: Pattern.Id(id)
  })

const withElements = ({
  elements,
  pattern
}: {
  readonly elements: Chunk.Chunk<PatternElement>
  readonly pattern: Pattern
}): Pattern => Pattern.make({ elements, id: pattern.id, mark: O.none() })

const isElementList = (part: MakePart): part is ReadonlyArray<PatternElement> => !P.isString(part)

// The identifier and the elements may come in either order; a missing identifier is refused by `Pattern.Id`.
const makeFromParts = (first: MakePart, second: MakePart): Pattern =>
  makePattern({
    elements: pipe([first, second], A.findFirst(isElementList), O.getOrElse(A.empty<PatternElement>)),
    id: pipe(
      [first, second],
      A.findFirst(P.isString),
      O.getOrElse(() => Str.empty)
    )
  })

/**
 * A part-of-speech element matching any of the given tags; an empty tag makes the element optional.
 *
 * **Example** (Matching an adjective or a noun)
 *
 * ```ts
 * import { pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * pos("ADJ", "NOUN").value // => ["ADJ", "NOUN"]
 * pos(["ADJ", "NOUN"]).value // => ["ADJ", "NOUN"]
 * ```
 *
 * @category constructors
 */
export function pos(...tags: ReadonlyArray<UniversalPOSTag | "">): POSPatternElement
export function pos(tags: ReadonlyArray<UniversalPOSTag | "">): POSPatternElement
export function pos(...choices: ReadonlyArray<UniversalPOSTag | "" | ReadonlyArray<UniversalPOSTag | "">>) {
  return POSPatternElement.make({ value: choicesOrBlank(flattenChoices(choices)) })
}

/**
 * An entity element matching any of the given entity types; an empty type makes the element optional.
 *
 * **Example** (Matching a date or a time)
 *
 * ```ts
 * import { entity } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * entity("DATE", "TIME").value // => ["DATE", "TIME"]
 * ```
 *
 * @category constructors
 */
export function entity(...types: ReadonlyArray<NamedEntityType | "">): EntityPatternElement
export function entity(types: ReadonlyArray<NamedEntityType | "">): EntityPatternElement
export function entity(...choices: ReadonlyArray<NamedEntityType | "" | ReadonlyArray<NamedEntityType | "">>) {
  return EntityPatternElement.make({ value: choicesOrBlank(flattenChoices(choices)) })
}

/**
 * A literal element matching any of the given words; empty words are dropped.
 *
 * **Gotchas**
 *
 * A literal whose only words are part-of-speech tags or entity types throws, since its bracket form would read as
 * another kind of element.
 *
 * **Example** (Matching either of two words)
 *
 * ```ts
 * import { literal } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * literal("Apple", "", "Google").value // => ["Apple", "Google"]
 * ```
 *
 * @category constructors
 */
export function literal(...values: ReadonlyArray<string>): LiteralPatternElement
export function literal(values: ReadonlyArray<string>): LiteralPatternElement
export function literal(...choices: ReadonlyArray<string | ReadonlyArray<string>>) {
  return LiteralPatternElement.make({ value: choicesOrBlank(plainChoices(choices)) })
}

/**
 * A part-of-speech element that may also match nothing.
 *
 * **Example** (An optional determiner)
 *
 * ```ts
 * import { optionalPos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * optionalPos("DET").value // => ["", "DET"]
 * ```
 *
 * @category constructors
 */
export function optionalPos(...tags: ReadonlyArray<UniversalPOSTag>): POSPatternElement
export function optionalPos(tags: ReadonlyArray<UniversalPOSTag>): POSPatternElement
export function optionalPos(...choices: ReadonlyArray<UniversalPOSTag | ReadonlyArray<UniversalPOSTag>>) {
  return POSPatternElement.make({ value: A.prepend(flattenChoices<UniversalPOSTag | "">(choices), "") })
}

/**
 * An entity element that may also match nothing.
 *
 * **Example** (An optional email address)
 *
 * ```ts
 * import { optionalEntity } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * optionalEntity("EMAIL").value // => ["", "EMAIL"]
 * ```
 *
 * @category constructors
 */
export function optionalEntity(...types: ReadonlyArray<NamedEntityType>): EntityPatternElement
export function optionalEntity(types: ReadonlyArray<NamedEntityType>): EntityPatternElement
export function optionalEntity(...choices: ReadonlyArray<NamedEntityType | ReadonlyArray<NamedEntityType>>) {
  return EntityPatternElement.make({ value: A.prepend(flattenChoices<NamedEntityType | "">(choices), "") })
}

/**
 * A literal element that may also match nothing; empty words are dropped.
 *
 * **Example** (An optional article)
 *
 * ```ts
 * import { optionalLiteral } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * optionalLiteral("the").value // => ["", "the"]
 * ```
 *
 * @category constructors
 */
export function optionalLiteral(...values: ReadonlyArray<string>): LiteralPatternElement
export function optionalLiteral(values: ReadonlyArray<string>): LiteralPatternElement
export function optionalLiteral(...choices: ReadonlyArray<string | ReadonlyArray<string>>) {
  return LiteralPatternElement.make({ value: A.prepend(plainChoices(choices), "") })
}

/**
 * Makes a pattern from an identifier and its elements, given in either order.
 *
 * @category constructors
 */
export const make: {
  /**
   * Data-first: the identifier and the elements in one call, in either order.
   *
   * **Example** (Making a pattern)
   *
   * ```ts
   * import { length, literal, make } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(make("company", [literal("Acme")])) // => 1
   * ```
   */
  (id: string, elements: ReadonlyArray<PatternElement>): Pattern
  /**
   * Data-last: the identifier first, giving a function over element lists.
   *
   * **Example** (Making patterns from element lists)
   *
   * ```ts
   * import { literal, make } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * make("company")([literal("Acme")]).id // => "company"
   * ```
   */
  (id: string): (elements: ReadonlyArray<PatternElement>) => Pattern
} = dual(
  (args) => Num.isGreaterThanOrEqualTo(args.length, 2),
  (first: MakePart, second: MakePart): Pattern => makeFromParts(first, second)
)

/**
 * Marks a span of the pattern's elements.
 *
 * @category combinators
 */
export const withMark: {
  /**
   * Data-first: the pattern and the range in one call.
   *
   * **Example** (Marking the first two elements)
   *
   * ```ts
   * import { hasMark, make, pos, withMark } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * hasMark(withMark(make("pair", [pos("ADJ"), pos("NOUN")]), [0, 1])) // => true
   * ```
   */
  (pattern: Pattern, mark: MarkRange): Pattern
  /**
   * Data-last: the range first, giving a function over patterns.
   *
   * **Example** (Marking in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { hasMark, make, pos, withMark } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * hasMark(pipe(make("pair", [pos("ADJ"), pos("NOUN")]), withMark([0, 1]))) // => true
   * ```
   */
  (mark: MarkRange): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, mark: MarkRange): Pattern =>
  Pattern.make({ elements: pattern.elements, id: pattern.id, mark: O.some(mark) })
)

/**
 * Removes the pattern's mark.
 *
 * @category combinators
 */
export const withoutMark: {
  /**
   * Data-last: no argument, giving a function over patterns.
   *
   * **Example** (Removing a mark in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { hasMark, make, pos, withMark, withoutMark } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * hasMark(pipe(withMark(make("one", [pos("NOUN")]), [0, 0]), withoutMark())) // => false
   * ```
   */
  (): (pattern: Pattern) => Pattern
  /**
   * Data-first: the pattern in one call.
   *
   * **Example** (Removing a mark)
   *
   * ```ts
   * import { hasMark, make, pos, withMark, withoutMark } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * hasMark(withoutMark(withMark(make("one", [pos("NOUN")]), [0, 0]))) // => false
   * ```
   */
  (pattern: Pattern): Pattern
} = dual(
  (args) => Num.isGreaterThanOrEqualTo(args.length, 1),
  (pattern: Pattern): Pattern => Pattern.make({ elements: pattern.elements, id: pattern.id, mark: O.none() })
)

/**
 * Appends elements to the end of the pattern.
 *
 * @category combinators
 */
export const addElements: {
  /**
   * Data-first: the pattern and the elements in one call.
   *
   * **Example** (Appending an element)
   *
   * ```ts
   * import { addElements, length, literal, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(addElements(make("p", [pos("ADJ")]), [literal("thing")])) // => 2
   * ```
   */
  (pattern: Pattern, extraElements: ReadonlyArray<PatternElement>): Pattern
  /**
   * Data-last: the elements first, giving a function over patterns.
   *
   * **Example** (Appending in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { addElements, length, literal, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [pos("ADJ")]), addElements([literal("thing")]))) // => 2
   * ```
   */
  (extraElements: ReadonlyArray<PatternElement>): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, extraElements: ReadonlyArray<PatternElement>): Pattern =>
  withElements({ pattern, elements: Chunk.appendAll(pattern.elements, Chunk.fromIterable(extraElements)) })
)

/**
 * Puts elements in front of the pattern's elements.
 *
 * @category combinators
 */
export const prependElements: {
  /**
   * Data-first: the pattern and the elements in one call.
   *
   * **Example** (Prepending an element)
   *
   * ```ts
   * import { length, literal, make, pos, prependElements } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(prependElements(make("p", [pos("NOUN")]), [literal("the")])) // => 2
   * ```
   */
  (pattern: Pattern, leadingElements: ReadonlyArray<PatternElement>): Pattern
  /**
   * Data-last: the elements first, giving a function over patterns.
   *
   * **Example** (Prepending in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { length, literal, make, pos, prependElements } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [pos("NOUN")]), prependElements([literal("the")]))) // => 2
   * ```
   */
  (leadingElements: ReadonlyArray<PatternElement>): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, leadingElements: ReadonlyArray<PatternElement>): Pattern =>
  withElements({ pattern, elements: Chunk.appendAll(Chunk.fromIterable(leadingElements), pattern.elements) })
)

/**
 * Gives the pattern another identifier, keeping its elements and mark.
 *
 * @category combinators
 */
export const withId: {
  /**
   * Data-first: the pattern and the identifier in one call.
   *
   * **Example** (Renaming a pattern)
   *
   * ```ts
   * import { make, pos, withId } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * withId(make("old", [pos("NOUN")]), "new").id // => "new"
   * ```
   */
  (pattern: Pattern, id: string): Pattern
  /**
   * Data-last: the identifier first, giving a function over patterns.
   *
   * **Example** (Renaming in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { make, pos, withId } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * pipe(make("old", [pos("NOUN")]), withId("new")).id // => "new"
   * ```
   */
  (id: string): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, id: string): Pattern =>
  Pattern.make({ elements: pattern.elements, id: Pattern.Id(id), mark: pattern.mark })
)

/**
 * Whether the pattern marks a span.
 *
 * **Example** (Checking for a mark)
 *
 * ```ts
 * import { hasMark, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * hasMark(make("p", [pos("NOUN")])) // => false
 * ```
 *
 * @category predicates
 */
export const hasMark = (pattern: Pattern): boolean => O.isSome(pattern.mark)

/**
 * The span the pattern marks, if it marks one.
 *
 * **Example** (Reading a mark)
 *
 * ```ts
 * import { getMark, make, pos, withMark } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * getMark(withMark(make("p", [pos("ADJ"), pos("NOUN")]), [0, 1]))._tag // => "Some"
 * ```
 *
 * @category getters
 */
export const getMark = (pattern: Pattern): O.Option<MarkRange> => pattern.mark

/**
 * The number of elements in the pattern.
 *
 * **Example** (Counting elements)
 *
 * ```ts
 * import { length, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * length(make("p", [pos("ADJ"), pos("NOUN")])) // => 2
 * ```
 *
 * @category getters
 */
export const length = (pattern: Pattern): number => Chunk.size(pattern.elements)

/**
 * The pattern's elements as an array.
 *
 * **Example** (Listing elements)
 *
 * ```ts
 * import { elements, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * elements(make("p", [pos("NOUN")])).length // => 1
 * ```
 *
 * @category getters
 */
export const elements = (pattern: Pattern): ReadonlyArray<PatternElement> => toElements(pattern)

/**
 * The element at a position, counted from zero.
 *
 * @category getters
 */
export const elementAt: {
  /**
   * Data-first: the pattern and the position in one call.
   *
   * **Example** (Reading the second element)
   *
   * ```ts
   * import { elementAt, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * elementAt(make("p", [pos("ADJ"), pos("NOUN")]), 1)._tag // => "Some"
   * ```
   */
  (pattern: Pattern, index: number): O.Option<PatternElement>
  /**
   * Data-last: the position first, giving a function over patterns.
   *
   * **Example** (Reading an element in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { elementAt, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * pipe(make("p", [pos("ADJ")]), elementAt(3))._tag // => "None"
   * ```
   */
  (index: number): (pattern: Pattern) => O.Option<PatternElement>
} = dual(2, (pattern: Pattern, index: number): O.Option<PatternElement> => Chunk.get(pattern.elements, index))

/**
 * Whether the pattern has no elements.
 *
 * **Example** (Checking for elements)
 *
 * ```ts
 * import { isEmpty, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * isEmpty(make("p", [pos("NOUN")])) // => false
 * ```
 *
 * @category predicates
 */
export const isEmpty = (pattern: Pattern): boolean => Chunk.isEmpty(pattern.elements)

/**
 * The pattern's first element, if it has one.
 *
 * **Example** (Reading the first element)
 *
 * ```ts
 * import { head, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * head(make("p", [pos("NOUN")]))._tag // => "Some"
 * ```
 *
 * @category getters
 */
export const head: (pattern: Pattern) => O.Option<PatternElement> = elementAt(0)

/**
 * The pattern's last element, if it has one.
 *
 * **Example** (Reading the last element)
 *
 * ```ts
 * import { last, literal, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * last(make("p", [pos("ADJ"), literal("thing")]))._tag // => "Some"
 * ```
 *
 * @category getters
 */
export const last = (pattern: Pattern): O.Option<PatternElement> => Chunk.last(pattern.elements)

/**
 * Replaces each element with what a function makes of it.
 *
 * @category combinators
 */
export const mapElements: {
  /**
   * Data-first: the pattern and the function in one call.
   *
   * **Example** (Turning every element into a verb)
   *
   * ```ts
   * import { length, make, mapElements, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(mapElements(make("p", [pos("ADJ"), pos("NOUN")]), () => pos("VERB"))) // => 2
   * ```
   */
  (pattern: Pattern, f: (element: PatternElement, index: number) => PatternElement): Pattern
  /**
   * Data-last: the function first, giving a function over patterns.
   *
   * **Example** (Mapping in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { length, make, mapElements, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [pos("ADJ")]), mapElements(() => pos("VERB")))) // => 1
   * ```
   */
  (f: (element: PatternElement, index: number) => PatternElement): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, f: (element: PatternElement, index: number) => PatternElement): Pattern =>
  withElements({ pattern, elements: Chunk.fromIterable(A.map(toElements(pattern), f)) })
)

/**
 * Keeps the elements a predicate accepts.
 *
 * @category combinators
 */
export const filterElements: {
  /**
   * Data-first: the pattern and the predicate in one call.
   *
   * **Example** (Keeping the first element)
   *
   * ```ts
   * import { filterElements, length, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(filterElements(make("p", [pos("ADJ"), pos("NOUN")]), (_, index) => index === 0)) // => 1
   * ```
   */
  (pattern: Pattern, predicate: (element: PatternElement, index: number) => boolean): Pattern
  /**
   * Data-last: the predicate first, giving a function over patterns.
   *
   * **Example** (Filtering in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { filterElements, length, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [pos("ADJ")]), filterElements(() => false))) // => 0
   * ```
   */
  (predicate: (element: PatternElement, index: number) => boolean): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, predicate: (element: PatternElement, index: number) => boolean): Pattern =>
  withElements({ pattern, elements: Chunk.fromIterable(A.filter(toElements(pattern), predicate)) })
)

/**
 * Keeps the pattern's first elements.
 *
 * @category combinators
 */
export const take: {
  /**
   * Data-first: the pattern and the count in one call.
   *
   * **Example** (Keeping one element)
   *
   * ```ts
   * import { length, make, pos, take } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(take(make("p", [pos("ADJ"), pos("NOUN")]), 1)) // => 1
   * ```
   */
  (pattern: Pattern, count: number): Pattern
  /**
   * Data-last: the count first, giving a function over patterns.
   *
   * **Example** (Taking in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { length, make, pos, take } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [pos("ADJ"), pos("NOUN")]), take(1))) // => 1
   * ```
   */
  (count: number): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, count: number): Pattern =>
  withElements({ pattern, elements: Chunk.take(pattern.elements, count) })
)

/**
 * Drops the pattern's first elements.
 *
 * @category combinators
 */
export const drop: {
  /**
   * Data-first: the pattern and the count in one call.
   *
   * **Example** (Dropping one element)
   *
   * ```ts
   * import { drop, length, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(drop(make("p", [pos("ADJ"), pos("NOUN")]), 1)) // => 1
   * ```
   */
  (pattern: Pattern, count: number): Pattern
  /**
   * Data-last: the count first, giving a function over patterns.
   *
   * **Example** (Dropping in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { drop, length, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [pos("ADJ"), pos("NOUN")]), drop(2))) // => 0
   * ```
   */
  (count: number): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, count: number): Pattern =>
  withElements({ pattern, elements: Chunk.drop(pattern.elements, count) })
)

/**
 * Joins two patterns' elements, in order, into a new pattern with the given identifier.
 *
 * @category combinators
 */
export const combine: {
  /**
   * Data-first: both patterns and the options in one call.
   *
   * **Example** (Joining two patterns)
   *
   * ```ts
   * import { combine, length, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(combine(make("a", [pos("ADJ")]), make("b", [pos("NOUN")]), { id: "ab" })) // => 2
   * ```
   */
  (left: Pattern, right: Pattern, options: { readonly id: string }): Pattern
  /**
   * Data-last: the right pattern and the options first, giving a function over left patterns.
   *
   * **Example** (Joining in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { combine, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * pipe(make("a", [pos("ADJ")]), combine(make("b", [pos("NOUN")]), { id: "ab" })).id // => "ab"
   * ```
   */
  (right: Pattern, options: { readonly id: string }): (left: Pattern) => Pattern
} = dual(3, (left: Pattern, right: Pattern, options: { readonly id: string }): Pattern =>
  makePattern({ elements: A.appendAll(toElements(left), toElements(right)), id: options.id })
)

/**
 * A rewrite of a pattern.
 *
 * @category models
 */
export type PatternPatch = (pattern: Pattern) => Pattern

const noPatch: PatternPatch = identity

/**
 * Applies a patch to a pattern.
 *
 * @category combinators
 */
export const applyPatch: {
  /**
   * Data-first: the pattern and the patch in one call.
   *
   * **Example** (Applying a patch)
   *
   * ```ts
   * import { applyPatch, make, pos, withId } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * applyPatch(make("old", [pos("NOUN")]), withId("new")).id // => "new"
   * ```
   */
  (pattern: Pattern, patch: PatternPatch): Pattern
  /**
   * Data-last: the patch first, giving a function over patterns.
   *
   * **Example** (Applying in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { applyPatch, make, pos, withId } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * pipe(make("old", [pos("NOUN")]), applyPatch(withId("new"))).id // => "new"
   * ```
   */
  (patch: PatternPatch): (pattern: Pattern) => Pattern
} = dual(2, (pattern: Pattern, patch: PatternPatch): Pattern => patch(pattern))

/**
 * One patch that applies the given patches in order; no patches give a patch that changes nothing.
 *
 * **Example** (Renaming then trimming)
 *
 * ```ts
 * import { composePatches, length, make, pos, take, withId } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * length(composePatches(withId("short"), take(1))(make("p", [pos("ADJ"), pos("NOUN")]))) // => 1
 * ```
 *
 * @category combinators
 */
export const composePatches = (...patches: ReadonlyArray<PatternPatch>): PatternPatch =>
  A.reduce(patches, noPatch, (applied, patch) => (pattern: Pattern) => patch(applied(pattern)))

/**
 * A patch that replaces the literal element at a position with what a function makes of its words.
 *
 * @category combinators
 */
export const patchReplaceLiteralAt: {
  /**
   * Data-first: the position and the function in one call.
   *
   * **Example** (Replacing the first literal)
   *
   * ```ts
   * import { applyPatch, elementAt, entity, literal, make, patchReplaceLiteralAt } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * const patched = applyPatch(make("p", [literal("hello")]), patchReplaceLiteralAt(0, () => entity("URL")))
   * elementAt(patched, 0)._tag // => "Some"
   * ```
   */
  (index: number, replacer: (values: ReadonlyArray<string>) => PatternElement): PatternPatch
  /**
   * Data-last: the function first, giving a function over positions.
   *
   * **Example** (Choosing the position later)
   *
   * ```ts
   * import { entity, patchReplaceLiteralAt } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * const atPosition = patchReplaceLiteralAt(() => entity("URL"))
   * typeof atPosition(0) // => "function"
   * ```
   */
  (replacer: (values: ReadonlyArray<string>) => PatternElement): (index: number) => PatternPatch
} = dual(
  2,
  (index: number, replacer: (values: ReadonlyArray<string>) => PatternElement): PatternPatch =>
    (pattern: Pattern) =>
      mapElements(pattern, (element: PatternElement, elementIndex: number) =>
        elementIndex === index && Pattern.Literal.is(element) ? replacer(element.value) : element
      )
)

/**
 * A patch that replaces every literal element with what a function makes of its words.
 *
 * **Example** (Turning every literal into an adverb)
 *
 * ```ts
 * import { applyPatch, head, literal, make, patchReplaceAllLiterals, pos } from "@beep/nlp-processing/Core/PatternBuilders"
 *
 * head(applyPatch(make("p", [literal("hello")]), patchReplaceAllLiterals(() => pos("ADV"))))._tag // => "Some"
 * ```
 *
 * @category combinators
 */
export const patchReplaceAllLiterals =
  (replacer: LiteralReplacer): PatternPatch =>
  (pattern: Pattern) =>
    mapElements(pattern, (element: PatternElement) => (Pattern.Literal.is(element) ? replacer(element.value) : element))

const toLiteralReplacer = (replacement: PatternElement | LiteralReplacer): LiteralReplacer =>
  P.isFunction(replacement) ? replacement : () => replacement

/**
 * Replaces every literal element with a fixed element, or with what a function makes of its words.
 *
 * @category combinators
 */
export const generalizeLiterals: {
  /**
   * Data-last: the fixed element first, giving a function over patterns.
   *
   * **Example** (Generalizing to a noun in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { generalizeLiterals, length, literal, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [literal("agreement")]), generalizeLiterals(pos("NOUN")))) // => 1
   * ```
   */
  (to: PatternElement): (pattern: Pattern) => Pattern
  /**
   * Data-last: the function first, giving a function over patterns.
   *
   * **Example** (Generalizing by a function in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { generalizeLiterals, length, literal, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(pipe(make("p", [literal("agreement")]), generalizeLiterals(() => pos("NOUN")))) // => 1
   * ```
   */
  (f: LiteralReplacer): (pattern: Pattern) => Pattern
  /**
   * Data-first: the pattern and the fixed element in one call.
   *
   * **Example** (Generalizing to a noun)
   *
   * ```ts
   * import { generalizeLiterals, length, literal, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(generalizeLiterals(make("p", [literal("agreement")]), pos("NOUN"))) // => 1
   * ```
   */
  (pattern: Pattern, to: PatternElement): Pattern
  /**
   * Data-first: the pattern and the function in one call.
   *
   * **Example** (Generalizing by a function)
   *
   * ```ts
   * import { entity, generalizeLiterals, length, literal, make, pos } from "@beep/nlp-processing/Core/PatternBuilders"
   *
   * length(generalizeLiterals(make("p", [literal("2010")]), (values) => values.includes("2010") ? entity("DATE") : pos("NOUN"))) // => 1
   * ```
   */
  (pattern: Pattern, f: LiteralReplacer): Pattern
} = dual(2, (pattern: Pattern, replacement: PatternElement | LiteralReplacer): Pattern =>
  patchReplaceAllLiterals(toLiteralReplacer(replacement))(pattern)
)
