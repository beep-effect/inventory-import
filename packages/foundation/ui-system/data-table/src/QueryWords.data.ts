/**
 * The words of the table's query, each set once: what each comparison says on each kind of column (today's words,
 * `data-table-utils.ts`), the count line, the empty row and a refused query's sentences.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { ConditionKind, Join } from "@beep/table-schema/Condition"
import type { OperandFamily, PropertyOperator } from "@beep/table-schema/FilterPolicy"

import { cellWords } from "./CellWords.data.ts"
import type { operatorOrder } from "./QueryEdit.data.ts"

const isEmpty = "Is empty"
const isNotEmpty = "Is not empty"
const is = "Is"
const isNot = "Is not"

/**
 * The table's query words.
 *
 * @category constants
 */
export const queryWords = {
  /**
   * What each comparison says on each kind of column, in today's words (capitalized as today's lists are; the
   * operator picker sets them in lower case), the additions after them in the same voice.
   */
  operators: {
    Text: {
      Contains: "Contains",
      DoesNotContain: "Does not contain",
      Is: is,
      IsNot: isNot,
      IsNotSet: isEmpty,
      IsSet: isNotEmpty,
      StartsWith: "Starts with",
      EndsWith: "Ends with"
    },
    Number: {
      Is: is,
      IsNot: isNot,
      Lt: "Is less than",
      Lte: "Is less than or equal to",
      Gt: "Is greater than",
      Gte: "Is greater than or equal to",
      Between: "Is between",
      IsNotSet: isEmpty,
      IsSet: isNotEmpty
    },
    Date: {
      Is: is,
      IsNot: isNot,
      Lt: "Is before",
      Gt: "Is after",
      Lte: "Is on or before",
      Gte: "Is on or after",
      Between: "Is between",
      IsNotSet: isEmpty,
      IsSet: isNotEmpty
    },
    Select: {
      IsAnyOf: "Has any of",
      IsNoneOf: "Has none of",
      Is: is,
      IsNot: isNot,
      IsNotSet: isEmpty,
      IsSet: isNotEmpty
    },
    Boolean: { Is: is, IsNot: isNot },
    List: {
      HasAnyOf: "Has any of",
      HasAllOf: "Has all of",
      HasNoneOf: "Has none of",
      IsNotSet: isEmpty,
      IsSet: isNotEmpty
    },
    Fields: { IsNotSet: isEmpty, IsSet: isNotEmpty }
  },
  yes: "Yes",
  no: "No",
  item: "item",
  items: "items",
  of: "of",
  /** The quick facet's entry for the rows with no value (today's held lists' word). */
  notSet: "Not set",
  /** Today's Items empty row, with a filter on and no search. */
  noItemsMatch: "No items match these filters.",
  /** Today's Items empty row with a search: "No items match “x”[ with these filters]. Clear the search". */
  noItemsMatchSearch: { before: "No items match “", after: "”", withFilters: " with these filters", end: "." },
  /** Generic table empty row with a search: "No rows match “x”[ with these filters]. Clear the search". */
  noRowsMatchSearch: { before: "No rows match “", after: "”", withFilters: " with these filters", end: "." },
  clearTheSearch: "Clear the search",
  showAll: "Show all",
  searchItems: "Search items",
  refused: "The table could not apply this:",
  /** What the address held that the table could not read: "The address held … left out: x; y." */
  addressRefused: { before: "The address held what this table could not read, so it was left out: ", after: "." },
  cannotCompare: { before: "cannot be compared with “", after: "”." },
  cannotSort: "cannot be sorted.",
  notAColumn: "is not a column of this table.",
  emptyJoin: "A group of filters is empty.",
  notReadable: { before: "is not", so: "so", cannotUse: "cannot use it." },
  operandKind: { before: "cannot be compared with", after: "." },
  notOffered: { before: "is not offered for", after: "." }
} as const satisfies {
  readonly operators: {
    readonly [K in ConditionKind]: R.ReadonlyRecord<(typeof operatorOrder)[K][number], string>
  }
  readonly [key: string]: unknown
}

/**
 * A filter's join as the filter menu shows it between two rows.
 *
 * @category constants
 */
export const joinWords = { And: "and", Or: "or" } as const satisfies R.ReadonlyRecord<Join, string>

/**
 * The port's comparisons in today's words, lower case inside a refused query's sentence.
 *
 * @category constants
 */
export const portOperatorWords = {
  Lt: "is less than",
  Gt: "is greater than",
  Lte: "is less than or equal to",
  Gte: "is greater than or equal to",
  Eq: "is",
  In: "has any of",
  IsNull: "is empty",
  Contains: "has any of",
  ContainsText: "contains",
  StartsWith: "starts with",
  EndsWith: "ends with"
} as const satisfies R.ReadonlyRecord<PropertyOperator, string>

/**
 * The kind of value a comparison takes, as a refused query's sentence names it.
 *
 * @category constants
 */
export const familyWords = {
  Text: cellWords.kinds.String,
  Number: "a number",
  Boolean: cellWords.kinds.Boolean
} as const satisfies R.ReadonlyRecord<OperandFamily, string>

/**
 * The filter menu's title and the line under it, for a menu with filters and for one without.
 *
 * @category constants
 */
export const filterMenuHeadingWords = {
  filled: { title: "Filters", description: "Modify filters to refine your rows." },
  empty: { title: "No filters applied", description: "Add filters to refine your rows." }
} as const

/**
 * The sort menu's title and the line under it, for a menu with sort keys and for one without.
 *
 * @category constants
 */
export const sortMenuHeadingWords = {
  filled: { title: "Sort by", description: "Modify sorting to organize your rows." },
  empty: { title: "No sorting applied", description: "Add sorting to organize your rows." }
} as const
