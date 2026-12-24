/**
 * The token pattern: an ordered run of elements, each matching one of a set of part-of-speech tags, entity types or
 * literal words, with an optional marked span.
 *
 * **Details**
 *
 * An element's choices may include the empty choice, which makes the element optional, but never only the empty
 * choice. A literal element must hold at least one choice that is not a part-of-speech tag or an entity type, so its
 * bracket form cannot be read as another kind of element.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

const EmptyPatternChoice = S.Literal("").pipe(
  $I.annotate("EmptyPatternChoice", {
    description: "Empty placeholder choice used to represent a wildcard in pattern alternatives."
  })
)

const MeaningfulPatternOptionChoice = S.makeFilter(
  (values: ReadonlyArray<string>) =>
    A.some(values, Str.isNonEmpty) ? undefined : "Pattern options must include at least one non-empty choice.",
  { description: "Pattern options must include at least one non-empty choice." }
)

const isCalledWithData = (args: IArguments): boolean => Num.isGreaterThan(args.length, 0)

const renderBracketString = (values: ReadonlyArray<string>): string => `[${A.join(values, "|")}]`

/**
 * Universal part-of-speech tags supported by wink-nlp.
 *
 * **Example** (Checking a part-of-speech tag)
 *
 * ```ts
 * import { UniversalPOSTag } from "@beep/nlp-processing/Core/Pattern"
 *
 * UniversalPOSTag.is.NOUN("NOUN") // => true
 * ```
 *
 * @see {@link UniversalPOSTag.Encoded} for the input alternatives including `"ADJ"` and `"ADP"`
 * @category models
 */
// literal-case: the Universal Dependencies part-of-speech tags, as wink-nlp reads and writes them
export const UniversalPOSTag = LiteralKit([
  "ADJ",
  "ADP",
  "ADV",
  "AUX",
  "CCONJ",
  "DET",
  "INTJ",
  "NOUN",
  "NUM",
  "PART",
  "PRON",
  "PROPN",
  "PUNCT",
  "SCONJ",
  "SYM",
  "VERB",
  "X",
  "SPACE"
]).pipe(
  $I.annotate("UniversalPOSTag", {
    description: "Universal part-of-speech tags supported by wink-nlp."
  })
)

export type UniversalPOSTag = typeof UniversalPOSTag.Type

export declare namespace UniversalPOSTag {
  /**
   * Encoded representation of {@link UniversalPOSTag}.
   *
   * @see {@link UniversalPOSTag} for the schema that distinguishes the cases including `"ADJ"` and `"ADP"`
   * @category models
   */
  // literal-case: the Universal Dependencies part-of-speech tags
  export type Encoded =
    | "ADJ"
    | "ADP"
    | "ADV"
    | "AUX"
    | "CCONJ"
    | "DET"
    | "INTJ"
    | "NOUN"
    | "NUM"
    | "PART"
    | "PRON"
    | "PROPN"
    | "PUNCT"
    | "SCONJ"
    | "SYM"
    | "VERB"
    | "X"
    | "SPACE"
}

const isUniversalPOSTag = S.is(UniversalPOSTag)

/**
 * Named-entity types supported by wink-nlp custom entity patterns.
 *
 * **Example** (Checking an entity type)
 *
 * ```ts
 * import { NamedEntityType } from "@beep/nlp-processing/Core/Pattern"
 *
 * NamedEntityType.is.DATE("DATE") // => true
 * ```
 *
 * @see {@link NamedEntityType.Encoded} for the input alternatives including `"DATE"` and `"ORDINAL"`
 * @category models
 */
// literal-case: the entity type labels wink-nlp gives the entities it recognises
export const NamedEntityType = LiteralKit([
  "DATE",
  "ORDINAL",
  "CARDINAL",
  "MONEY",
  "PERCENT",
  "TIME",
  "DURATION",
  "HASHTAG",
  "EMOJI",
  "EMOTICON",
  "EMAIL",
  "URL",
  "MENTION"
]).pipe(
  $I.annotate("NamedEntityType", {
    description: "Named-entity types supported by wink-nlp custom entity patterns."
  })
)

