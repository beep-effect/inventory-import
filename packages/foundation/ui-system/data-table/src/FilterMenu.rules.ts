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
import type { PropertyDescription } from "./Metadata.rules.ts"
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
import type { ResolvedColumn } from "./Resolve.rules.ts"
import type { RowDraft, RowKey } from "./values/FilterMenuState.value.ts"
import { FilterMenuRow } from "./values/FilterMenuState.value.ts"

const isNoValue = S.is(NoValueOperator)
const isSeveral = S.is(SeveralValueOperator)
const isTwo = S.is(TwoValueOperator)

/**
 * The rows the menu shows: the query's conditions in their order, each under the key the menu held for it, and the
 * rows still being written where the person put them. When the query's conditions no longer pair one to one with the
 * menu's (a quick filter, Reset or the search changed them while the menu was shut), the menu starts again from the
 * query, its rows still being written after them.
 *
 * @category combinators
 */
export const menuRows: {
  /**
   * Data-last: the query first, for a pipe from the rows the menu held.
   *
   * **Example** (A query with no conditions shows no rows)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { menuRows } from "@inventory/data-table/FilterMenu.rules"
   *
   * pipe([], menuRows(TableQuery.empty)).length // => 0
   * ```
   */
  (query: TableQuery): (held: ReadonlyArray<FilterMenuRow>) => ReadonlyArray<FilterMenuRow>
  /**
   * Data-first: the rows the menu held and the query.
   *
   * **Example** (One condition, one row)
   *
   * ```ts
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { menuRows } from "@inventory/data-table/FilterMenu.rules"
   * import { addCondition } from "@inventory/data-table/QueryEdit.rules"
   *
   * menuRows([], addCondition(TableQuery.empty, FilterBehavior.eq("name", "Bolt"))).length // => 1
   * ```
   */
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
    const keyAt = (at: number): readonly [number, string] => [at + 1, `applied-${at}`]
    return O.match(free, { onNone: () => keyAt(next + taken.length), onSome: keyAt })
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
 * @category getters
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
 * @category combinators
 */
export const textsFor: {
  /**
   * Data-last: the new comparison first, for a pipe from the texts kept.
   *
   * **Example** (A range keeps two ends)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { textsFor } from "@inventory/data-table/FilterMenu.rules"
   *
   * pipe(["4"], textsFor("Between")) // => ["4", ""]
   * ```
   */
  (operator: ConditionOperator): (texts: ReadonlyArray<string>) => ReadonlyArray<string>
  /**
   * Data-first: the texts kept and the new comparison.
   *
   * **Example** (Is not set keeps nothing)
   *
   * ```ts
   * import { textsFor } from "@inventory/data-table/FilterMenu.rules"
   *
   * textsFor(["4", "9"], "IsNotSet") // => []
   * ```
   */
  (texts: ReadonlyArray<string>, operator: ConditionOperator): ReadonlyArray<string>
} = dual(2, (texts: ReadonlyArray<string>, operator: ConditionOperator): ReadonlyArray<string> => {
  if (isNoValue(operator)) return A.empty()
  if (isSeveral(operator)) return A.filter(texts, Str.isNonEmpty)
  // A range keeps its two ends, an end not written empty.
  if (isTwo(operator)) return A.pad(A.take(texts, 2), 2, "")
  return O.match(A.findFirst(texts, Str.isNonEmpty), { onNone: A.empty<string>, onSome: A.of })
})

/**
 * The row a draft makes: `Applied` with its condition when every value it needs is read as the column's data type (a
 * day against a column of instants as that day's bounds), `Pending` otherwise (nothing typed yet, a range with one end, a value the column cannot read).
 *
 * @category constructors
 */
export const rowFrom: {
  /**
   * Data-last: the row's key and the draft first, for a pipe from the column.
   *
   * **Example** (A bound the column reads is applied)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { rowFrom } from "@inventory/data-table/FilterMenu.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const applied = rowFrom("a", { property: PropertyApiName.make("quantity"), operator: "Gt", texts: ["10"] })
   * pipe({ property: quantity }, applied)._tag // => "Applied"
   * ```
   */
  (key: RowKey, draft: RowDraft): (column: { readonly property: PropertyDescription }) => FilterMenuRow
  /**
   * Data-first: the column, the row's key and the draft.
   *
   * **Example** (A range with one end is still being written)
   *
   * ```ts
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { rowFrom } from "@inventory/data-table/FilterMenu.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * rowFrom({ property: quantity }, "a", {
   *   property: PropertyApiName.make("quantity"),
   *   operator: "Between",
   *   texts: ["10", ""]
   * })._tag // => "Pending"
   * ```
   */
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
 * @category combinators
 */
export const queryOfRows: {
  /**
   * Data-last: the rows and the join first, for a pipe from the query.
   *
   * **Example** (A row still being written writes nothing)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { queryOfRows } from "@inventory/data-table/FilterMenu.rules"
   * import { conditionsOf } from "@inventory/data-table/QueryEdit.rules"
   * import { FilterMenuRow } from "@inventory/data-table/values/FilterMenuState.value"
   *
   * const pending = FilterMenuRow.cases.Pending.make({ key: "a", property: PropertyApiName.make("quantity"), operator: "Is", texts: [] })
   * pipe(TableQuery.empty, queryOfRows([pending], "And"), conditionsOf).length // => 0
   * ```
   */
  (rows: ReadonlyArray<FilterMenuRow>, join: Join): (query: TableQuery) => TableQuery
  /**
   * Data-first: the query, the rows and the join.
   *
   * **Example** (No rows, no conditions)
   *
   * ```ts
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { queryOfRows } from "@inventory/data-table/FilterMenu.rules"
   * import { conditionsOf } from "@inventory/data-table/QueryEdit.rules"
   *
   * conditionsOf(queryOfRows(TableQuery.empty, [], "Or")).length // => 0
   * ```
   */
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
 * @category combinators
 */
export const replaceRow: {
  /**
   * Data-last: the new row first, for a pipe from the rows.
   *
   * **Example** (Replace the row under its key)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { replaceRow } from "@inventory/data-table/FilterMenu.rules"
   * import { FilterMenuRow } from "@inventory/data-table/values/FilterMenuState.value"
   *
   * const row = (texts: ReadonlyArray<string>) =>
   *   FilterMenuRow.cases.Pending.make({ key: "a", property: PropertyApiName.make("quantity"), operator: "Is", texts })
   * pipe([row([])], replaceRow(row(["4"])), A.map((held) => held.key)) // => ["a"]
   * ```
   */
  (row: FilterMenuRow): (rows: ReadonlyArray<FilterMenuRow>) => ReadonlyArray<FilterMenuRow>
  /**
   * Data-first: the rows and the new row.
   *
   * **Example** (A key the list does not hold changes nothing)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { replaceRow } from "@inventory/data-table/FilterMenu.rules"
   * import { FilterMenuRow } from "@inventory/data-table/values/FilterMenuState.value"
   *
   * const row = FilterMenuRow.cases.Pending.make({ key: "b", property: PropertyApiName.make("quantity"), operator: "Is", texts: [] })
   * replaceRow([], row).length // => 0
   * ```
   */
  (rows: ReadonlyArray<FilterMenuRow>, row: FilterMenuRow): ReadonlyArray<FilterMenuRow>
} = dual(2, (rows: ReadonlyArray<FilterMenuRow>, row: FilterMenuRow): ReadonlyArray<FilterMenuRow> =>
  A.map(rows, (held) => (held.key === row.key ? row : held))
)

/**
 * The join the menu shows: the query's own whenever it holds a condition (a quick filter cleared to one condition
 * keeps the "any" the person chose), the one the menu kept only when the query holds none.
 *
 * @category getters
 */
export const menuJoin: {
  /**
   * Data-last: the join the menu kept first, for a pipe from the query.
   *
   * **Example** (The query's own join wins)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { menuJoin } from "@inventory/data-table/FilterMenu.rules"
   * import { withConditions } from "@inventory/data-table/QueryEdit.rules"
   *
   * const query = withConditions(TableQuery.empty, "And", [FilterBehavior.eq("name", "Bolt"), FilterBehavior.gt("quantity", 10)])
   * pipe(query, menuJoin("Or")) // => "And"
   * ```
   */
  (kept: Join): (query: TableQuery) => Join
  /**
   * Data-first: the query and the join the menu kept.
   *
   * **Example** (No condition keeps the menu's join)
   *
   * ```ts
   * import { TableQuery } from "@beep/table-schema/TableQuery"
   * import { menuJoin } from "@inventory/data-table/FilterMenu.rules"
   *
   * menuJoin(TableQuery.empty, "Or") // => "Or"
   * ```
   */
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
 * @category getters
 */
export const menuFields: {
  /**
   * Data-last: the kind each column is chosen to be read as first, for a call on the table's columns.
   *
   * **Example** (A number column with a range offers its bounds)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { menuFields } from "@inventory/data-table/FilterMenu.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const fields = menuFields(() => O.none())([{ property: quantity, filters: ["Range"] }])
   * A.map(fields, (field) => field.operators.length) // => [5]
   * ```
   */
  <C extends Pick<ResolvedColumn<never>, "filters" | "property">>(
    chosen: (column: C) => O.Option<ConditionKind>
  ): (columns: ReadonlyArray<C>) => ReadonlyArray<MenuField<C>>
  /**
   * Data-first: the table's columns and the kind each is chosen to be read as.
   *
   * **Example** (A column with no comparison is left out)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { menuFields } from "@inventory/data-table/FilterMenu.rules"
   *
   * const quantity = { name: "quantity", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const cost = { name: "cost", definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) }
   * const fields = menuFields(
   *   [
   *     { property: quantity, filters: ["Range"] },
   *     { property: cost, filters: [] }
   *   ],
   *   () => O.some("Number")
   * )
   * A.map(fields, (field) => field.column.property.name) // => ["quantity"]
   * ```
   */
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
