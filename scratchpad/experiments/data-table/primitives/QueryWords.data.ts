/**
 * The words of the table's toolbar, each set once: what each filter operator says, which way a sort runs for each
 * kind of value, the buttons and menu items, and the fixed parts of its sentences.
 *
 * @packageDocumentation
 */
import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { ConditionOperator } from "../table/Condition.ts"

/**
 * Which way a sort runs, in the words of one kind of value: the smallest first, then the largest first.
 *
 * @category models
 */
export interface DirectionWords {
  readonly asc: string
  readonly desc: string
}

const text: DirectionWords = { asc: "A to Z", desc: "Z to A" }
const numbers: DirectionWords = { asc: "Smallest first", desc: "Largest first" }
const days: DirectionWords = { asc: "Oldest first", desc: "Newest first" }
const yesNo: DirectionWords = { asc: "No first", desc: "Yes first" }

/**
 * The toolbar's words.
 *
 * @category data
 */
export const queryWords = {
  /** What each filter operator says between the column's name and its values. */
  operators: {
    Contains: "contains",
    StartsWith: "starts with",
    EndsWith: "ends with",
    IsAnyOf: "is any of",
    IsNoneOf: "is none of",
    Between: "is between",
    AtLeast: "is at least",
    AtMost: "is at most",
    OnOrAfter: "is on or after",
    OnOrBefore: "is on or before",
    DateBetween: "is between",
    Is: "is",
    Has: "has",
    IsNotSet: "is not set",
    IsSet: "is set"
  },
  /** Which way a sort runs, for each kind of value. A list and a group of fields are never sorted. */
  directions: {
    Boolean: yesNo,
    Byte: numbers,
    Short: numbers,
    Integer: numbers,
    Long: numbers,
    Float: numbers,
    Double: numbers,
    Decimal: numbers,
    String: text,
    Date: days,
    Timestamp: days,
    Array: text,
    Struct: text
  },
  sortAscending: "Sort ascending",
  sortDescending: "Sort descending",
  removeSort: "Remove sort",
  filter: "Filter…",
  applyFilter: "Apply filter",
  cancel: "Cancel",
  clearFilters: "Clear filters",
  clearFiltersAndSearch: "Clear filters and search",
  sort: "Sort",
  thenSortBy: "Then sort by",
  chooseColumn: "Choose a column",
  reverse: "Reverse",
  remove: "Remove",
  removeFilter: "Remove filter",
  showRowsThatMatch: "Show rows that match",
  all: "all",
  any: "any",
  searchItems: "Search items",
  operator: "Condition",
  value: "Value",
  from: "From",
  to: "To",
  yes: "Yes",
  no: "No",
  and: "and",
  or: "or",
  row: "row",
  rows: "rows",
  of: "of",
  noSort: "Not sorted. Sort from a column's heading.",
  sortedAscending: "sorted ascending",
  sortedDescending: "sorted descending",
  /** The ordinal said after a sort's direction for a screen reader ("sorted ascending, first"). */
  ordinals: ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"],
  noRowsMatch: "No rows match these filters.",
  /** "No rows match “{search}”.", around the words searched for. */
  noRowsMatchSearch: { before: "No rows match “", after: "”." },
  /** What to type, for a value a column could not read. */
  typeA: "Type",
  chooseAtLeastOne: "Choose at least one value.",
  typeBothEnds: "Type both ends of the range.",
  chooseYesOrNo: "Choose yes or no.",
  /** A filter the bar cannot edit (from elsewhere): its general sentence. */
  otherFilter: "A filter set elsewhere",
  refused: "The table could not apply this:",
  cannotCompare: { before: "cannot be compared with “", after: "”." },
  cannotSort: "cannot be sorted.",
  notAColumn: "is not a column of this table.",
  emptyJoin: "A group of filters is empty.",
  notReadable: { before: "is not", so: "so", cannotUse: "cannot use it." },
  operandKind: { before: "cannot be compared with", after: "." }
} as const satisfies {
  readonly operators: { readonly [K in ConditionOperator]: string }
  readonly directions: { readonly [K in PropertyTypeKind]: DirectionWords }
  readonly ordinals: ReadonlyArray<string>
  readonly [key: string]: unknown
}
