/**
 * The filter menu's rows over the query, pure: which rows the menu shows (the query's conditions in their order, with
 * the rows still being written among them), what each row reads as, a row made from what the person chose, and the
 * query a list of rows writes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ConditionKind, ConditionOperator, Join } from "@beep/table-schema/Condition"
import { NoValueOperator, SeveralValueOperator, TwoValueOperator, valuesOf } from "@beep/table-schema/Condition"
import type { ObjectFilter } from "@beep/table-schema/Filter"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { TableQuery } from "@beep/table-schema/TableQuery"

import { daysOfInstantFilter, holdsInstants, instantFilterOfDays } from "./DayOnInstant.rules.ts"
import type { RowDraft, RowKey } from "./FilterMenu.ts"
import { FilterMenuRow } from "./FilterMenu.ts"
import type { PropertyDescription } from "./Metadata.ts"
import {
  conditionKindOf,
  conditionOfDraft,
  conditionsOf,
  fromFilter,
  joinOf,
  operatorsAs,
  toFilter,
  withConditions
} from "./QueryEdit.rules.ts"
import type { ResolvedColumn } from "./Resolve.ts"

const isNoValue = S.is(NoValueOperator)
const isSeveral = S.is(SeveralValueOperator)
const isTwo = S.is(TwoValueOperator)

/**
 * The rows the menu shows: the query's conditions in their order, each under the key the menu held for it, and the
 * rows still being written where the person put them. When the query's conditions no longer pair one to one with the
 * menu's (a quick filter, Reset or the search changed them while the menu was shut), the menu starts again from the
 * query, its rows still being written after them.
 *
 * @category rules
 */
export const menuRows: {
  (query: TableQuery): (held: ReadonlyArray<FilterMenuRow>) => ReadonlyArray<FilterMenuRow>
  (held: ReadonlyArray<FilterMenuRow>, query: TableQuery): ReadonlyArray<FilterMenuRow>
} = dual(2, (held: ReadonlyArray<FilterMenuRow>, query: TableQuery): ReadonlyArray<FilterMenuRow> => {
  const conditions = conditionsOf(query)
  const applied = A.filter(held, FilterMenuRow.guards.Applied)
  if (applied.length === conditions.length) {
    return A.mapAccum(held, 0, (next, row): readonly [number, FilterMenuRow] =>
      FilterMenuRow.guards.Applied(row)
        ? [
            next + 1,
            O.match(A.get(conditions, next), {
              onNone: () => row,
              onSome: (filter) => FilterMenuRow.cases.Applied.make({ key: row.key, filter })
            })
          ]
        : [next, row]
    )[1]
  }
  // A row still being written keeps its key (one cleared from the query keeps the key it had there), so the rows made
  // again take keys none of them holds: two rows of one key would be replaced and removed together.
  const pending = A.filter(held, FilterMenuRow.guards.Pending)
  const taken = A.map(pending, (row) => row.key)
  const freeKeys = A.mapAccum(conditions, 0, (next): readonly [number, string] => {
    const free = A.findFirst(A.range(next, next + taken.length), (at) => !A.contains(taken, `applied-${at}`))
    const reserve = (at: number): readonly [number, string] => [at + 1, `applied-${at}`]
    return O.match(free, { onNone: () => reserve(next + taken.length), onSome: reserve })
  })[1]
  return A.appendAll(
    A.map(A.zip(conditions, freeKeys), ([filter, key]) => FilterMenuRow.cases.Applied.make({ key, filter })),
    pending
  )
})

/**
 * What a row reads as. None for a condition no row of the menu writes (a quick filter's "Not set" ticked with a
 * value, an `Or` of two fields): the menu says so and offers only Remove.
 *
 * @category rules
 */
export const draftOf: (row: FilterMenuRow) => O.Option<RowDraft> = FilterMenuRow.match({
  // A day picked against a column of instants reads as that day first; every other condition as it was written.
  Applied: ({ filter }) =>
    O.orElse(daysOfInstantFilter(filter), () =>
      O.map(fromFilter(filter, {}), (condition) => ({
        property: condition.property,
        operator: condition.operator,
        texts: A.map(valuesOf(condition), (value) => String(value))
      }))
    ),
  Pending: ({ property, operator, texts }) => O.some({ property, operator, texts })
})

/**
 * The text a row keeps when its comparison changes, as today's `coerceFilterValue`: nothing for "is empty", the
 * values picked kept for a list, the first value as a range's start, the first value typed for one value.
 *
 * @category rules
 */
export const textsFor: {
  (operator: ConditionOperator): (texts: ReadonlyArray<string>) => ReadonlyArray<string>
  (texts: ReadonlyArray<string>, operator: ConditionOperator): ReadonlyArray<string>
} = dual(2, (texts: ReadonlyArray<string>, operator: ConditionOperator): ReadonlyArray<string> => {
  if (isNoValue(operator)) return A.empty()
  if (isSeveral(operator)) return A.filter(texts, Str.isNonEmpty)
  if (isTwo(operator)) return A.pad(A.take(texts, 2), 2, "")
  return O.match(A.findFirst(texts, Str.isNonEmpty), { onNone: A.empty<string>, onSome: A.of })
})