export type NamedEntityType = typeof NamedEntityType.Type

export declare namespace NamedEntityType {
  /**
   * Encoded representation of {@link NamedEntityType}.
   *
   * @see {@link NamedEntityType} for the schema that distinguishes the cases including `"DATE"` and `"ORDINAL"`
   * @category models
   */
  // literal-case: the entity type labels of wink-nlp
  export type Encoded =
    | "DATE"
    | "ORDINAL"
    | "CARDINAL"
    | "MONEY"
    | "PERCENT"
    | "TIME"
    | "DURATION"
    | "HASHTAG"
    | "EMOJI"
    | "EMOTICON"
    | "EMAIL"
    | "URL"
    | "MENTION"
}

const isNamedEntityType = S.is(NamedEntityType)

const isPlainLiteralChoice = (value: string): boolean =>
  Str.isNonEmpty(value) && !isUniversalPOSTag(value) && !isNamedEntityType(value)

const DisambiguatedLiteralPatternOptionChoice = S.makeFilter(
  (values: ReadonlyArray<string>) =>
    A.some(values, isPlainLiteralChoice)
      ? undefined
      : "Literal pattern options must include at least one non-reserved literal choice.",
  { description: "Literal pattern options must include at least one non-reserved literal choice." }
)

/**
 * One or more POS tag alternatives for a pattern position.
 *
 * **Example** (Checking POS alternatives)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { POSPatternOption } from "@beep/nlp-processing/Core/Pattern"
 *
 * S.is(POSPatternOption)(["", "ADJ"]) // => true
 * S.is(POSPatternOption)([""]) // => false
 * ```
 *
 * @see {@link POSPatternOption.Encoded} for the nonempty sequence of part-of-speech tags or empty strings
 * @category models
 */
export const POSPatternOption = S.NonEmptyArray(S.Union([UniversalPOSTag, EmptyPatternChoice]))
  .check(MeaningfulPatternOptionChoice)
  .pipe(
    $I.annotate("POSPatternOption", {
      description: "One or more POS tag alternatives for a pattern position."
    })
  )

export type POSPatternOption = typeof POSPatternOption.Type

export declare namespace POSPatternOption {
  /**
   * Encoded representation of {@link POSPatternOption}.
   *
   * @see {@link POSPatternOption} for the schema that checks the nonempty sequence of part-of-speech tags or empty strings
   * @category models
   */
  export type Encoded = readonly [UniversalPOSTag.Encoded | "", ...ReadonlyArray<UniversalPOSTag.Encoded | "">]
}

/**
 * One or more entity-type alternatives for a pattern position.
 *
 * **Example** (Checking entity alternatives)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { EntityPatternOption } from "@beep/nlp-processing/Core/Pattern"
 *
 * S.is(EntityPatternOption)(["DATE", "TIME"]) // => true
 * ```
 *
 * @see {@link EntityPatternOption.Encoded} for the nonempty sequence of entity types or empty strings
 * @category models
 */
export const EntityPatternOption = S.NonEmptyArray(S.Union([NamedEntityType, EmptyPatternChoice]))
  .check(MeaningfulPatternOptionChoice)
  .pipe(
    $I.annotate("EntityPatternOption", {
      description: "One or more entity-type alternatives for a pattern position."
    })
  )

export type EntityPatternOption = typeof EntityPatternOption.Type

export declare namespace EntityPatternOption {
  /**
   * Encoded representation of {@link EntityPatternOption}.
   *
   * @see {@link EntityPatternOption} for the schema that checks the nonempty sequence of entity types or empty strings
   * @category models
   */
  export type Encoded = readonly [NamedEntityType.Encoded | "", ...ReadonlyArray<NamedEntityType.Encoded | "">]
}

