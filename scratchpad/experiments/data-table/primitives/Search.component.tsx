/**
 * The table's search box: the design system's search box behaviour (its atoms: the typed text kept, asked for 300 ms
 * after the typing stops or at once on Enter, Escape or the cross to empty it, "/" or Ctrl+K to reach it) over the
 * query's `search`.
 *
 * @packageDocumentation
 */
import { useAtomMount, useAtomValue } from "@effect/atom-react"
import type * as Atom from "effect/reactivity/Atom"
import * as Str from "effect/String"

import { Search as SearchIcon, X } from "lucide-react"
import * as React from "react"

import { BoxScope } from "@inventory/ui/TableSearch.atoms"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@inventory/ui/components/input-group"
import { Kbd } from "@inventory/ui/components/kbd"
import { Spinner } from "@inventory/ui/components/spinner"

import type { TableQuery } from "../table/TableQuery.ts"
import { SearchScope } from "./Search.atoms.ts"

/**
 * What {@link Search} takes: the query atom, the box's words and its limit.
 *
 * @category models
 */
export interface SearchProps {
  readonly query: Atom.Writable<TableQuery>
  readonly placeholder: string
  readonly maxLength: number
  /** Shows "/" in the empty box. */
  readonly shortcutHint: boolean
  readonly className?: string
}

/**
 * The search box over the query's words.
 *
 * @category components
 */
export const Search = (props: SearchProps) => (
  <SearchScope.Provider value={props.query}>
    <Linked {...props} />
  </SearchScope.Provider>
)

const Linked = (props: SearchProps) => {
  const table = useAtomValue(SearchScope.use())
  const fieldId = React.useId()
  return (
    <BoxScope.Provider value={{ fieldId, table }}>
      <Box {...props} fieldId={fieldId} />
    </BoxScope.Provider>
  )
}

// The design system's search field (TableSearch's), drawn over its own atoms: its component takes a TanStack table,
// which this table is not, so the field is drawn here and the behaviour is the design system's.
const Box = (props: SearchProps & { readonly fieldId: string }) => {
  const box = useAtomValue(BoxScope.use())
  const { draft, waiting } = useAtomValue(box.shown)
  useAtomMount(box.asks)
  useAtomMount(box.keys)
  return (
    <InputGroup {...(props.className === undefined ? {} : { className: props.className })}>
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        id={props.fieldId}
        type="text"
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        aria-label={props.placeholder}
        aria-keyshortcuts="/ Control+K Meta+K"
        aria-busy={waiting}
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
        {waiting ? <Spinner aria-label="Searching" /> : null}
        {Str.isEmpty(draft) ? (
          props.shortcutHint ? (
            // A key hint means nothing on a phone, which has no "/" key at hand.
            <Kbd aria-hidden className="hidden sm:inline-flex">
              /
            </Kbd>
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
