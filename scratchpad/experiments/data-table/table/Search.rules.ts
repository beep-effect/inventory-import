/**
 * The search box over held rows: the typed text split into words, each word found in the text of the searched
 * columns, case and accents ignored.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual, flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { PropertyReader } from "./Metadata.ts"

// PROVISIONAL R13: text matches with case and accents ignored. Both sides are decomposed (NFD), their combining marks
// removed and lower-cased in the reader's language. A letter that is not a base letter plus a mark stays itself:
// "ß" is not "ss" and "ø" is not "o".
/**
 * Folds text for matching: decomposed, its combining marks removed, lower-cased in the reader's language.
 *
 * **Example** (Fold an accented word)
 *
 * ```ts
 * import { fold } from "./Search.rules.ts"
 *
 * fold("en")("Árbol Größe") // => "arbol große"
 * ```
 *
 * @category rules
 */
export const fold = (locale: string): ((text: string) => string) =>
  flow(Str.normalize("NFD"), Str.replace(/\p{M}/gu, ""), Str.toLocaleLowerCase(locale))

/**
 * The words of a search, folded: the text trimmed and split on white space. No words searches nothing.
 *
 * @category rules
 */
export const wordsOf: {
  (locale: string): (text: string) => ReadonlyArray<string>
  (text: string, locale: string): ReadonlyArray<string>
} = dual(
  2,
  (text: string, locale: string): ReadonlyArray<string> =>
    pipe(Str.trim(text), Str.split(/\s+/u), A.filter(Str.isNonEmpty), A.map(fold(locale)))
)

/**
 * One column the search reads: the texts a row shows in it, as the person reads them.
 *
 * @category models
 */
export interface SearchColumn<Row> {
  readonly texts: (row: Row) => ReadonlyArray<string>
}

const textsOf = (value: unknown): ReadonlyArray<string> =>
  P.isString(value) ? A.of(value) : A.isArray(value) ? A.flatMap(value, textsOf) : A.empty()

/**
 * A searched column read from a property: its text, or each text of a list, put in the owner's words when the column
 * gives them. A value that is not text gives nothing to search.
 *
 * @category constructors
 */
export const searchColumn = <Row, A>(column: {
  readonly reader: PropertyReader<Row, A>
  readonly words?: (stored: string) => string
}): SearchColumn<Row> => {
  const words = column.words ?? ((stored: string) => stored)
  return {
    texts: (row) => O.match(column.reader.get(row), { onNone: A.empty<string>, onSome: flow(textsOf, A.map(words)) })
  }
}

/**
 * Whether a row matches a search: every word is found in the folded texts of the searched columns, joined by spaces.
 * No words matches every row.
 *
 * @category rules
 */
export const matchesSearch: {
  <Row>(
    columns: ReadonlyArray<SearchColumn<Row>>,
    locale: string
  ): (words: ReadonlyArray<string>) => (row: Row) => boolean
  <Row>(words: ReadonlyArray<string>, columns: ReadonlyArray<SearchColumn<Row>>, locale: string): (row: Row) => boolean
} = dual(3, <Row>(
  words: ReadonlyArray<string>,
  columns: ReadonlyArray<SearchColumn<Row>>,
  locale: string
): ((row: Row) => boolean) => {
  if (A.isReadonlyArrayEmpty(words)) {
    return () => true
  }
  const folded = fold(locale)
  return (row) => {
    const haystack = folded(A.join(A.flatMap(columns, (column) => column.texts(row)), " "))
    return A.every(words, (word) => Str.includes(word)(haystack))
  }
})
