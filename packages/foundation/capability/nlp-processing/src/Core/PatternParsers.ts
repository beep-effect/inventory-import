/**
 * Codecs between a pattern element's bracket form, such as `[ADJ|NOUN]`, `[DATE|TIME]` or `[|the]`, and the element
 * itself.
 *
 * **Details**
 *
 * A bracket string is read as a part-of-speech element when every choice is a part-of-speech tag (or empty), as an
 * entity element when every choice is an entity type, and otherwise as a literal element; a literal element whose only
 * real choices are tags or entity types is refused, so a bracket string never has two readings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { $I } from "../internal/identity.ts"
import {
  EntityPatternElement,
  EntityPatternOption,
  LiteralPatternElement,
  LiteralPatternOption,
  POSPatternElement,
  POSPatternOption,
  Pattern,
  PatternElement
} from "./Pattern.schema.ts"

const isEntityPatternOption = S.is(EntityPatternOption)
const isLiteralPatternOption = S.is(LiteralPatternOption)
const isPOSPatternOption = S.is(POSPatternOption)

const invalidBracketString = (message: string): SchemaIssue.InvalidValue => new SchemaIssue.InvalidValue({ message })

const parseBracketValues = (input: string): O.Option<A.NonEmptyReadonlyArray<string>> =>
  pipe(
    input,
    O.liftPredicate((text: string) => Str.startsWith("[")(text) && Str.endsWith("]")(text)),
    O.map(Str.slice(1, -1)),
    O.filter(Str.isNonEmpty),
    O.map(Str.split("|"))
  )

const decodePOSPatternElement = (input: string): O.Option<POSPatternElement> =>
  parseBracketValues(input).pipe(
    O.filter(isPOSPatternOption),
    O.map((parts) => POSPatternElement.make({ value: parts }))
  )

const decodeEntityPatternElement = (input: string): O.Option<EntityPatternElement> =>
  parseBracketValues(input).pipe(
    O.filter(isEntityPatternOption),
    O.map((parts) => EntityPatternElement.make({ value: parts }))
  )

const decodeLiteralPatternElement = (input: string): O.Option<LiteralPatternElement> =>
  parseBracketValues(input).pipe(
    O.filter(isLiteralPatternOption),
    O.map((parts) => LiteralPatternElement.make({ value: parts }))
  )

const encodePatternElement = Match.type<PatternElement.Encoded>().pipe(
  Match.tagsExhaustive({
    EntityPatternElement: (element) => Pattern.Entity.toBracketString(element.value),
    LiteralPatternElement: (element) => Pattern.Literal.toBracketString(element.value),
    PosPatternElement: (element) => Pattern.POS.toBracketString(element.value)
  })
)

const decodePatternElement = (input: string): Effect.Effect<PatternElement, SchemaIssue.InvalidValue> =>
  pipe(
    O.firstSomeOf<PatternElement>([
      decodePOSPatternElement(input),
      decodeEntityPatternElement(input),
      decodeLiteralPatternElement(input)
    ]),
    Effect.fromOption(() =>
      invalidBracketString(
        "Pattern element must be bracketed and contain valid POS, entity, or non-empty literal choices."
      )
    )
  )

/**
 * Decoder for POS bracket strings such as [ADJ|NOUN].
 *
 * **Example** (Decoding a POS bracket string)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { BracketStringToPOSPatternElement } from "@beep/nlp-processing/Core/PatternParsers"
 *
 * S.decodeEffect(BracketStringToPOSPatternElement)("[ADJ|NOUN]").pipe(Effect.runSync).value // => ["ADJ", "NOUN"]
 * ```
 *
 * @see {@link BracketStringToPOSPatternElement.Encoded} for the bracketed text before parsing
 * @see {@link POSPatternElement} for the decoded part of speech
 * @category models
 */
export const BracketStringToPOSPatternElement = S.String.pipe(
  S.decodeTo(POSPatternElement, {
    decode: SchemaGetter.transformEffect((input: string) =>
      decodePOSPatternElement(input).pipe(
        Effect.fromOption,
        Effect.mapError(() => invalidBracketString("POS pattern must be bracketed and contain valid wink POS tags."))
      )
    ),
    encode: SchemaGetter.transform((element: POSPatternElement.Encoded) => Pattern.POS.toBracketString(element.value))
  }),
  $I.annotate("BracketStringToPOSPatternElement", {
    description: "Decoder for POS bracket strings such as [ADJ|NOUN]."
  })
)

export type BracketStringToPOSPatternElement = typeof BracketStringToPOSPatternElement.Type

export declare namespace BracketStringToPOSPatternElement {
  /**
   * Encoded representation of {@link BracketStringToPOSPatternElement}.
   *
   * @see {@link BracketStringToPOSPatternElement} for how the parser reads a bracketed part of speech
   * @category models
   */
  export type Encoded = string
}

/**
 * Decoder for entity bracket strings such as [DATE|TIME].
 *
 * **Example** (Decoding an entity bracket string)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { BracketStringToEntityPatternElement } from "@beep/nlp-processing/Core/PatternParsers"
 *
 * S.decodeEffect(BracketStringToEntityPatternElement)("[DATE|TIME]").pipe(Effect.runSync).value // => ["DATE", "TIME"]
 * ```
 *
 * @see {@link BracketStringToEntityPatternElement.Encoded} for the bracketed text before parsing
 * @see {@link EntityPatternElement} for the decoded entity pattern
 * @category models
 */
