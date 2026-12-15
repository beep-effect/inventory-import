/**
 * The string and token helpers of wink-nlp-utils as an Effect service: case, cleaning, sentences, n-grams and
 * phonetic codes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import winkNlpUtils from "wink-nlp-utils"

import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"

import { observeWinkWorkflow } from "./WinkObservability.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * Result of an n-gram analysis: the count of each n-gram, the total and the number of distinct n-grams.
 *
 * @category models
 */
export class NGramResult extends S.Opaque<NGramResult, { readonly brand: unique symbol }>()(
  S.Struct({
    ngrams: S.Record(S.String, S.Natural).pipe(S.annotateKey({ description: "The count of each n-gram." })),
    totalNGrams: S.Natural.pipe(S.annotateKey({ description: "The number of n-grams counted." })),
    uniqueNGrams: S.Natural.pipe(S.annotateKey({ description: "The number of distinct n-grams." }))
  }).pipe(
    $I.annotate("NGramResult", {
      description:
        "Result of an n-gram analysis: the count of each n-gram, the total and the number of distinct n-grams."
    })
  )
) {}

export declare namespace NGramResult {
  /**
   * Encoded representation of {@link NGramResult}.
   *
   * @category models
   */
  export interface Encoded {
    readonly ngrams: { readonly [x: string]: number }
    readonly totalNGrams: number
    readonly uniqueNGrams: number
  }
}

/**
 * Failure raised while calling wink-nlp-utils helpers.
 *
 * @category errors
 */
export class WinkUtilsError extends S.TaggedError<WinkUtilsError, { readonly brand: unique symbol }>(
  $I.id("WinkUtilsError")
)(
  "WinkUtilsError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The failure the helper raised." }),
      S.overrideToEquivalence(alwaysEquivalent)
    ),
    message: S.String.pipe(S.annotateKey({ description: "What failed, with the cause rendered." })),
    operation: S.String.pipe(S.annotateKey({ description: "The helper that failed." }))
  },
  { description: "Failure raised while calling wink-nlp-utils helpers." }
) {
  static readonly equivalence = S.toEquivalence(WinkUtilsError)

  static readonly fromCause: {
    (operation: string): (cause: unknown) => WinkUtilsError
    (cause: unknown, operation: string): WinkUtilsError
  } = dual(2, (cause: unknown, operation: string): WinkUtilsError =>
    WinkUtilsError.make({
      cause,
      message: `Wink utility ${operation} failed: ${Inspectable.toStringUnknown(cause)}`,
      operation
    })
  )
}

