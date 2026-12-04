/**
 * The toolbar's sentences: a filter chip's, the count line's, a refused query's reason and a draft's problem, each
 * built from the words in `QueryWords.data.ts`.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { OperandFamily, PropertyOperator } from "../core/Filter/Filter.policy.ts"
import type { SortDirection } from "../core/Ordering/Ordering.model.ts"
import { operandType } from "../core/Property/Property.behavior.ts"
import { PropertySelector } from "../core/Property/Property.model.ts"
import type { ScalarValue } from "../core/Value/Value.model.ts"
import { Condition, OneValueOperator } from "../table/Condition.ts"
import type { Metadata } from "../table/Metadata.ts"
import { DraftProblem } from "../table/QueryEdit.rules.ts"
import { Refusal } from "../table/QueryRefused.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"
import { cellWords } from "./CellWords.data.ts"
import { formatWhole } from "./CellFormat.rules.ts"
import { queryWords } from "./QueryWords.data.ts"
import type { DirectionWords } from "./QueryWords.data.ts"

/**
 * What a sentence reads of a column: its name, its label, its data type and its owner's words.
 *
 * @category models
 */
export type NamedColumn = Pick<ResolvedColumn<never>, "property" | "label" | "words">

const kindOf = (column: NamedColumn): PropertyTypeKind => operandType(column.property.definition.dataType).type

const isWhole = S.is(PropertyTypeKind.pick(["Integer", "Byte", "Short", "Long"]))

// One value as the chip says it: a code in its owner's words, a whole number with its separators, yes or no, and
// anything else (a cost, a day, a word) as it was typed.
const valueWords = (column: NamedColumn, value: ScalarValue): string => {
  const kind = kindOf(column)
  const owned = O.flatMap(column.words, (words) => words(value))
  return O.getOrElse(owned, () =>
    P.isBoolean(value)
      ? value
        ? queryWords.yes
        : queryWords.no
      : P.isNumber(value) && isWhole(kind)
        ? formatWhole(value)
        : `${value}`
  )
}

const quoted = (text: string): string => `“${text}”`

// The one-value operators whose value is free text, said in quotes.
const isFreeText = S.is(OneValueOperator.pick(["Contains", "StartsWith", "EndsWith", "Has"]))

/**
 * A chip's sentence: the column's label, the operator's words and the values, a code in its owner's words ("Category
 * is any of supplies", "Quantity on hand is between 10 and 500", "Name contains “steel”").
 *
 * @category rules
 */
export const conditionSentence: {
  (condition: Condition): (column: NamedColumn) => string
  (column: NamedColumn, condition: Condition): string
} = dual(2, (column: NamedColumn, condition: Condition): string => {
  const say = (value: ScalarValue) => valueWords(column, value)
  const values = Condition.match(condition, {
    None: () => "",
    One: ({ operator, value }) => (isFreeText(operator) ? quoted(say(value)) : say(value)),
    Two: ({ from, to }) => `${say(from)} ${queryWords.and} ${say(to)}`,
    Several: ({ values: chosen }) => A.join(A.map(chosen, say), ", ")
  })
  return pipe(
    [column.label, queryWords.operators[condition.operator], values],
    A.filter(Str.isNonEmpty),
    A.join(" ")
  )
})

/**
 * The count line: "12 of 155 rows" while a filter or the search holds rows back, "155 rows" when none does.
 *
 * @category rules
 */
export const countSentence = (count: {
  readonly matching: number
  readonly held: number
  readonly filtered: boolean
}): string => {
  const { matching, held, filtered } = count
  const unit = (count: number) => (count === 1 ? queryWords.row : queryWords.rows)
  return filtered
    ? `${formatWhole(matching)} ${queryWords.of} ${formatWhole(held)} ${unit(held)}`
    : `${formatWhole(held)} ${unit(held)}`
}

/**
 * Which way a sort runs, in the words of the column's kind of value ("A to Z", "Smallest first", "Oldest first",
 * "No first").
 *
 * @category rules
 */
export const directionWords = (column: Pick<NamedColumn, "property">): DirectionWords =>
  queryWords.directions[operandType(column.property.definition.dataType).type]

/**
 * The current direction of a sort key, in the column's words.
 *
 * @category rules
 */
export const directionSentence: {
  (direction: SortDirection): (column: Pick<NamedColumn, "property">) => string
  (column: Pick<NamedColumn, "property">, direction: SortDirection): string
} = dual(2, (column: Pick<NamedColumn, "property">, direction: SortDirection): string => {
  const words = directionWords(column)
  return direction === "Asc" ? words.asc : words.desc
})

/**
 * What a screen reader hears of a sorted heading, after its label: "sorted ascending" for the one sort key, "sorted
 * descending, 2 of 3" when several columns sort.
 *
 * @category rules
 */