export const BracketStringToEntityPatternElement = S.String.pipe(
  S.decodeTo(EntityPatternElement, {
    decode: SchemaGetter.transformEffect((input: string) =>
      decodeEntityPatternElement(input).pipe(
        Effect.fromOption,
        Effect.mapError(() =>
          invalidBracketString("Entity pattern must be bracketed and contain valid wink entity types.")
        )
      )
    ),
    encode: SchemaGetter.transform((element: EntityPatternElement.Encoded) =>
      Pattern.Entity.toBracketString(element.value)
    )
  }),
  $I.annotate("BracketStringToEntityPatternElement", {
    description: "Decoder for entity bracket strings such as [DATE|TIME]."
  })
)

export type BracketStringToEntityPatternElement = typeof BracketStringToEntityPatternElement.Type

export declare namespace BracketStringToEntityPatternElement {
  /**
   * Encoded representation of {@link BracketStringToEntityPatternElement}.
   *
   * @see {@link BracketStringToEntityPatternElement} for how the parser reads a bracketed entity type
   * @category models
   */
  export type Encoded = string
}

/**
 * Decoder for literal bracket strings such as [Apple|Google].
 *
 * **Example** (Decoding a literal bracket string)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { BracketStringToLiteralPatternElement } from "@beep/nlp-processing/Core/PatternParsers"
 *
 * S.decodeEffect(BracketStringToLiteralPatternElement)("[|Apple]").pipe(Effect.runSync).value // => ["", "Apple"]
 * ```
 *
 * @see {@link BracketStringToLiteralPatternElement.Encoded} for the bracket string to literal pattern element supplied as a string
 * @category models
 */
export const BracketStringToLiteralPatternElement = S.String.pipe(
  S.decodeTo(LiteralPatternElement, {
    decode: SchemaGetter.transformEffect((input: string) =>
      decodeLiteralPatternElement(input).pipe(
        Effect.fromOption,
        Effect.mapError(() =>
          invalidBracketString("Literal pattern must be bracketed and contain non-empty literal choices.")
        )
      )
    ),
    encode: SchemaGetter.transform((element: LiteralPatternElement.Encoded) =>
      Pattern.Literal.toBracketString(element.value)
    )
  }),
  $I.annotate("BracketStringToLiteralPatternElement", {
    description: "Decoder for literal bracket strings such as [Apple|Google]."
  })
)

export type BracketStringToLiteralPatternElement = typeof BracketStringToLiteralPatternElement.Type

export declare namespace BracketStringToLiteralPatternElement {
  /**
   * Encoded representation of {@link BracketStringToLiteralPatternElement}.
   *
   * @see {@link BracketStringToLiteralPatternElement} for the schema that checks the bracket string to literal pattern element supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Decoder for bracket strings that resolve to exactly one supported pattern element variant.
 *
 * **Example** (Decoding any bracket string)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { BracketStringToPatternElement } from "@beep/nlp-processing/Core/PatternParsers"
 *
 * S.decodeEffect(BracketStringToPatternElement)("[DATE]").pipe(Effect.runSync)._tag // => "EntityPatternElement"
 * ```
 *
 * @see {@link BracketStringToPatternElement.Encoded} for the bracket string to pattern element supplied as a string
 * @category models
 */
export const BracketStringToPatternElement = S.String.pipe(
  S.decodeTo(PatternElement, {
    decode: SchemaGetter.transformEffect(decodePatternElement),
    encode: SchemaGetter.transform(encodePatternElement)
  }),
  $I.annotate("BracketStringToPatternElement", {
    description: "Decoder for bracket strings that resolve to exactly one supported pattern element variant."
  })
)

export type BracketStringToPatternElement = typeof BracketStringToPatternElement.Type

export declare namespace BracketStringToPatternElement {
  /**
   * Encoded representation of {@link BracketStringToPatternElement}.
   *
   * @see {@link BracketStringToPatternElement} for the schema that checks the bracket string to pattern element supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Decoder for non-empty arrays of supported bracket-string pattern elements.
 *
 * **Example** (Decoding several bracket strings)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { PatternElementsFromString } from "@beep/nlp-processing/Core/PatternParsers"
 *
 * S.decodeEffect(PatternElementsFromString)(["[ADJ]", "[|the]"]).pipe(Effect.runSync).length // => 2
 * ```
 *
 * @see {@link PatternElementsFromString.Encoded} for the `readonly [string, ...ReadonlyArray<string>]` input for PatternElementsFromString
 * @see {@link BracketStringToPatternElement} for how the parser reads each element
 * @category models
 */
export const PatternElementsFromString = S.NonEmptyArray(BracketStringToPatternElement).pipe(
  $I.annotate("PatternElementsFromString", {
    description: "Decoder for non-empty arrays of supported bracket-string pattern elements."
  })
)

export type PatternElementsFromString = typeof PatternElementsFromString.Type

export declare namespace PatternElementsFromString {
  /**
   * Encoded representation of {@link PatternElementsFromString}.
   *
   * @see {@link PatternElementsFromString} for the schema that checks the `readonly [string, ...ReadonlyArray<string>]` input for PatternElementsFromString
   * @category models
   */
  export type Encoded = readonly [string, ...ReadonlyArray<string>]
}

/**
 * Reads pattern elements from a non-empty list of bracket strings, in order, failing with the schema's error on a list
 * it cannot read.
 *
 * **Example** (Reading mixed bracket strings)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import { PatternFromString } from "@beep/nlp-processing/Core/PatternParsers"
 *
 * PatternFromString(["[ADJ|NOUN]", "[DATE]", "[|the]"]).pipe(
 *   Effect.map(A.map((element) => element._tag)),
 *   Effect.runSync
 * )
 * // => ["PosPatternElement", "EntityPatternElement", "LiteralPatternElement"]
 * ```
 *
 * @category converting
 */
export const PatternFromString: (
  input: PatternElementsFromString.Encoded
) => Effect.Effect<PatternElementsFromString, S.SchemaError> = S.decodeEffect(PatternElementsFromString)
