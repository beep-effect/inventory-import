/**
 * The custom-entity models the wink engine learns: a group's name, one bracket-pattern example, and the group of
 * examples, with the string arrays wink's accessors give back.
 *
 * **Details**
 *
 * A group is built from core patterns: each pattern element becomes one bracket string, and a pattern with no element
 * is left out. Merging two groups keeps one copy of each example.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { Pattern } from "@beep/nlp-processing/Core/Pattern"
import { MarkRange, PatternElement } from "@beep/nlp-processing/Core/Pattern"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * Array of strings returned by Wink NLP accessors.
 *
 * **Example** (Decoding accessor output)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { WinkStringArray } from "@beep/wink/WinkModels"
 *
 * Result.isSuccess(WinkStringArray.decodeUnknownResult(["sentence", "tokens"]))
 * // => true
 * ```
 *
 * @see {@link WinkStringArray.Encoded} for the array of strings supplied by Wink
 * @category models
 */
export const WinkStringArray = S.Array(S.String).pipe(
  $I.annotate("WinkStringArray", { description: "Array of strings returned by Wink NLP accessors." }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema),
    decodeUnknownResult: S.decodeUnknownResult(schema),
    is: S.is(schema)
  }))
)

export type WinkStringArray = typeof WinkStringArray.Type

export declare namespace WinkStringArray {
  /**
   * Encoded representation of {@link WinkStringArray}.
   *
   * @see {@link WinkStringArray} for the schema that checks the array of strings supplied by Wink
   * @category models
   */
  export type Encoded = ReadonlyArray<string>
}

/**
 * Stable identifier for a learned wink custom-entity group.
 *
 * **Example** (Naming a group)
 *
 * ```ts
 * import { EntityGroupName } from "@beep/wink/WinkModels"
 *
 * EntityGroupName.make("ProductName")
 * // => "ProductName"
 * ```
 *
 * @see {@link EntityGroupName.Encoded} for the entity group name supplied as a string
 * @category models
 */
export const EntityGroupName = S.NonEmptyString.pipe(
  S.brand("EntityGroupName"),
  $I.annotate("EntityGroupName", { description: "Stable identifier for a learned wink custom-entity group." })
)

export type EntityGroupName = typeof EntityGroupName.Type