export declare namespace WinkUtilsError {
  /**
   * Encoded representation of {@link WinkUtilsError}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WinkUtilsError"
    readonly cause: S.Json
    readonly message: string
    readonly operation: string
  }
}

/**
 * The helpers of the wink utilities service.
 *
 * @category services
 */
export interface WinkUtilsShape {
  /** The bag of n-grams of a text, each with its count. */
  readonly bagOfNGrams: {
    (size: number): (self: string) => Effect.Effect<NGramResult, WinkUtilsError>
    (self: string, size: number): Effect.Effect<NGramResult, WinkUtilsError>
  }
  /** The edge n-grams of a text. */
  readonly edgeNGrams: {
    (size: number): (self: string) => Effect.Effect<NGramResult, WinkUtilsError>
    (self: string, size: number): Effect.Effect<NGramResult, WinkUtilsError>
  }
  /** The text in lower case. */
  readonly lowerCase: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The phonetic code of each token. */
  readonly phonetize: (tokens: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>, WinkUtilsError>
  /** The text without elisions. */
  readonly removeElisions: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The text with runs of whitespace collapsed. */
  readonly removeExtraSpaces: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The text without HTML tags. */
  readonly removeHTMLTags: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The text without punctuation. */
  readonly removePunctuations: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The text without special characters. */
  readonly removeSplChars: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The text with letters and digits only. */
  readonly retainAlphaNums: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The sentences of a text. */
  readonly sentences: (text: string) => Effect.Effect<ReadonlyArray<string>, WinkUtilsError>
  /** The set of n-grams of a text. */
  readonly setOfNGrams: {
    (size: number): (self: string) => Effect.Effect<NGramResult, WinkUtilsError>
    (self: string, size: number): Effect.Effect<NGramResult, WinkUtilsError>
  }
  /** The soundex code of each token. */
  readonly soundex: (tokens: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>, WinkUtilsError>
  /** The text without leading and trailing whitespace. */
  readonly trim: (text: string) => Effect.Effect<string, WinkUtilsError>
  /** The text in upper case. */
  readonly upperCase: (text: string) => Effect.Effect<string, WinkUtilsError>
}

/**
 * The wink utilities service.
 *
 * **Example** (Counting bigrams)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { WinkUtils, WinkUtilsLive } from "@beep/wink/WinkUtils"
 *
 * const program = Effect.gen(function* () {
 *   const utils = yield* WinkUtils
 *   return yield* utils.bagOfNGrams("banana", 2)
 * }).pipe(Effect.provide(WinkUtilsLive))
 * ```
 *
 * @category services
 */
export class WinkUtils extends Context.Service<WinkUtils, WinkUtilsShape>()($I.id("WinkUtils")) {}

const observeUtils = (operation: string) => observeWinkWorkflow({ name: `utils.${operation}` })

const isCountRecord = (value: unknown): value is { readonly [key: string]: unknown } =>
  P.isObject(value) && !P.isIterable(value)

const sanitizeCount = (count: unknown): number => (P.isNumber(count) && count >= 0 ? Math.floor(count) : 0)

const fromEntries = (entries: ReadonlyArray<string>): NGramResult =>
  NGramResult.make({
    ngrams: R.fromEntries(A.map(entries, (entry) => [entry, 1] as const)),
    totalNGrams: entries.length,
    uniqueNGrams: entries.length
  })

const sanitizeNGramResult = (value: unknown): NGramResult => {
  if (P.isIterable(value) && !P.isString(value)) {
    return fromEntries(A.filter(A.fromIterable(value), P.isString))
  }
  if (!isCountRecord(value)) {
    return NGramResult.make({ ngrams: {}, totalNGrams: 0, uniqueNGrams: 0 })
  }
  const ngrams = R.map(value, sanitizeCount)
  return NGramResult.make({
    ngrams,
    totalNGrams: Num.sumAll(R.values(ngrams)),
    uniqueNGrams: R.size(ngrams)
  })
}

const stringOperation = (operation: {
  readonly name: string
  readonly apply: (text: string) => string
}): ((text: string) => Effect.Effect<string, WinkUtilsError>) =>
  Effect.fn(`Wink.WinkUtils.${operation.name}`)(function* (text: string): Effect.fn.Return<string, WinkUtilsError> {
    return yield* Effect.try({ try: () => operation.apply(text), catch: WinkUtilsError.fromCause(operation.name) })
  }, observeUtils(operation.name))

const tokenOperation = (operation: {
  readonly name: string
  readonly apply: (tokens: Array<string>) => ReadonlyArray<string>
}): ((tokens: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>, WinkUtilsError>) =>
  Effect.fn(`Wink.WinkUtils.${operation.name}`)(function* (
    tokens: ReadonlyArray<string>
  ): Effect.fn.Return<ReadonlyArray<string>, WinkUtilsError> {
    return yield* Effect.try({
      try: () => operation.apply(A.fromIterable(tokens)),
      catch: WinkUtilsError.fromCause(operation.name)
    })
  }, observeUtils(operation.name))

interface NGramInput {
  /** The number of characters in each n-gram. */
  readonly size: number
  /** The text the n-grams are read from. */
  readonly text: string
}

const ngramOperation = (operation: {
  readonly name: string
  readonly apply: (input: NGramInput) => unknown
}): WinkUtilsShape["bagOfNGrams"] =>
  dual(
    2,
    Effect.fn(`Wink.WinkUtils.${operation.name}`)(function* (
      self: string,
      size: number
    ): Effect.fn.Return<NGramResult, WinkUtilsError> {
      return yield* Effect.try({
        try: () => sanitizeNGramResult(operation.apply({ size, text: self })),
        catch: WinkUtilsError.fromCause(operation.name)
      })
    }, observeUtils(operation.name))
  )

const makeWinkUtils = Effect.sync(() => {
  const {
    bagOfNGrams: bagOfNGramsOf,
    edgeNGrams: edgeNGramsOf,
    lowerCase: lowerCaseOf,
    removeElisions: removeElisionsOf,
    removeExtraSpaces: removeExtraSpacesOf,
    removeHTMLTags: removeHTMLTagsOf,
    removePunctuations: removePunctuationsOf,
    removeSplChars: removeSplCharsOf,
    retainAlphaNums: retainAlphaNumsOf,
    sentences: sentencesOf,
    setOfNGrams: setOfNGramsOf,
    trim: trimOf,
    upperCase: upperCaseOf
  } = winkNlpUtils.string
  const { phonetize: phonetizeOf, soundex: soundexOf } = winkNlpUtils.tokens

  const bagOfNGrams: WinkUtilsShape["bagOfNGrams"] = ngramOperation({
    apply: ({ size, text }) => bagOfNGramsOf(text, size),
    name: "bagOfNGrams"
  })
  const edgeNGrams: WinkUtilsShape["edgeNGrams"] = ngramOperation({
    apply: ({ size, text }) => edgeNGramsOf(text, size),
    name: "edgeNGrams"
  })
  const setOfNGrams: WinkUtilsShape["setOfNGrams"] = ngramOperation({
    apply: ({ size, text }) => setOfNGramsOf(text, size),
    name: "setOfNGrams"
  })
  const lowerCase: WinkUtilsShape["lowerCase"] = stringOperation({ apply: lowerCaseOf, name: "lowerCase" })
  const removeElisions: WinkUtilsShape["removeElisions"] = stringOperation({
    apply: removeElisionsOf,
    name: "removeElisions"
  })
  const removeExtraSpaces: WinkUtilsShape["removeExtraSpaces"] = stringOperation({
    apply: removeExtraSpacesOf,
    name: "removeExtraSpaces"
  })
  const removeHTMLTags: WinkUtilsShape["removeHTMLTags"] = stringOperation({
    apply: removeHTMLTagsOf,
    name: "removeHTMLTags"
  })
  const removePunctuations: WinkUtilsShape["removePunctuations"] = stringOperation({
    apply: removePunctuationsOf,
    name: "removePunctuations"
  })
  const removeSplChars: WinkUtilsShape["removeSplChars"] = stringOperation({
    apply: removeSplCharsOf,
    name: "removeSplChars"
  })
  const retainAlphaNums: WinkUtilsShape["retainAlphaNums"] = stringOperation({
    apply: retainAlphaNumsOf,
    name: "retainAlphaNums"
  })
  const trim: WinkUtilsShape["trim"] = stringOperation({ apply: trimOf, name: "trim" })
  const upperCase: WinkUtilsShape["upperCase"] = stringOperation({ apply: upperCaseOf, name: "upperCase" })
  const phonetize: WinkUtilsShape["phonetize"] = tokenOperation({ apply: phonetizeOf, name: "phonetize" })
  const soundex: WinkUtilsShape["soundex"] = tokenOperation({ apply: soundexOf, name: "soundex" })
  const sentences: WinkUtilsShape["sentences"] = Effect.fn("Wink.WinkUtils.sentences")(function* (
    text: string
  ): Effect.fn.Return<ReadonlyArray<string>, WinkUtilsError> {
    return yield* Effect.try({ try: () => sentencesOf(text), catch: WinkUtilsError.fromCause("sentences") })
  }, observeUtils("sentences"))

  return WinkUtils.of({
    bagOfNGrams,
    edgeNGrams,
    lowerCase,
    phonetize,
    removeElisions,
    removeExtraSpaces,
    removeHTMLTags,
    removePunctuations,
    removeSplChars,
    retainAlphaNums,
    sentences,
    setOfNGrams,
    soundex,
    trim,
    upperCase
  })
}).pipe(observeWinkWorkflow({ name: "utils.make" }))

/**
 * The live wink utilities layer.
 *
 * @category layers
 */
export const WinkUtilsLive = Layer.effect(WinkUtils, makeWinkUtils)
