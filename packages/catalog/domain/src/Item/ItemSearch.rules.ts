/**
 * What a search of the items looks for: the words of the text typed, how each is matched (as typed, as its start, or
 * one letter off), and in what order the items that hold them come. Nothing here is SQL: the host turns the plan
 * into statements.
 * Commas and semicolons around a word are how people list words ("nut, bolt"), not part of what they look for.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Utf8 from "@beep/text/Utf8"

import {
  closeFrom,
  indexedFrom,
  likeBytes,
  maxSearchWords
} from "@inventory/catalog-contract/Item/values/ItemSearchText.value"

import { $I } from "../internal/identity.ts"
const edges = /^[,;]+|[,;]+$/g

const everyWord = (text: string): ReadonlyArray<string> => {
  const plain = Str.toLowerCase(Str.replace(/\p{M}+/gu, "")(Str.normalize("NFD")(text)))
  const spaced = Str.replace(/\p{Cc}+/gu, " ")(plain)
  const words = A.filter(
    A.map(Str.split(/\s+/)(Str.trim(spaced)), (word) => Str.replace(edges, "")(word)),
    Str.isNonEmpty
  )
  return A.dedupe(words)
}

/**
 * The words of a search, as the database compares them: lower case, accents taken off ("Écrou" is "ecrou"), control
 * characters read as spaces, commas and semicolons around a word dropped, each word once, at most `maxSearchWords`.
 *
 * **Example** (Normalizing and deduplicating search words)
 *
 * ```ts
 * import { searchWords } from "@inventory/catalog-domain/Item/ItemSearch.rules"
 *
 * searchWords("  Split  LOCK, washer m8 lock ")
 * // => ["split", "lock", "washer", "m8"]
 * ```
 *
 * @category converting
 */
export const searchWords = (text: string): ReadonlyArray<string> => A.take(everyWord(text), maxSearchWords)

/**
 * How many words of a search are left out because it has more than `maxSearchWords`.
 *
 * **Example** (Counting words beyond the eight-word limit)
 *
 * ```ts
 * import { wordsLeftOut } from "@inventory/catalog-domain/Item/ItemSearch.rules"
 *
 * wordsLeftOut("one two three four five six seven eight nine ten")
 * // => 2
 * ```
 *
 * @category getters
 */
export const wordsLeftOut = (text: string): number => Math.max(0, everyWord(text).length - maxSearchWords)

/**
 * A word's length in characters, as the index and LIKE count them (an accented letter is one).
 *
 * @category getters
 */
export const characters = (word: string): number => A.fromIterable(word).length

/**
 * A word as one FTS5 string: in double quotes, a double quote inside doubled. Whatever the word holds (`*`, `^`,
 * `:`, `(`, `NEAR`, `AND`, `-`) is then text to find, never query syntax.
 *
 * **Example** (Escaping an inch mark in a search phrase)
 *
 * ```ts
 * import { phrase } from "@inventory/catalog-domain/Item/ItemSearch.rules"
 *
 * phrase('1/8"')
 * // => "\"1/8\"\"\""
 * ```
 *
 * @category converting
 */
export const phrase = (word: string): string => `"${Str.replaceAll('"', '""')(word)}"`

/** LIKE's own characters escaped with a backslash, for a pattern compared with `ESCAPE '\'`. */
const literal = (text: string): string => Str.replace(/[\\%_]/g, "\\$&")(text)

/**
 * A LIKE pattern that finds the word anywhere in a value, its own `%`, `_` and `\` escaped.
 *
 * **Example** (Matching a literal percent sign)
 *
 * ```ts
 * import { contains } from "@inventory/catalog-domain/Item/ItemSearch.rules"
 *
 * contains("50%")
 * // => "%50\\%%"
 * ```
 *
 * @category converting
 */
export const contains = (word: string): string => `%${literal(word)}%`

/**
 * Every LIKE pattern that finds the word with one difference: one letter missing ("washr" finds "washer"), one
 * extra ("gasgket" finds "gasket"), one wrong ("brackit" finds "bracket"), or two neighbours swapped ("swivle"
 * finds "swivel"). A difference at either end is covered by dropping that letter, because the pattern finds the
 * word inside a longer one. Each pattern once.
 *
 * **Example** (Allow a missing letter in a search word)
 *
 * ```ts
 * import { closeMatches } from "@inventory/catalog-domain/Item/ItemSearch.rules"
 *
 * closeMatches("nutt").slice(0, 6)
 * // => ["%utt%", "%ntt%", "%nut%", "%n_tt%", "%nu_t%", "%n_utt%"]
 * ```
 *
 * @category converting
 */