/**
 * The row a draft makes: `Applied` with its condition when every value it needs is read as the column's data type (a
 * day against a column of instants as that day's bounds), `Pending` otherwise (nothing typed yet, a range with one end, a value the column cannot read).
 *
 * @category rules
 */
export const rowFrom: {
  (key: RowKey, draft: RowDraft): (column: { readonly property: PropertyDescription }) => FilterMenuRow
  (column: { readonly property: PropertyDescription }, key: RowKey, draft: RowDraft): FilterMenuRow
} = dual(3, (column: { readonly property: PropertyDescription }, key: RowKey, draft: RowDraft): FilterMenuRow =>
  holdsInstants(column) && !isNoValue(draft.operator)
    ? // A day picked against instants: the bounds of that day, as today's reads it.
      O.match(instantFilterOfDays(PropertyApiName.make(column.property.name), draft.operator, draft.texts), {
        onSome: (filter) => FilterMenuRow.cases.Applied.make({ key, filter }),
        onNone: () => FilterMenuRow.cases.Pending.make({ key, ...draft })
      })
    : Result.match(conditionOfDraft(column, draft.operator, draft.texts), {
        onSuccess: (condition) => FilterMenuRow.cases.Applied.make({ key, filter: toFilter(condition) }),
        onFailure: () => FilterMenuRow.cases.Pending.make({ key, ...draft })
      })
)

/**
 * The query a list of rows writes: the conditions of its `Applied` rows, in their order, under the join; a row still
 * being written writes nothing. The sort and the search are kept.
 *
 * @category rules
 */
export const queryOfRows: {
  (rows: ReadonlyArray<FilterMenuRow>, join: Join): (query: TableQuery) => TableQuery
  (query: TableQuery, rows: ReadonlyArray<FilterMenuRow>, join: Join): TableQuery
} = dual(3, (query: TableQuery, rows: ReadonlyArray<FilterMenuRow>, join: Join): TableQuery =>
  withConditions(
    query,
    join,
    A.filterMap(rows, (row): Result.Result<ObjectFilter, void> =>
      FilterMenuRow.guards.Applied(row) ? Result.succeed(row.filter) : Result.failVoid
    )
  )
)

/**
 * The rows with the one under a key replaced; a key the list does not hold changes nothing.
 *
 * @category rules
 */
export const replaceRow: {
  (row: FilterMenuRow): (rows: ReadonlyArray<FilterMenuRow>) => ReadonlyArray<FilterMenuRow>
  (rows: ReadonlyArray<FilterMenuRow>, row: FilterMenuRow): ReadonlyArray<FilterMenuRow>
} = dual(2, (rows: ReadonlyArray<FilterMenuRow>, row: FilterMenuRow): ReadonlyArray<FilterMenuRow> =>
  A.map(rows, (held) => (held.key === row.key ? row : held))
)

/**
 * The join the menu shows: the query's own whenever it holds a condition (a quick filter cleared to one condition
 * keeps the "any" the person chose), the one the menu kept only when the query holds none.
 *
 * @category rules
 */
export const menuJoin: {
  (kept: Join): (query: TableQuery) => Join
  (query: TableQuery, kept: Join): Join
} = dual(2, (query: TableQuery, kept: Join): Join =>
  A.isReadonlyArrayNonEmpty(conditionsOf(query)) ? joinOf(query) : kept
)

/**
 * One field the filter menu offers: its column, the kind it is read as, and the comparisons it offers then.
 *
 * @category models
 */
export interface MenuField<C> {
  readonly column: C
  readonly kind: ConditionKind
  readonly operators: A.NonEmptyReadonlyArray<ConditionOperator>
}

/**
 * The fields the filter menu offers: the table's columns in the table's own order, the order of its headings and of
 * the View list, each read as the kind `chosen` gives it, else as its type reads (`conditionKindOf`), and kept when
 * that kind offers it a comparison.
 *
 * @category rules
 */
export const menuFields: {
  <C extends Pick<ResolvedColumn<never>, "filters" | "property">>(
    chosen: (column: C) => O.Option<ConditionKind>
  ): (columns: ReadonlyArray<C>) => ReadonlyArray<MenuField<C>>
  <C extends Pick<ResolvedColumn<never>, "filters" | "property">>(
    columns: ReadonlyArray<C>,
    chosen: (column: C) => O.Option<ConditionKind>
  ): ReadonlyArray<MenuField<C>>
} = dual(
  2,
  <C extends Pick<ResolvedColumn<never>, "filters" | "property">>(
    columns: ReadonlyArray<C>,
    chosen: (column: C) => O.Option<ConditionKind>
  ): ReadonlyArray<MenuField<C>> =>
    A.filterMap(columns, (column) => {
      const fieldAs = (kind: ConditionKind): Result.Result<MenuField<C>, void> => {
        const operators = operatorsAs(column, kind)
        return A.isReadonlyArrayNonEmpty(operators) ? Result.succeed({ column, kind, operators }) : Result.failVoid
      }
      return O.match(chosen(column), {
        onNone: () => fieldAs(conditionKindOf(column.property.definition)),
        onSome: fieldAs
      })
    })
)
