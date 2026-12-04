/**
 * The toolbar over the table: the search box, the filter bar and the Sort menu on one row that wraps; under it the
 * count line, and a refused query's reasons.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import type * as Atom from "effect/reactivity/Atom"

import type { NonEmptyReadonlyArray } from "effect/Array"
import type { Refusal } from "../table/QueryRefused.ts"
import type { TableQuery } from "../table/TableQuery.ts"
import { FilterBar } from "./FilterBar.component.tsx"
import type { QueryTable } from "./FilterBar.rules.ts"
import { queryWords } from "./QueryWords.data.ts"
import type { SelectorLabel } from "./QueryWords.rules.ts"
import { countSentence, refusalSentence, selectorLabel } from "./QueryWords.rules.ts"
import { Search } from "./Search.component.tsx"
import { SortMenu } from "./SortMenu.component.tsx"

/**
 * What {@link Toolbar} takes: the table and the query atom.
 *
 * @category models
 */
export interface ToolbarProps {
  readonly table: QueryTable
  readonly query: Atom.Writable<TableQuery>
}

const searchLimit = 200

/**
 * The search box, the filter bar and the Sort menu, wrapping at a narrow width. No filled button: the page has none.
 *
 * @category components
 */
export const Toolbar = (props: ToolbarProps) => (
  <div className="flex flex-wrap items-center gap-2">
    <Search
      query={props.query}
      placeholder={queryWords.searchItems}
      maxLength={searchLimit}
      shortcutHint
      className="w-full max-w-xs"
    />
    <SortMenu table={props.table} query={props.query} />
    <FilterBar table={props.table} query={props.query} />
  </div>
)

/**
 * What {@link CountLine} takes: the rows the query leaves, the rows held, and whether a filter or the search is on.
 *
 * @category models
 */
export interface CountLineProps {
  readonly matching: number
  readonly held: number
  readonly filtered: boolean
}

/**
 * "12 of 155 rows" while a filter or the search is on, "155 rows" otherwise, in figures that line up.
 *
 * @category components
 */
export const CountLine = (props: CountLineProps) => (
  <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
    {countSentence(props)}
  </p>
)

/**
 * What {@link RefusalNote} takes: the reasons, and the table that names their columns.
 *
 * @category models
 */
export interface RefusalNoteProps {
  readonly reasons: NonEmptyReadonlyArray<Refusal>
  readonly table: QueryTable
}

/**
 * A refused query's reasons, each in words, read out as they appear.
 *
 * @category components
 */
export const RefusalNote = (props: RefusalNoteProps) => {
  const labelOf: (selector: Parameters<ReturnType<typeof selectorLabel>>[0]) => SelectorLabel = selectorLabel(
    props.table
  )
  return (
    <div role="alert" className="flex flex-col gap-1 text-sm text-destructive">
      <p>{queryWords.refused}</p>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        {A.map(props.reasons, (reason, index) => (
          <li key={index}>{refusalSentence(reason, labelOf)}</li>
        ))}
      </ul>
    </div>
  )
}
