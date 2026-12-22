/**
 * THE ITEMS PAGE'S ONE SEARCH BOX, READ INTO WORDS THE DATABASE CAN ANSWER. A person types a few words; each word
 * must be found somewhere in an item's name, SKU or description, in any order. What "found" means is decided here,
 * in pure functions, so the rule can be read and tested without a database:
 *
 * **Details**
 *
 * - a word of 3 characters or more is looked up in the full-text index (FTS5, trigram tokenizer), which finds it
 *   anywhere inside a word, ignoring case and accents: "brack" finds "Steel bracket 40 mm", "BLT-0" finds "BLT-0042";
 * - a word of 1 or 2 characters ("m8") is too short for the index and is compared as text with LIKE;
 * - a word of 4 characters or more that the organization's items do not contain as typed is read as a word with one
 *   letter wrong, missing, extra, or two letters swapped ("brakcet", "bolts"), compared as text with LIKE, as long as
 *   each of those spellings fits in `likeBytes`; a longer word is looked up only as typed.
 *
 * The one thing not to break: a word is only ever bound as a parameter. `phrase` makes it one FTS5 string, so its
 * quotes, `*`, `^`, `:`, `NEAR` and `AND` are text; `contains` escapes LIKE's `%`, `_` and `\`.
 *
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The longest search a person can type, in characters. The box stops there and the server refuses more.
 *
 * @category constants
 */
export const maxSearch = 200

/**
 * The most words one search narrows by. Later words are left out (and the box says so).
 *
 * @category constants
 */
export const maxSearchWords = 8

/**
 * The shortest word the full-text index can find: its trigram tokenizer reads three characters at a time.
 *
 * @category constants
 */
export const indexedFrom = 3

/**
 * The shortest word that may have one letter wrong. Shorter words have too many neighbours to guess from.
 *
 * @category constants
 */
export const closeFrom = 4

/**
 * The longest LIKE pattern the database compares, in bytes of UTF-8: D1 refuses a longer one and answers nothing. A
 * word whose one-letter-off spellings run longer (about 48 plain letters) is looked up only as typed.
 *
 * @category constants
 */
export const likeBytes = ByteSize.bytes(50)

/**
 * Words to find in an item's name, SKU or description, in any order, ignoring case and accents; empty for no search
 *
 * **Details**
 *
 * What a person typed into the search box. Empty when they are not searching.
 *
 * @see {@link ItemSearchText.Encoded} for the item search text supplied as a string
 * @category models
 */
export const ItemSearchText = S.String.check(S.isMaxLength(maxSearch)).pipe(
  $I.annotate("ItemSearchText", {
    description:
      "Words to find in an item's name, SKU or description, in any order, ignoring case and accents; empty for no search"
  })
)
export type ItemSearchText = typeof ItemSearchText.Type
export declare namespace ItemSearchText {
  /**
   * The encoded value of `ItemSearchText`, written out.
   *
   * @see {@link ItemSearchText} for the schema that checks the item search text supplied as a string
   * @category models
   */
  export type Encoded = string
}