/**
 * One or more literal-text alternatives for a pattern position.
 *
 * **Example** (Checking literal alternatives)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { LiteralPatternOption } from "@beep/nlp-processing/Core/Pattern"
 *
 * S.is(LiteralPatternOption)(["", "Apple"]) // => true
 * S.is(LiteralPatternOption)(["DATE"]) // => false
 * ```
 *
 * @see {@link LiteralPatternOption.Encoded} for the nonempty list of literal strings
 * @category models
 */
export const LiteralPatternOption = S.NonEmptyArray(S.Union([S.NonEmptyString, EmptyPatternChoice]))
  .check(MeaningfulPatternOptionChoice)
  .check(DisambiguatedLiteralPatternOptionChoice)
  .pipe(
    $I.annotate("LiteralPatternOption", {
      description: "One or more literal-text alternatives for a pattern position."
    })
  )

export type LiteralPatternOption = typeof LiteralPatternOption.Type

export declare namespace LiteralPatternOption {
  /**
   * Encoded representation of {@link LiteralPatternOption}.
   *
   * @see {@link LiteralPatternOption} for how the schema checks a list of one or more strings
   * @category models
   */
  export type Encoded = readonly [string, ...ReadonlyArray<string>]
}

/**
 * Pattern element matching POS tag alternatives.
 *
 * **Example** (Making a POS element)
 *
 * ```ts
 * import { POSPatternElement } from "@beep/nlp-processing/Core/Pattern"
 *
 * POSPatternElement.make({ value: ["ADJ", "NOUN"] })._tag // => "PosPatternElement"
 * ```
 *
 * @see {@link POSPatternElement.Encoded} for the `_tag` and `value` fields
 * @category models
 */
export class POSPatternElement extends S.Opaque<POSPatternElement, { readonly brand: unique symbol }>()(
  S.TaggedStruct("PosPatternElement", {
    value: POSPatternOption.pipe(S.annotateKey({ description: "The tags the position may match." }))
  }).pipe(
    $I.annotate("POSPatternElement", {
      description: "Pattern element matching POS tag alternatives."
    })
  )
) {}