export const closeMatches = (word: string): ReadonlyArray<string> => {
  const letters = A.map(A.fromIterable(word), literal)
  const n = letters.length
  if (n < 2) return []
  const join = (parts: ReadonlyArray<string>) => `%${A.join(parts, "")}%`
  const before = (i: number) => A.take(letters, i)
  const after = (i: number) => A.drop(letters, i)
  // `A.range` is never empty (a range that runs backwards is its start), so an empty one is said here.
  const indices: {
    (to: number): (from: number) => ReadonlyArray<number>
    (from: number, to: number): ReadonlyArray<number>
  } = dual(2, (from: number, to: number): ReadonlyArray<number> => (from > to ? [] : A.range(from, to)))
  const dropped = A.map(indices(0, n - 1), (i) => join([...before(i), ...after(i + 1)]))
  const wrong = A.map(indices(1, n - 2), (i) => join([...before(i), "_", ...after(i + 1)]))
  const missing = A.map(indices(1, n - 1), (i) => join([...before(i), "_", ...after(i)]))
  // Each letter with the one after it.
  const swapped = A.flatMap(A.zip(letters, A.drop(letters, 1)), ([a, b], i) =>
    a === b ? [] : [join([...before(i), b, a, ...after(i + 2)])]
  )
  return A.dedupe([...dropped, ...wrong, ...missing, ...swapped])
}

/**
 * How a search compares one word with stored items.
 *
 * **Details**
 *
 *  `Indexed`: looked up in the full-text index as typed. `Contains`: too short
 * for the index, compared as text. `Close`: not in the organization's items as typed, so compared with one letter
 * different.
 *
 * @see {@link WordMatch.Encoded} for the input alternatives including `Indexed.Encoded` and `Contains.Encoded`
 * @category models
 */
export const WordMatch = S.TaggedUnion({
  Indexed: { word: S.String, phrase: S.String },
  Contains: { word: S.String, patterns: S.Array(S.String) },
  Close: { word: S.String, patterns: S.Array(S.String) }
}).pipe($I.annotate("WordMatch", { description: "How a search compares one word with stored items." }))
export type WordMatch = typeof WordMatch.Type
export declare namespace WordMatch {
  /**
   * A word to find using the item search index.
   *
   * @category models
   */
  export type Indexed = Extract<WordMatch, { readonly _tag: "Indexed" }>
  /**
   * A word to find using the item search index.
   *
   * @category models
   */
  export namespace Indexed {
    /**
     * The `Indexed` shape as it is encoded.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Indexed"; readonly word: string; readonly phrase: string }
  }
  /**
   * A short word to find inside the stored search text.
   *
   * @category models
   */
  export type Contains = Extract<WordMatch, { readonly _tag: "Contains" }>
  /**
   * A short word to find inside the stored search text.
   *
   * @category models
   */
  export namespace Contains {
    /**
     * The `Contains` shape as it is encoded.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Contains"; readonly word: string; readonly patterns: ReadonlyArray<string> }
  }
  /**
   * A long word to find with patterns that allow a small spelling difference.
   *
   * @category models
   */
  export type Close = Extract<WordMatch, { readonly _tag: "Close" }>
  /**
   * A long word to find with patterns that allow a small spelling difference.
   *
   * @category models
   */
  export namespace Close {
    /**
     * The `Close` shape as it is encoded.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Close"; readonly word: string; readonly patterns: ReadonlyArray<string> }
  }
  /**
   * The `WordMatch` shape as it is encoded.
   *
   * @see {@link WordMatch} for the schema that distinguishes the cases including `Indexed.Encoded` and `Contains.Encoded`
   * @category models
   */
  export type Encoded = Indexed.Encoded | Contains.Encoded | Close.Encoded
}

const { Close, Contains, Indexed } = WordMatch.cases

/**
 * The words that need asking first whether the organization's items contain them as typed: those long enough to be
 * read with one letter different if they do not.
 *
 * @category getters
 */
export const wordsToCheck = (words: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(words, (word) => characters(word) >= closeFrom)

/**
 * How each word is compared, given which words the organization's items contain as typed (`found`, from the
 * index). A word the items contain is never read as a typo, so a correctly typed word never brings in near misses.
 * A word whose near spellings would not fit in `likeBytes` is looked up as typed: it finds what holds it, or nothing,
 * and never fails the search.
 *
 * **Details**
 *
 * `plan({ words: ["m8", "washr"], found: [] })`
 * [WordMatch.Contains.make({ word: "m8", patterns: ["%m8%"] }), WordMatch.Close.make({ word: "washr", patterns: [...] })]
 *
 * **Example** (Use a substring for a short word and close matches for a longer unknown one)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { plan } from "@inventory/catalog-domain/Item/ItemSearch.rules"
 *
 * const matches = plan({ words: ["m8", "washr"], found: [] })
 * A.map(matches, (match) => match._tag) // => ["Contains", "Close"]
 * ```
 *
 * @category getters
 */
export const plan = (input: {
  readonly words: ReadonlyArray<string>
  readonly found: ReadonlyArray<string>
}): ReadonlyArray<WordMatch> =>
  A.map(input.words, (word): WordMatch => {
    const n = characters(word)
    if (n < indexedFrom) return Contains.make({ word, patterns: [contains(word)] })
    if (n < closeFrom || A.contains(input.found, word)) return Indexed.make({ word, phrase: phrase(word) })
    const patterns = closeMatches(word)
    return A.every(patterns, (pattern) => ByteSize.isLessThanOrEqualTo(Utf8.size(pattern), likeBytes))
      ? Close.make({ word, patterns })
      : Indexed.make({ word, phrase: phrase(word) })
  })
