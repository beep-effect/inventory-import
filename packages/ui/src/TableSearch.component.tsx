/**
 * A table search box that keeps the typed text visible and sends trimmed text after a pause.
 * When another control or a link changes the table search, discard the pending ask and show the new search.
 *
 * @packageDocumentation
 */
import { Search, X } from "lucide-react"
import type { RowData, Table } from "@tanstack/react-table"
import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import { useId } from "react"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@inventory/ui/components/input-group"
import { Kbd } from "@inventory/ui/components/kbd"
import { Spinner } from "@inventory/ui/components/spinner"
import { makeBox } from "./internal/TableSearch.atoms.ts"
import type { Searched } from "./internal/TableSearch.atoms.ts"

/**
 * One box's own, made when the box is first drawn from the id of its field and the table it searches: what was typed,
 * the pause before it is asked for (`Atom.debounce`), and the keys that put the caret in it.
 */
const BoxScope = ScopedAtom.make((input: { readonly fieldId: string; readonly table: Searched }) =>
  Atom.readable((get) => makeBox(input, get.registry))
)

type TableSearchProps<Row extends RowData> = {
  /** The table whose rows are searched: the box shows the search it holds, and asks it for the typed one. */
  readonly table: Pick<Table<DataTableFeatures, Row>, "atoms" | "setGlobalFilter">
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
 */
export function TableSearch<Row extends RowData>(props: TableSearchProps<Row>) {
  const fieldId = useId()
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
        {busy ? <Spinner aria-label={waiting ? "Searching" : "Updating"} /> : null}
        {Str.isEmpty(draft) ? (
          props.shortcutHint ? (
            <Kbd aria-hidden>/</Kbd>
          ) : null
        ) : (
          <InputGroupButton size="icon-xs" aria-label="Clear the search" title="Clear the search" onClick={box.clear}>
            <X />
          </InputGroupButton>
        )}
      </InputGroupAddon>
    </InputGroup>
  )
}