export declare namespace POSPatternElement {
  /**
   * Encoded representation of {@link POSPatternElement}.
   *
   * @see {@link POSPatternElement} for the schema that checks the `_tag` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PosPatternElement"
    readonly value: POSPatternOption.Encoded
  }
}

/**
 * Pattern element matching entity-type alternatives.
 *
 * **Example** (Making an entity element)
 *
 * ```ts
 * import { EntityPatternElement } from "@beep/nlp-processing/Core/Pattern"
 *
 * EntityPatternElement.make({ value: ["DATE"] })._tag // => "EntityPatternElement"
 * ```
 *
 * @see {@link EntityPatternElement.Encoded} for the `_tag` and `value` fields
 * @category models
 */
export class EntityPatternElement extends S.Opaque<EntityPatternElement, { readonly brand: unique symbol }>()(
  S.TaggedStruct("EntityPatternElement", {
    value: EntityPatternOption.pipe(S.annotateKey({ description: "The entity types the position may match." }))
  }).pipe(
    $I.annotate("EntityPatternElement", {
      description: "Pattern element matching entity-type alternatives."
    })
  )
) {}

export declare namespace EntityPatternElement {
  /**
   * Encoded representation of {@link EntityPatternElement}.
   *
   * @see {@link EntityPatternElement} for the schema that checks the `_tag` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EntityPatternElement"
    readonly value: EntityPatternOption.Encoded
  }
}

/**
 * Pattern element matching literal-text alternatives.
 *
 * **Example** (Making a literal element)
 *
 * ```ts
 * import { LiteralPatternElement } from "@beep/nlp-processing/Core/Pattern"
 *
 * LiteralPatternElement.make({ value: ["Apple"] })._tag // => "LiteralPatternElement"
 * ```
 *
 * @see {@link LiteralPatternElement.Encoded} for the `_tag` and `value` fields
 * @category models
 */
export class LiteralPatternElement extends S.Opaque<LiteralPatternElement, { readonly brand: unique symbol }>()(
  S.TaggedStruct("LiteralPatternElement", {
    value: LiteralPatternOption.pipe(S.annotateKey({ description: "The words the position may match." }))
  }).pipe(
    $I.annotate("LiteralPatternElement", {
      description: "Pattern element matching literal-text alternatives."
    })
  )
) {}

export declare namespace LiteralPatternElement {
  /**
   * Encoded representation of {@link LiteralPatternElement}.
   *
   * @see {@link LiteralPatternElement} for the schema that checks the `_tag` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LiteralPatternElement"
    readonly value: LiteralPatternOption.Encoded
  }
}

/**
 * Tagged union of supported NLP pattern element variants.
 *
 * **Example** (Telling element kinds apart)
 *
 * ```ts
 * import { LiteralPatternElement, PatternElement } from "@beep/nlp-processing/Core/Pattern"
 *
 * PatternElement.guards.LiteralPatternElement(LiteralPatternElement.make({ value: ["Apple"] })) // => true
 * ```
 *
 * @see {@link PatternElement.Encoded} for the input alternatives including `POSPatternElement.Encoded` and `EntityPatternElement.Encoded`
 * @category models
 */
export const PatternElement = S.Union([POSPatternElement, EntityPatternElement, LiteralPatternElement]).pipe(
  $I.annotate("PatternElement", {
    description: "Tagged union of supported NLP pattern element variants."
  }),
  S.toTaggedUnion("_tag")
)

export type PatternElement = typeof PatternElement.Type

export declare namespace PatternElement {
  /**
   * Encoded representation of {@link PatternElement}.
   *
   * @see {@link PatternElement} for the schema that distinguishes the cases including `POSPatternElement.Encoded` and `EntityPatternElement.Encoded`
   * @category models
   */
  export type Encoded = POSPatternElement.Encoded | EntityPatternElement.Encoded | LiteralPatternElement.Encoded
}

/**
 * Stable identifier for a reusable NLP pattern.
 *
 * **Example** (Making a pattern identifier)
 *
 * ```ts
 * import { PatternId } from "@beep/nlp-processing/Core/Pattern"
 *
 * PatternId.make("money-amount") // => "money-amount"
 * ```
 *
 * @see {@link PatternId.Encoded} for the pattern id supplied as a string
 * @category models
 */
export const PatternId = S.NonEmptyString.pipe(
  S.brand("PatternId"),
  $I.annotate("PatternId", {
    description: "Stable identifier for a reusable NLP pattern."
  })
)

export type PatternId = typeof PatternId.Type

export declare namespace PatternId {
  /**
   * Encoded representation of {@link PatternId}.
   *
   * @see {@link PatternId} for the schema that checks the pattern id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Inclusive [start, end] range of marked pattern elements.
 *
 * **Example** (Checking a mark range)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { MarkRange } from "@beep/nlp-processing/Core/Pattern"
 *
 * S.is(MarkRange)([0, 1]) // => true
 * ```
 *
 * @see {@link MarkRange.Encoded} for the pair of numeric range bounds
 * @category models
 */
export const MarkRange = S.Tuple([S.Natural, S.Natural]).pipe(
  $I.annotate("MarkRange", {
    description: "Inclusive [start, end] range of marked pattern elements."
  })
)

export type MarkRange = typeof MarkRange.Type

export declare namespace MarkRange {
  /**
   * Encoded representation of {@link MarkRange}.
   *
   * @see {@link MarkRange} for the schema that checks the pair of numeric range bounds
   * @category models
   */
  export type Encoded = readonly [number, number]
}

/**
 * Ordered sequence of NLP pattern elements with optional marked span.
 *
 * **Details**
 *
 * `Pattern.POS`, `Pattern.Entity` and `Pattern.Literal` are the element schemas with two helpers: `is`, and
 * `toBracketString`, which renders the choices as `[ADJ|NOUN]`. `Pattern.encode` and `Pattern.decode` answer an
 * Effect that fails with the schema's error on a value it refuses.
 *
 * **Example** (Making a pattern)
 *
 * ```ts
 * import * as Chunk from "effect/Chunk"
 * import { LiteralPatternElement, Pattern } from "@beep/nlp-processing/Core/Pattern"
 *
 * const pattern = Pattern.make({
 *   elements: Chunk.of(LiteralPatternElement.make({ value: ["Effect"] })),
 *   id: Pattern.Id("effect-token")
 * })
 * pattern.id // => "effect-token"
 * ```
 *
 * @see {@link Pattern.Encoded} for fields such as `_tag` and `elements`
 * @see {@link LiteralPatternElement} for matching literal text
 * @see {@link EntityPatternElement} for matching by entity type
 * @see {@link POSPatternElement} for matching by part of speech
 * @category models
 */
export class Pattern extends S.Opaque<Pattern, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Pattern", {
    elements: S.Chunk(PatternElement).pipe(S.annotateKey({ description: "The pattern's elements, in order." })),
    id: PatternId.pipe(S.annotateKey({ description: "The pattern's identifier." })),
    mark: MarkRange.pipe(
      S.annotateKey({ description: "The elements a match marks, when the pattern marks a span." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("Pattern", {
      description: "Ordered sequence of NLP pattern elements with optional marked span."
    })
  )
) {
  /**
   * Makes a pattern identifier from a non-empty string, throwing on an empty one.
   *
   * @category constructors
   */
  static readonly Id: {
    /**
     * Data-last: no argument, giving a function over strings.
     *
     * **Example** (Making identifiers in a map)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { Pattern } from "@beep/nlp-processing/Core/Pattern"
     *
     * A.map(["a", "b"], Pattern.Id()) // => ["a", "b"]
     * ```
     */
    (): (id: string) => PatternId
    /**
     * Data-first: the string in one call.
     *
     * **Example** (Making an identifier)
     *
     * ```ts
     * import { Pattern } from "@beep/nlp-processing/Core/Pattern"
     *
     * Pattern.Id("money-amount") // => "money-amount"
     * ```
     */
    (id: string): PatternId
  } = dual<() => (id: string) => PatternId, (id: string) => PatternId>(isCalledWithData, (id: string): PatternId =>
    PatternId.make(id)
  )

  /**
   * The schema of one pattern element.
   *
   * @category models
   */
  static readonly Element = PatternElement

  /**
   * The POS element schema, with its guard and bracket rendering.
   *
   * @category models
   */
  static readonly POS = POSPatternElement.pipe(
    withStatics(() => ({
      is: S.is(POSPatternElement),
      toBracketString: (value: POSPatternOption): string => renderBracketString(value)
    }))
  )

  /**
   * The entity element schema, with its guard and bracket rendering.
   *
   * @category models
   */
  static readonly Entity = EntityPatternElement.pipe(
    withStatics(() => ({
      is: S.is(EntityPatternElement),
      toBracketString: (value: EntityPatternOption): string => renderBracketString(value)
    }))
  )

  /**
   * The literal element schema, with its guard and bracket rendering.
   *
   * @category models
   */
  static readonly Literal = LiteralPatternElement.pipe(
    withStatics(() => ({
      is: S.is(LiteralPatternElement),
      toBracketString: (value: LiteralPatternOption): string => renderBracketString(value)
    }))
  )

  /**
   * Encodes a pattern to its wire form, failing with the schema's error on a pattern it refuses.
   *
   * @category converting
   */
  static readonly encode: {
    /**
     * Data-last: no argument, giving a function over patterns.
     *
     * **Example** (Encoding in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { LiteralPatternElement, Pattern } from "@beep/nlp-processing/Core/Pattern"
     *
     * const pattern = Pattern.make({
     *   elements: Chunk.of(LiteralPatternElement.make({ value: ["Effect"] })),
     *   id: Pattern.Id("effect-token")
     * })
     * pipe(pattern, Pattern.encode(), Effect.runSync).id // => "effect-token"
     * ```
     */
    (): (pattern: Pattern) => Effect.Effect<Pattern.Encoded, S.SchemaError>
    /**
     * Data-first: the pattern in one call.
     *
     * **Example** (Encoding a pattern)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import * as Effect from "effect/Effect"
     * import { LiteralPatternElement, Pattern } from "@beep/nlp-processing/Core/Pattern"
     *
     * const pattern = Pattern.make({
     *   elements: Chunk.of(LiteralPatternElement.make({ value: ["Effect"] })),
     *   id: Pattern.Id("effect-token")
     * })
     * Pattern.encode(pattern).pipe(Effect.runSync)._tag // => "Pattern"
     * ```
     */
    (pattern: Pattern): Effect.Effect<Pattern.Encoded, S.SchemaError>
  } = dual<
    () => (pattern: Pattern) => Effect.Effect<Pattern.Encoded, S.SchemaError>,
    (pattern: Pattern) => Effect.Effect<Pattern.Encoded, S.SchemaError>
  >(isCalledWithData, (pattern: Pattern): Effect.Effect<Pattern.Encoded, S.SchemaError> =>
    S.encodeEffect(Pattern)(pattern)
  )

  /**
   * Decodes a pattern from its wire form, failing with the schema's error on a form it refuses.
   *
   * @category converting
   */
  static readonly decode: {
    /**
     * Data-last: no argument, giving a function over wire forms.
     *
     * **Example** (Decoding in a pipe)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { LiteralPatternElement, Pattern } from "@beep/nlp-processing/Core/Pattern"
     *
     * const pattern = Pattern.make({
     *   elements: Chunk.of(LiteralPatternElement.make({ value: ["Effect"] })),
     *   id: Pattern.Id("effect-token")
     * })
     * pipe(pattern, Pattern.encode(), Effect.flatMap(Pattern.decode()), Effect.runSync).id // => "effect-token"
     * ```
     */
    (): (input: Pattern.Encoded) => Effect.Effect<Pattern, S.SchemaError>
    /**
     * Data-first: the wire form in one call.
     *
     * **Example** (Decoding a pattern)
     *
     * ```ts
     * import * as Chunk from "effect/Chunk"
     * import * as Effect from "effect/Effect"
     * import { LiteralPatternElement, Pattern } from "@beep/nlp-processing/Core/Pattern"
     *
     * const pattern = Pattern.make({
     *   elements: Chunk.of(LiteralPatternElement.make({ value: ["Effect"] })),
     *   id: Pattern.Id("effect-token")
     * })
     * const encoded = Pattern.encode(pattern).pipe(Effect.runSync)
     * Pattern.decode(encoded).pipe(Effect.runSync).id // => "effect-token"
     * ```
     */
    (input: Pattern.Encoded): Effect.Effect<Pattern, S.SchemaError>
  } = dual<
    () => (input: Pattern.Encoded) => Effect.Effect<Pattern, S.SchemaError>,
    (input: Pattern.Encoded) => Effect.Effect<Pattern, S.SchemaError>
  >(isCalledWithData, (input: Pattern.Encoded): Effect.Effect<Pattern, S.SchemaError> => S.decodeEffect(Pattern)(input))

  /**
   * Whether a value is a pattern.
   *
   * @category predicates
   */
  static readonly is = S.is(Pattern)
}

export declare namespace Pattern {
  /**
   * Encoded representation of {@link Pattern}.
   *
   * @see {@link Pattern} for the schema that checks fields such as `_tag` and `elements`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Pattern"
    readonly elements: Chunk.Chunk<PatternElement.Encoded>
    readonly id: string
    readonly mark?: MarkRange.Encoded
  }
}
