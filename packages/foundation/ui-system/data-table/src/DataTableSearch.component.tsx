/**
 * The table's search box, its own and narrow: it takes only the search's text and its change, as one writable atom, and
 * is drawn from the design system's input group, so it looks as today's box does. "/" or Ctrl+K (⌘K) puts the caret
 * here, Enter asks at once, Escape or the cross empties it, and a pause asks for what was typed.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as Str from "effect/String"
import type * as Atom from "effect/reactivity/Atom"

import { Search, X } from "lucide-react"
import * as React from "react"

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@inventory/ui/components/input-group"
import { Kbd } from "@inventory/ui/components/kbd"
import { Spinner } from "@inventory/ui/components/spinner"

import { SearchBoxScope } from "./DataTableSearch.atoms.ts"

/**
 * What {@link DataTableSearch} takes.
 *
 * @category models
 */
export interface DataTableSearchProps {
  /** The search's text and its change: the box reads the text and writes the trimmed text it asks for. */
  readonly text: Atom.Writable<string>
  readonly placeholder: string
  /** Whether the table is still working out the rows: the box shows the spinner meanwhile. */
  readonly working: boolean
  readonly maxLength: number
  /** Whether the "/" key is shown in the empty box. */
  readonly shortcutHint: boolean
  readonly className?: string
}

/**
 * The search box over the search's text.
 *
 * @category constructors
 */
export const DataTableSearch = (props: DataTableSearchProps) => {
  const fieldId = React.useId()
  return (
    <SearchBoxScope.Provider value={{ fieldId, text: props.text }}>
      <DataTableSearchBox {...props} fieldId={fieldId} />
    </SearchBoxScope.Provider>
  )
}

// The field inside its scope.
const DataTableSearchBox = (props: DataTableSearchProps & { readonly fieldId: string }) => {
  const box = useAtomValue(SearchBoxScope.use())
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
