/**
 * The table's query in words: the count line and a refused query's reasons.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import * as English from "@beep/locale/English"
import type { ConditionKind, ConditionOperator } from "@beep/table-schema/Condition"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { PropertySelector } from "@beep/table-schema/Property"
import { operandType } from "@beep/table-schema/PropertyBehavior"
import { Refusal } from "@beep/table-schema/QueryRefused"

import { formatWhole } from "./CellFormat.rules.ts"
import { cellWords } from "./CellWords.data.ts"
import { countedBook } from "./Counted.data.ts"
import { groupWords } from "./GroupWords.data.ts"
import type { Metadata } from "./Metadata.rules.ts"
import { familyWords, portOperatorWords, queryWords } from "./QueryWords.data.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { metricWords } from "./TotalsWords.data.ts"
import { Counted } from "./values/Counted.value.ts"

// The search's count is said in English words, so its figures are written in English too.
const inEnglish = English.formatters

/**
 * What a sentence reads of a column: its name, its label, its data type and its owner's words.
 *
 * @category models
 */
export type NamedColumn = Pick<ResolvedColumn<never>, "property" | "label" | "words">

/**
 * The count line as today's Items page reads it: "12 of 155 items" while a filter or the search holds rows back,
 * "155 items" (or "1 item") when none does.
 *
 * @category formatting
 */
export const countSentence: {
  /**
   * Data-last: the noun first, for a pipe from the count.
   *
   * **Example** (A filter holds rows back)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { countSentence } from "@inventory/data-table/QueryWords.rules"
   *
   * pipe({ matching: 12, held: 155 }, countSentence({ one: "item", many: "items" })) // => "12 of 155 items"
   * ```
   */
  (noun: CountNoun): (count: CountOf) => string
  /**
   * Data-first: the count and the noun.
   *
   * **Example** (Nothing held back)
   *
   * ```ts
   * import { countSentence } from "@inventory/data-table/QueryWords.rules"
   *
   * countSentence({ matching: 155, held: 155 }, { one: "item", many: "items" }) // => "155 items"
   * ```
   */
  (count: CountOf, noun: CountNoun): string
} = dual(2, (count: CountOf, noun: CountNoun): string =>
  count.matching !== count.held
    ? `${formatWhole(count.matching, inEnglish)} ${queryWords.of} ${formatWhole(count.held, inEnglish)} ${noun.many}`
    : English.words.say(Counted.cases.Rows.make({ count: count.held, one: noun.one, many: noun.many }), countedBook)
)

/**
 * The noun a count line counts, said once and in the plural.
 *
 * @category models
 */
export type CountNoun = { readonly one: string; readonly many: string }

/**
 * The rows a count line reads: those the query keeps, of those held.
 *
 * @category models
 */
export type CountOf = { readonly matching: number; readonly held: number }

/**
 * Today's Items page counts items.
 *
 * @category constants
 */
export const itemsNoun: CountNoun = { one: queryWords.item, many: queryWords.items }

/**
 * The label and kind of value a selector names in a table, for a refusal's sentence: a property by its column's label
 * (its name when no column shows it), the title and the primary key by theirs.
 *
 * @category getters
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
 * number, so Quantity on hand cannot use it.", "Tags cannot be sorted.", "Sum is not offered for Name.", "Rows are not
 * grouped by Tags.".
 *
 * @category formatting
 */
export const refusalSentence: {
  /**
   * Data-last: how a selector is labelled first, for a pipe from the refusal.
   *
   * **Example** (A sort on a list)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { NotOrderable } from "@beep/table-schema/OrderingPolicy"
   * import { refusalSentence } from "@inventory/data-table/QueryWords.rules"
   *
   * const refusal = NotOrderable.make({ property: PropertyApiName.make("tags"), propertyType: "Array" })
   * pipe(refusal, refusalSentence(() => ({ label: "Tags", kind: O.none() }))) // => "Tags cannot be sorted."
   * ```
   */
  (labelOf: LabelOf): (refusal: Refusal) => string
  /**
   * Data-first: the refusal and how a selector is labelled.
   *
   * **Example** (A sort on a property the table lacks)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { UnknownSortProperty } from "@beep/table-schema/OrderingPolicy"
   * import { refusalSentence } from "@inventory/data-table/QueryWords.rules"
   *
   * const refusal = UnknownSortProperty.make({ property: PropertyApiName.make("colour") })
   * refusalSentence(refusal, () => ({ label: "Colour", kind: O.none() })) // => "Colour is not a column of this table."
   * ```
   */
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
    },
    MetricNotAllowed: ({ metric, property }) =>
      `${metricWords[metric]} ${queryWords.notOffered.before} ${labelOf(property).label}${queryWords.notOffered.after}`,
    GroupingNotAllowed: ({ property }) =>
      `${groupWords.notGrouped.before} ${labelOf(property).label}${groupWords.notGrouped.after}`
  })
)

/**
 * What a comparison says on a kind of column; none where the kind does not offer it.
 *
 * @category getters
 */
export const operatorWord: {
  /**
   * Data-last: the comparison first, for a pipe from the kind of column.
   *
   * **Example** (A text column's Contains)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { operatorWord } from "@inventory/data-table/QueryWords.rules"
   *
   * pipe("Text" as const, operatorWord("Contains")) // => O.some("Contains")
   * ```
   */
  (operator: ConditionOperator): (kind: ConditionKind) => O.Option<string>
  /**
   * Data-first: the kind of column and the comparison.
   *
   * **Example** (A yes or no column offers no Contains)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { operatorWord } from "@inventory/data-table/QueryWords.rules"
   *
   * operatorWord("Boolean", "Contains") // => O.none()
   * ```
   */
  (kind: ConditionKind, operator: ConditionOperator): O.Option<string>
} = dual(2, (kind: ConditionKind, operator: ConditionOperator): O.Option<string> => {
  const words: Partial<R.ReadonlyRecord<ConditionOperator, string>> = queryWords.operators[kind]
  return O.fromUndefinedOr(words[operator])
})
