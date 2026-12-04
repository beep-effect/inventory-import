/**
 * The filter bar's chips, pure: each condition of a query's filter read back for the bar and said in words.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"

import type * as Filter from "../core/Filter/index.ts"
import type { Condition } from "../table/Condition.ts"
import type { Metadata } from "../table/Metadata.ts"
import { conditionsOf, fromFilter } from "../table/QueryEdit.rules.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"
import type { TableQuery } from "../table/TableQuery.ts"
import { queryWords } from "./QueryWords.data.ts"
import { conditionSentence } from "./QueryWords.rules.ts"

/**
 * What the toolbar's primitives read of a table: its object type and its columns, without their rows.
 *
 * @category models
 */
export interface QueryTable {
  readonly metadata: Pick<Metadata<never>, "objectType">
  readonly columns: ReadonlyArray<Pick<ResolvedColumn<never>, "property" | "label" | "words" | "filters" | "sortable">>
}

/**
 * What a chip shows: its sentence, and the column and condition its popup edits (none for a filter set elsewhere,
 * which the bar can only remove).
 *
 * @category models
 */
export interface Chip {
  readonly sentence: string
  readonly editing: O.Option<{
    readonly column: QueryTable["columns"][number]
    readonly condition: Condition
  }>
}

/**
 * The chips of a query on a table, in order: each read back as a condition and said in words.
 *
 * @category rules
 */
export const chipsOf: {
  (query: TableQuery): (table: QueryTable) => ReadonlyArray<Chip>
  (table: QueryTable, query: TableQuery): ReadonlyArray<Chip>
} = dual(2, (table: QueryTable, query: TableQuery): ReadonlyArray<Chip> =>
  A.map(conditionsOf(query), (filter: Filter.ObjectFilter): Chip => {
    const editing = pipe(
      fromFilter(filter, table.metadata.objectType.properties),
      O.flatMap((condition) =>
        O.map(
          A.findFirst(table.columns, (column) => column.property.name === condition.property),
          (column) => ({ column, condition })
        )
      )
    )
    return {
      sentence: O.match(editing, {
        onNone: () => queryWords.otherFilter,
        onSome: ({ column, condition }) => conditionSentence(column, condition)
      }),
      editing
    }
  }))
