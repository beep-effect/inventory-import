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

import type { LocaleTag } from "@beep/locale/LocaleTag"
import { PropertyType } from "@beep/table-schema/Property"

import type { Metadata, PropertyReader } from "./Metadata.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { saidOf } from "./Said.rules.ts"

// Text matches with capitals and accents ignored, and no further (decision
// text-matches-with-capitals-and-accents-ignored): both sides are decomposed (NFD), their combining marks removed and
// lower-cased in the reader's language, so "cafe" finds "Café". A letter that is not a base letter plus a mark stays
// itself: "ß" is not "ss" and "ø" is not "o".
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
 * @category converting
 */
export const fold = (locale: LocaleTag): ((text: string) => string) =>
  flow(Str.normalize("NFD"), Str.replace(/\p{M}/gu, ""), Str.toLocaleLowerCase(locale))

/**
 * The words of a search, folded: the text split on white space, the empty pieces at its ends dropped. No words searches nothing.
 *
 * @category converting
 */
export const wordsOf: {
  /**
   * Data-last: the locale first, for a reader made once and asked of each search.
   *
   * **Example** (Fold a typed search in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { wordsOf } from "@inventory/data-table/Search.rules"
   *
   * pipe("  Crème  Brûlée ", wordsOf("en")) // => ["creme", "brulee"]
   * ```
   */
  (locale: LocaleTag): (text: string) => ReadonlyArray<string>
  /**
   * Data-first: the typed text and the locale.
   *
   * **Example** (A blank search has no words)
   *
   * ```ts
   * import { wordsOf } from "@inventory/data-table/Search.rules"
   *
   * wordsOf("   ", "en") // => []
   * ```
   */
  (text: string, locale: LocaleTag): ReadonlyArray<string>
} = dual(2, (text: string, locale: LocaleTag): ReadonlyArray<string> =>
  pipe(text, Str.split(/\s+/u), A.filter(Str.isNonEmpty), A.map(fold(locale)))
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
  // Each stored text in the column's words where it gives them, else as stored.
  const read = O.match(O.fromUndefinedOr(column.words), {
    onNone: () => textsOf,
    onSome: (words) => flow(textsOf, A.map(words))
  })
  return {
    texts: (row) => O.match(column.reader.value(row), { onNone: A.empty<string>, onSome: read })
  }
}

/**
 * Whether a row matches a search: every word is found in the folded texts of the searched columns, joined by spaces.
 * No words matches every row.
 *
 * @category predicates
 */
export const matchesSearch: {
  /**
   * Data-last: the searched columns and the locale first, then the words: a matcher kept while the columns stay.
   *
   * **Example** (Keep the matcher, change the words)
   *
   * ```ts
   * import { matchesSearch, wordsOf } from "@inventory/data-table/Search.rules"
   *
   * interface Item {
   *   readonly sku: string
   *   readonly name: string
   * }
   * const matching = matchesSearch<Item>([{ texts: (item) => [item.sku, item.name] }], "en")
   * const found = matching(wordsOf("crème", "en"))({ sku: "SHH-9574", name: "Crème brûlée" })
   * found // => true
   * ```
   */
  <Row>(
    columns: ReadonlyArray<SearchColumn<Row>>,
    locale: LocaleTag
  ): (words: ReadonlyArray<string>) => (row: Row) => boolean
  /**
   * Data-first: the words, the searched columns and the locale; the answer reads one row.
   *
   * **Example** (Every word must be found)
   *
   * ```ts
   * import { matchesSearch, wordsOf } from "@inventory/data-table/Search.rules"
   *
   * interface Item {
   *   readonly name: string
   * }
   * const matches = matchesSearch<Item>(wordsOf("brulee tart", "en"), [{ texts: (item) => [item.name] }], "en")
   * matches({ name: "Crème brûlée" }) // => false
   * ```
   */
  <Row>(
    words: ReadonlyArray<string>,
    columns: ReadonlyArray<SearchColumn<Row>>,
    locale: LocaleTag
  ): (row: Row) => boolean
} = dual(
  3,
  <Row>(
    words: ReadonlyArray<string>,
    columns: ReadonlyArray<SearchColumn<Row>>,
    locale: LocaleTag
  ): ((row: Row) => boolean) => {
    if (A.isReadonlyArrayEmpty(words)) {
      return () => true
    }
    const folded = fold(locale)
    return (row) => {
      const haystack = folded(
        A.join(
          A.flatMap(columns, (column) => column.texts(row)),
          " "
        )
      )
      return A.every(words, (word) => Str.includes(word)(haystack))
    }
  }
)

const isText = (type: PropertyType): boolean =>
  PropertyType.matchOrElse(
    type,
    { String: () => true, Array: ({ elementType }) => PropertyType.guards.String(elementType) },
    () => false
  )

// The search box reads the table's named columns that hold text, or a list of texts, each as the person reads it (in
// the owner's words where the column gives them, else as stored), as
// the decision "search reads the text columns as shown" says.
/**
 * The columns a table's search box reads: each named column of text or of a list of texts, in the owner's words where
 * the column gives them.
 *
 * @category constructors
 */
export const searchColumnsOf = <Row>(table: {
  readonly metadata: Metadata<Row>
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
}): ReadonlyArray<SearchColumn<Row>> =>
  A.flatMap(table.columns, (column) =>
    isText(column.property.definition.dataType)
      ? pipe(
          A.findFirst(table.metadata.ordered, (reader) => reader.name === column.property.name),
          O.map((reader) =>
            searchColumn({
              reader,
              words: (stored: string) => saidOf(column, stored).text
            })
          ),
          O.toArray
        )
      : A.empty()
  )
