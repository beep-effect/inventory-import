/**
 * The table's one row when nothing matches: the header stays, and this row says so with a way back.
 *
 * @packageDocumentation
 */
import { useAtomSet } from "@effect/atom-react"
import type * as Atom from "effect/reactivity/Atom"
import * as Str from "effect/String"

import { TableCell, TableRow } from "@inventory/ui/components/table"
import { Button } from "@inventory/ui/components/button"

import { clearFilters, setSearch } from "../table/QueryEdit.rules.ts"
import type { TableQuery } from "../table/TableQuery.ts"
import { focusSelectors, found, keepFocus } from "./Focus.runtime.ts"
import { queryWords } from "./QueryWords.data.ts"

/**
 * What {@link NoMatch} takes: how many columns the row spans, the words searched for, and the query atom.
 *
 * @category models
 */
export interface NoMatchProps {
  readonly colSpan: number
  readonly search: string
  /** A filter is on: the sentence names the filters, which may hold back what the search alone would show. */
  readonly filtered: boolean
  readonly query: Atom.Writable<TableQuery>
}

/**
 * "No rows match these filters." (or, with the search alone on, "No rows match “steel”."), and "Clear filters and search", which keeps the sort.
 *
 * @category components
 */
export const NoMatch = (props: NoMatchProps) => {
  const setQuery = useAtomSet(props.query)
  const search = Str.trim(props.search)
  return (
    <TableRow>
      <TableCell colSpan={props.colSpan} className="whitespace-normal">
        <span role="status">
          {props.filtered || Str.isEmpty(search)
            ? queryWords.noRowsMatch
            : `${queryWords.noRowsMatchSearch.before}${search}${queryWords.noRowsMatchSearch.after}`}
        </span>{" "}
        <Button
          variant="link"
          size="sm"
          onClick={() => {
            setQuery((query) => setSearch(clearFilters(query), ""))
            keepFocus([found({ selector: focusSelectors.searchBox })])
          }}
        >
          {queryWords.clearFiltersAndSearch}
        </Button>
      </TableCell>
    </TableRow>
  )
}