export declare namespace EntityGroupName {
  /**
   * Encoded representation of {@link EntityGroupName}.
   *
   * @see {@link EntityGroupName} for the schema that checks the entity group name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One custom-entity example in the form `wink-nlp.learnCustomEntities` reads.
 *
 * @category models
 */
export interface WinkCustomEntityExample {
  /** The elements a match marks, when the example marks a span. */
  readonly mark?: readonly [number, number]
  /** The entity group's name. */
  readonly name: string
  /** The example's bracket patterns, joined into one. */
  readonly patterns: ReadonlyArray<string>
}

/**
 * Bracket-pattern example used to teach wink a custom entity type.
 *
 * **Example** (Making a training example)
 *
 * ```ts
 * import { CustomEntityExample } from "@beep/wink/WinkModels"
 *
 * CustomEntityExample.make({ name: "ProductName", patterns: ["[PROPN]", "[NOUN]"] }).toWinkExample()
 * // => { name: "ProductName", patterns: ["[PROPN] [NOUN]"] }
 * ```
 *
 * @see {@link CustomEntityExample.Encoded} for fields such as `mark` and `name`
 * @category models
 */
export class CustomEntityExample extends S.Class<CustomEntityExample, { readonly brand: unique symbol }>(
  $I.id("CustomEntityExample")
)(
  {
    mark: MarkRange.pipe(
      S.annotateKey({ description: "The elements a match marks, when the example marks a span." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The entity group's name." })),
    patterns: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The example's bracket patterns, one per element." })
    )
  },
  { description: "Bracket-pattern example used to teach wink a custom entity type." }
) {
  /**
   * Whether two examples hold the same name, mark and patterns.
   *
   * @category predicates
   */
  static readonly encodeEffect = S.encodeEffect(CustomEntityExample)
  static readonly equivalence = S.toEquivalence(CustomEntityExample)

  /** The example in the form `wink-nlp.learnCustomEntities` reads: its patterns joined into one. */
  toWinkExample(): WinkCustomEntityExample {
    const patterns = [A.join(this.patterns, " ")]
    return O.isSome(this.mark) ? { mark: this.mark.value, name: this.name, patterns } : { name: this.name, patterns }
  }
}

export declare namespace CustomEntityExample {
  /**
   * Encoded representation of {@link CustomEntityExample}.
   *
   * @see {@link CustomEntityExample} for the schema that checks fields such as `mark` and `name`
   * @category models
   */
  export interface Encoded {
    readonly mark?: MarkRange.Encoded
    readonly name: string
    readonly patterns: readonly [string, ...ReadonlyArray<string>]
  }
}

const renderPatternElement = PatternElement.match({
  EntityPatternElement: ({ value }) => A.join(value, "|"),
  LiteralPatternElement: ({ value }) => A.join(value, "|"),
  PosPatternElement: ({ value }) => A.join(value, "|")
})

const bracketStrings = (pattern: Pattern): ReadonlyArray<string> =>
  pattern.elements.pipe(
    Chunk.toReadonlyArray,
    A.map((element) => `[${renderPatternElement(element)}]`)
  )

/**
 * The core patterns a custom-entity group is built from: an array or a chunk.
 *
 * @category models
 */
export type CustomEntityPatterns = ReadonlyArray<Pattern> | Chunk.Chunk<Pattern>

/**
 * Collection of custom entity examples that can be learned by the wink engine.
 *
 * **Example** (Building a custom entity group)
 *
 * ```ts
 * import { CustomEntityExample, EntityGroupName, WinkEngineCustomEntities } from "@beep/wink/WinkModels"
 *
 * WinkEngineCustomEntities.make({
 *   name: EntityGroupName.make("ProductName"),
 *   patterns: [CustomEntityExample.make({ name: "ProductName", patterns: ["[PROPN]", "[NOUN]"] })]
 * }).size()
 * // => 1
 * ```
 *
 * @see {@link WinkEngineCustomEntities.Encoded} for the `name` and `patterns` fields
 * @category models
 */
export class WinkEngineCustomEntities extends S.Class<WinkEngineCustomEntities, { readonly brand: unique symbol }>(
  $I.id("WinkEngineCustomEntities")
)(
  {
    name: EntityGroupName.pipe(S.annotateKey({ description: "The group's name." })),
    patterns: S.Array(CustomEntityExample).pipe(S.annotateKey({ description: "The group's examples." }))
  },
  { description: "Collection of custom entity examples that can be learned by the wink engine." }
) {
  /**
   * Builds a group from core patterns, one example per pattern that has elements.
   *
   * **Details**
   *
   * A pattern with no element is left out rather than refused, so callers can combine partly built pattern sets
   * before learning.
   *
   * @category constructors
   */
  static readonly fromPatterns: {
    /**
     * Data-last: the group's name first, the patterns applied last.
     *
     * **Example** (Naming the group, then its patterns)
     *
     * ```ts
     * import { literal, make } from "@beep/nlp-processing/Core/PatternBuilders"
     * import { WinkEngineCustomEntities } from "@beep/wink/WinkModels"
     *
     * WinkEngineCustomEntities.fromPatterns("companies")([make("acme", [literal("Acme")])]).size()
     * // => 1
     * ```
     */
    (name: EntityGroupName | string): (patterns: CustomEntityPatterns) => WinkEngineCustomEntities
    /**
     * Data-first: the patterns, then the group's name.
     *
     * **Example** (Skipping a pattern with no element)
     *
     * ```ts
     * import { make } from "@beep/nlp-processing/Core/PatternBuilders"
     * import { WinkEngineCustomEntities } from "@beep/wink/WinkModels"
     *
     * WinkEngineCustomEntities.fromPatterns([make("empty", [])], "none").isEmpty()
     * // => true
     * ```
     */
    (patterns: CustomEntityPatterns, name: EntityGroupName | string): WinkEngineCustomEntities
  } = dual(2, (patterns: CustomEntityPatterns, name: EntityGroupName | string): WinkEngineCustomEntities => {
    const groupName = EntityGroupName.make(name)
    const given = Chunk.isChunk(patterns) ? Chunk.toReadonlyArray(patterns) : patterns
    return WinkEngineCustomEntities.make({
      name: groupName,
      patterns: A.filterMap(given, (pattern) =>
        A.match(bracketStrings(pattern), {
          onEmpty: () => Result.failVoid,
          onNonEmpty: (serialized) =>
            Result.succeed(CustomEntityExample.make({ mark: pattern.mark, name: groupName, patterns: serialized }))
        })
      )
    })
  })

  /** The number of examples in the group. */
  size(): number {
    return this.patterns.length
  }

  /** Whether the group holds no example. */
  isEmpty(): boolean {
    return A.isReadonlyArrayEmpty(this.patterns)
  }

  /** The group's examples, in order. */
  toArray(): ReadonlyArray<CustomEntityExample> {
    return this.patterns
  }

  /**
   * This group and another, one copy of each example, under the name given or this group's.
   *
   * **Details**
   *
   * `name` is the merged group's name; when it is left out the merged group keeps this group's name.
   */
  merge(options: {
    readonly other: WinkEngineCustomEntities
    readonly name?: EntityGroupName | string
  }): WinkEngineCustomEntities {
    return WinkEngineCustomEntities.make({
      name: P.isUndefined(options.name) ? this.name : EntityGroupName.make(options.name),
      patterns: pipe(this.patterns, A.appendAll(options.other.patterns), A.dedupeWith(CustomEntityExample.equivalence))
    })
  }

  /** The group in the form `wink-nlp.learnCustomEntities` reads. */
  toWinkFormat(): ReadonlyArray<WinkCustomEntityExample> {
    return A.map(this.patterns, (pattern) => pattern.toWinkExample())
  }
}

export declare namespace WinkEngineCustomEntities {
  /**
   * Encoded representation of {@link WinkEngineCustomEntities}.
   *
   * @see {@link WinkEngineCustomEntities} for the schema that checks the `name` and `patterns` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly patterns: ReadonlyArray<CustomEntityExample.Encoded>
  }
}