export const sortedSentence = (sorted: {
  readonly direction: SortDirection
  readonly index: number
  readonly keys: number
}): string => {
  const way = sorted.direction === "Asc" ? queryWords.sortedAscending : queryWords.sortedDescending
  return sorted.keys >= 2
    ? `${way}, ${formatWhole(sorted.index + 1)} ${queryWords.of} ${formatWhole(sorted.keys)}`
    : way
}

/**
 * The filter popup's problem under its field: "Type a whole number.", "Choose at least one value.".
 *
 * @category rules
 */
export const problemSentence = (problem: DraftProblem): string =>
  DraftProblem.$match(problem, {
    Unreadable: ({ kind }) =>
      kind === "Boolean" ? queryWords.chooseYesOrNo : `${queryWords.typeA} ${cellWords.kinds[kind]}.`,
    NoneChosen: () => queryWords.chooseAtLeastOne,
    OneEnd: () => queryWords.typeBothEnds,
    Reversed: () => queryWords.fromAfterTo
  })

const portOperatorWords: { readonly [K in PropertyOperator]: string } = {
  Lt: "is less than",
  Gt: "is more than",
  Lte: queryWords.operators.AtMost,
  Gte: queryWords.operators.AtLeast,
  Eq: queryWords.operators.Is,
  In: queryWords.operators.IsAnyOf,
  IsNull: queryWords.operators.IsNotSet,
  Contains: queryWords.operators.Has,
  ContainsText: queryWords.operators.Contains,
  StartsWith: queryWords.operators.StartsWith,
  EndsWith: queryWords.operators.EndsWith
}

const familyWords: { readonly [K in OperandFamily]: string } = {
  Text: cellWords.kinds.String,
  Number: "a number",
  Boolean: cellWords.kinds.Boolean
}

/**
 * The label and kind of value a selector names in a table, for a refusal's sentence: a property by its column's label
 * (its name when no column shows it), the title and the primary key by theirs.
 *
 * @category rules
 */
export const selectorLabel =
  (table: { readonly metadata: Pick<Metadata<never>, "objectType">; readonly columns: ReadonlyArray<NamedColumn> }) =>
  (selector: PropertySelector | string): SelectorLabel => {
  const name = P.isString(selector)
    ? selector
    : PropertySelector.match(selector, {
        Property: ({ apiName }): string => apiName,
        StructField: ({ propertyApiName }) => propertyApiName,
        TitleProperty: () => table.metadata.objectType.titleProperty,
        PrimaryKeyProperty: () => table.metadata.objectType.primaryKey
      })
  const column = A.findFirst(table.columns, (candidate) => candidate.property.name === name)
  return {
    label: O.match(column, { onNone: () => name, onSome: (found) => found.label }),
    kind: O.map(
      A.findFirst(R.toEntries(table.metadata.objectType.properties), ([key]) => key === name),
      ([, definition]) => operandType(definition.dataType).type
    )
  }
}

/**
 * What {@link selectorLabel} says of a selector.
 *
 * @category models
 */
export interface SelectorLabel {
  readonly label: string
  readonly kind: O.Option<PropertyTypeKind>
}

type LabelOf = (selector: PropertySelector | string) => SelectorLabel

/**
 * One reason a query was refused, in words: "Lot tracked cannot be compared with “is at least”.", "21.5 is not a whole
 * number, so Quantity on hand cannot use it.", "Tags cannot be sorted.".
 *
 * @category rules
 */
export const refusalSentence: {
  (labelOf: LabelOf): (refusal: Refusal) => string
  (refusal: Refusal, labelOf: LabelOf): string
} = dual(2, (refusal: Refusal, labelOf: LabelOf): string =>
  Refusal.match(refusal, {
    UnknownProperty: ({ property }) => `${labelOf(property).label} ${queryWords.notAColumn}`,
    UnknownSortProperty: ({ property }) => `${labelOf(property).label} ${queryWords.notAColumn}`,
    OperatorNotAllowed: ({ property, operator }) =>
      `${labelOf(property).label} ${queryWords.cannotCompare.before}${portOperatorWords[operator]}${queryWords.cannotCompare.after}`,
    OperandMismatch: ({ property, operand }) =>
      `${labelOf(property).label} ${queryWords.operandKind.before} ${familyWords[operand]}${queryWords.operandKind.after}`,
    EmptyCombinator: () => queryWords.emptyJoin,
    NotOrderable: ({ property }) => `${labelOf(property).label} ${queryWords.cannotSort}`,
    OperandUnreadable: ({ property, operand }) => {
      const named = labelOf(property)
      const kind = O.match(named.kind, {
        onNone: () => cellWords.kinds.String,
        onSome: (found) => cellWords.kinds[found]
      })
      return `${operand} ${queryWords.notReadable.before} ${kind}, ${queryWords.notReadable.so} ${named.label} ${queryWords.notReadable.cannotUse}`
    }
  })
)
