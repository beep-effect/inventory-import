/**
 * Today's table search box (`TableSearch.component.tsx`), its table narrowed to {@link Searched}: the query's search
 * as the box reads a table's. It keeps the typed text, asks for the trimmed text after a pause, and shows the search
 * the query holds when another control changes it.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as Str from "effect/String"

import { Search, X } from "lucide-react"
import * as React from "react"

import { BoxScope } from "@inventory/ui/TableSearch.atoms"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@inventory/ui/components/input-group"
import { Kbd } from "@inventory/ui/components/kbd"
import { Spinner } from "@inventory/ui/components/spinner"

import type { Searched } from "./Search.runtime.ts"

/**
 * What {@link TableSearch} takes.
 *
 * @category models
 */
export interface TableSearchProps {
  /** The query's search, as the box reads a table's. */
  readonly table: Searched
  readonly placeholder: string
  readonly working: boolean
  readonly maxLength: number
  readonly shortcutHint: boolean
  readonly className?: string
}

/**
 * The search box: "/" or Ctrl+K (⌘K) puts the caret here, Escape or the cross empties it.
 *
 * @category components
 */
export const TableSearch = (props: TableSearchProps) => {
  const fieldId = React.useId()
  return (
    <BoxScope.Provider value={{ fieldId, table: props.table }}>
      <SearchBox {...props} fieldId={fieldId} />
    </BoxScope.Provider>
  )
}

const SearchBox = (props: TableSearchProps & { readonly fieldId: string }) => {
  const box = useAtomValue(BoxScope.use())
  const { draft, waiting } = useAtomValue(box.shown)
  useAtomMount(box.asks)
  useAtomMount(box.keys)
  const busy = waiting || props.working
  return (
    <InputGroup {...(props.className === undefined ? {} : { className: props.className })}>
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupInput
        id={props.fieldId}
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
