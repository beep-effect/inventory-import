/**
 * The interpreter the port lacks: a table's query run over held rows, pure. The query is checked against the port's
 * policies first and refused with every reason; otherwise the rows are filtered, searched and sorted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { checkOrdering } from "@beep/table-schema/OrderingPolicy"
import { QueryRefused } from "@beep/table-schema/QueryRefused"
import type { TableQuery } from "@beep/table-schema/TableQuery"

import { compileFilter } from "./Evaluate.rules.ts"
import type { Metadata } from "./Metadata.rules.ts"
import type { CodeWords } from "./Order.rules.ts"
import { orderFor, sortRows } from "./Order.rules.ts"
import type { SearchColumn } from "./Search.rules.ts"
import { matchesSearch, wordsOf } from "./Search.rules.ts"

/**
 * The rows a query leaves, in its order, with how many matched and how many were held.
 *
 * @category models
 */
export interface TableRows<Row> {
  readonly rows: ReadonlyArray<Row>
  readonly matching: number
  readonly held: number
}

/**
 * What the interpreter needs besides the query and the rows: the person's language (text order and matching), the
 * columns the search box reads, as the person reads them, and the owner's words of each column of codes (the sort
 * orders a code by them).
 *
 * @category models
 */
export interface HeldOptions<Row> {
  readonly locale: string
  readonly search: ReadonlyArray<SearchColumn<Row>>
  readonly words?: ReadonlyArray<CodeWords> | undefined
}

/**
 * Runs a table's query over held rows. Every refusal of the filter (the port's check, then each operand read as its
 * data type) and of the sort (the ordering policy) is collected into one `QueryRefused`; nothing is skipped. Otherwise
 * the rows the filter and the search both keep are sorted by the sort keys, rows that compare equal keeping the order
 * they were held in.
 *
 * @category getters
 */
export const interpret: {
  <Row>(
    rows: ReadonlyArray<Row>,
    metadata: Metadata<Row>,
    options: HeldOptions<Row>
  ): (query: TableQuery) => Result.Result<TableRows<Row>, QueryRefused>
  <Row>(
    query: TableQuery,
    rows: ReadonlyArray<Row>,
    metadata: Metadata<Row>,
    options: HeldOptions<Row>
  ): Result.Result<TableRows<Row>, QueryRefused>
} = dual(
  4,
  <Row>(
    query: TableQuery,
    rows: ReadonlyArray<Row>,
    metadata: Metadata<Row>,
    options: HeldOptions<Row>
  ): Result.Result<TableRows<Row>, QueryRefused> => {
    const filter = O.match(query.where, {
      onNone: () => Result.succeed((): boolean => true),
      onSome: (where) => compileFilter(where, metadata, options.locale)
    })
    const ordering = checkOrdering(query.orderBy, metadata.objectType.properties)
    const run = (keep: (row: Row) => boolean): TableRows<Row> => {
      const searched = matchesSearch(wordsOf(query.search, options.locale), options.search, options.locale)
      const kept = A.filter(rows, (row) => keep(row) && searched(row))
      const ordered = A.isReadonlyArrayEmpty(query.orderBy)
        ? kept
        : sortRows(kept, orderFor(metadata, query.orderBy, options))
      return { rows: ordered, matching: ordered.length, held: rows.length }
    }
    return Result.match(filter, {
      onFailure: (reasons) => Result.fail(QueryRefused.make({ reasons: A.appendAll(reasons, ordering) })),
      onSuccess: (keep) =>
        A.isReadonlyArrayNonEmpty(ordering)
          ? Result.fail(QueryRefused.make({ reasons: ordering }))
          : Result.succeed(run(keep))
    })
  }
)
