/**
 * A table search box that keeps the typed text visible and sends trimmed text after a pause.
 * When another control or a link changes the table search, discard the pending ask and show the new search.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as Str from "effect/String"

import type { RowData, Table } from "@tanstack/react-table"
import { Search, X } from "lucide-react"
import * as React from "react"

import { kitActions } from "./KitActions.data.ts"
import { BoxScope } from "./TableSearch.atoms.ts"
import type { DataTableFeatures } from "./components/data-table/data-table-features.ts"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "./components/input-group.tsx"
import { Kbd } from "./components/kbd.tsx"
import { Spinner } from "./components/spinner.tsx"

type TableSearchProps<Row extends RowData> = {
  /**
   * The table whose rows are searched, or anything that holds a search as a table does: the box shows the search it
   * holds, and asks it for the typed one.
   */
  readonly table: {
    readonly atoms: Pick<Table<DataTableFeatures, Row>["atoms"], "globalFilter">
    readonly setGlobalFilter: Table<DataTableFeatures, Row>["setGlobalFilter"]
  }
  readonly placeholder: string
  /**
   * The table is fetching rows (for this search, or again for a return to the page): the box shows it is working, the
   * rows on screen stay.
   */
  readonly working: boolean
  readonly maxLength: number
  /** Shows "/" in the empty box. Off where there is no keyboard to press it on. */
  readonly shortcutHint: boolean
  readonly className?: string
}

/**
 * The person types words to find in a table; the table is asked for them after a pause in the typing. "/" or Ctrl+K
 * (⌘K) puts the caret here, Escape or the cross empties it. The box shows the search the table holds now (the page
 * address, where the table keeps it there), so the assistant, Reset or a link changes what the box shows.
 *
 * @category constructors
 */
export function TableSearch<Row extends RowData>(props: TableSearchProps<Row>) {
  const fieldId = React.useId()
  return (
    // One scope serves every kind of row: the box reads the table's search and nothing of its rows.
    <BoxScope.Provider
      value={{
        fieldId,
        table: { atoms: { globalFilter: props.table.atoms.globalFilter }, setGlobalFilter: props.table.setGlobalFilter }
      }}
    >
      <SearchBox {...props} fieldId={fieldId} />
    </BoxScope.Provider>
  )
}

function SearchBox<Row extends RowData>(props: TableSearchProps<Row> & { readonly fieldId: string }) {
  const box = useAtomValue(BoxScope.use())
  const { draft, waiting } = useAtomValue(box.shown)
  useAtomMount(box.asks)
  useAtomMount(box.keys)
  const busy = waiting || props.working
  return (
    <InputGroup className={props.className}>
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupInput
        id={props.fieldId}
        // A plain text field with the search role: the browser's own clear button would be a second cross.
        type="text"
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        aria-label={props.placeholder}
        aria-keyshortcuts="/ Control+K Meta+K"
        aria-busy={busy}
        placeholder={props.placeholder}
        value={draft}
        maxLength={props.maxLength}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => box.type(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") box.askNow()
          if (event.key === "Escape" && Str.isNonEmpty(draft)) {
            event.preventDefault()
            box.clear()
          }
        }}
      />
      <InputGroupAddon align="inline-end">
        <SearchEnd busy={busy} waiting={waiting} draft={draft} shortcutHint={props.shortcutHint} onClear={box.clear} />
      </InputGroupAddon>
    </InputGroup>
  )
}

/**
 * The end of the box: a spinner while the search is asked for or the rows are fetched, then the cross that empties a
 * box with text in it, or the "/" hint in an empty one.
 */
function SearchEnd(props: {
  readonly busy: boolean
  readonly waiting: boolean
  readonly draft: string
  readonly shortcutHint: boolean
  readonly onClear: () => void
}) {
  return (
    <>
      {props.busy ? (
        <Spinner aria-label={props.waiting ? kitActions.Searching.label : kitActions.Updating.label} />
      ) : null}
      {Str.isEmpty(props.draft) ? (
        props.shortcutHint ? (
          <Kbd aria-hidden>/</Kbd>
        ) : null
      ) : (
        <InputGroupButton
          size="icon-xs"
          aria-label={kitActions.ClearTheSearch.label}
          title={kitActions.ClearTheSearch.label}
          onClick={props.onClear}
        >
          <X />
        </InputGroupButton>
      )}
    </>
  )
}
