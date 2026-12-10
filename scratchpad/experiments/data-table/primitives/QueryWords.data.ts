/**
 * The words of the table's query, each set once: what each comparison says on each kind of column (today's words,
 * `data-table-utils.ts`), the count line, the empty row and a refused query's sentences.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { ConditionKind, ConditionOperator, Join } from "@beep/table-schema/Condition"
import type { OperandFamily, PropertyOperator } from "@beep/table-schema/FilterPolicy"

import type { operatorOrder } from "../table/QueryEdit.rules.ts"
import { cellWords } from "./CellWords.data.ts"

const isEmpty = "Is empty"
const isNotEmpty = "Is not empty"
const is = "Is"
const isNot = "Is not"

/**
 * The table's query words.
 *
 * @category data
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
  clearTheSearch: "Clear the search",
  searchItems: "Search items",
  refused: "The table could not apply this:",
  cannotCompare: { before: "cannot be compared with “", after: "”." },
  cannotSort: "cannot be sorted.",
  notAColumn: "is not a column of this table.",
  emptyJoin: "A group of filters is empty.",
  notReadable: { before: "is not", so: "so", cannotUse: "cannot use it." },
  operandKind: { before: "cannot be compared with", after: "." },
  notOffered: { before: "is not offered for", after: "." }
} as const satisfies {
  readonly operators: {
    readonly [K in ConditionKind]: { readonly [Op in (typeof operatorOrder)[K][number]]: string }
  }
  readonly [key: string]: unknown
}

/**
 * What a comparison says on a kind of column; none where the kind does not offer it.
 *
 * @category getters
 */
export const operatorWord: {
  (operator: ConditionOperator): (kind: ConditionKind) => O.Option<string>
  (kind: ConditionKind, operator: ConditionOperator): O.Option<string>
} = dual(2, (kind: ConditionKind, operator: ConditionOperator): O.Option<string> => {
  const words: { readonly [Op in ConditionOperator]?: string } = queryWords.operators[kind]
  return O.fromUndefinedOr(words[operator])
})

// The port's leaves in today's words, lower case inside a sentence.
export const portOperatorWords: { readonly [K in PropertyOperator]: string } = {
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
}

export const familyWords: { readonly [K in OperandFamily]: string } = {
  Text: cellWords.kinds.String,
  Number: "a number",
  Boolean: cellWords.kinds.Boolean
}

// The join's words as today's menu shows them.
export const joinWords: { readonly [K in Join]: string } = { And: "and", Or: "or" }
