/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 2); no longer as its registry has it.
 * The search box is drawn only while the search is open, so what upstream's two effects did when it opened and closed
 * is done by ref callbacks on the box itself, each the same function across draws: the input's (`searchBox`, one per
 * search on screen) focuses it as it appears and, as it goes, forgets the composition and that anything was typed; the
 * box's (`escapeRefs`, one per table) holds the document's Escape listener while the box is there. Whether
 * something was typed is an atom of the instance; the pause before a search is `oneTimer` (batch 1).
 *
 * @packageDocumentation
 */

"use client"

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as Duration from "effect/Duration"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { ReactTable, RowData } from "@tanstack/react-table"
import { ChevronDown, ChevronUp, X } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import { drawnRefs, refKey } from "@inventory/ui/components/data-grid/data-grid-state"
import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"
import { Input } from "@inventory/ui/components/input"

const SEARCH_DELAY = Duration.millis(150)

/**
 * Whether the person has typed into one search on screen since it last opened: null until they first type, when the
 * query the grid already holds says it. Made for each instance (its `useId`).
 */
const searchHasQuery = Atom.family((_instance: string) => Atom.make<boolean | null>(null))

interface SearchBox {
  /**
   * The input's ref: focuses it as it appears; as it goes, forgets the composition and what was typed, and drops a
   * search still waiting its pause, so a closed search never filters the grid afterwards.
   */
  readonly inputRef: (node: HTMLInputElement | null) => void
  readonly isComposing: () => boolean
  readonly setComposing: (composing: boolean) => void
}

/**
 * One search on screen, made for each instance (its `useId`). Whether an IME composition is under way is never
 * drawn, only read by the change handler, so it is kept here beside the input's ref, as `oneTimer` keeps its timer.
 */
const searchBox = Atom.family((instance: string) =>
  Atom.readable((get): SearchBox => {
    const registry = get.registry
    const timer = get(oneTimer(instance))
    let composing = false
    return {
      inputRef: (node) => {
        if (node !== null) {
          requestAnimationFrame(() => {
            node.focus()
          })
          return
        }
        timer.cancel()
        composing = false
        registry.set(searchHasQuery(instance), false)
      },
      isComposing: () => composing,
      setComposing: (next) => {
        composing = next
      }
    }
  }).pipe(Atom.setIdleTTL(0))
)

type EscapeRef = (node: HTMLDivElement | null) => (() => void) | undefined

/** The search box's ref callbacks, one for each table: the same function while a search of that table is on screen. */
const escapeRefs = drawnRefs<HTMLDivElement>(0)

/** What the search box's ref does for one table: Escape anywhere in the document closes the search while it is there. */
function closeOnEscape<TData extends RowData>(table: ReactTable<DataGridFeatures, TData, unknown>): EscapeRef {
  return (node) => {
    if (node === null) return undefined

    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        table.closeSearch()
      }
    }

    document.addEventListener("keydown", onEscape)
    return () => document.removeEventListener("keydown", onEscape)
  }
}

interface DataGridSearchProps<TData extends RowData> {
  table: ReactTable<DataGridFeatures, TData, unknown>
}

/**
 * Find matching cells and move between search results.
 *
 * @category constructors
 */
export function DataGridSearch<TData extends RowData>({ table }: DataGridSearchProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) => ({
        searchOpen: state.searchOpen,
        searchQuery: state.searchQuery,
        matchIndex: state.searchMatchIndex,
        matchCount: table.getSearchMatches().length
      })}
    >
      {(searchState) => <DataGridSearchContent table={table} {...searchState} />}
    </table.Subscribe>
  )
}

interface DataGridSearchContentProps<TData extends RowData> extends DataGridSearchProps<TData> {
  searchOpen: boolean
  searchQuery: string
  matchIndex: number
  matchCount: number
}

const DataGridSearchContent = React.memo(DataGridSearchContentImpl, (prev, next) => {
  if (prev.table !== next.table) return false
  if (prev.searchOpen !== next.searchOpen) return false

  if (!next.searchOpen) return true

  return prev.matchIndex === next.matchIndex && prev.matchCount === next.matchCount
}) as typeof DataGridSearchContentImpl

function DataGridSearchContentImpl<TData extends RowData>({
  table,
  searchOpen,
  searchQuery,
  matchIndex,
  matchCount
}: DataGridSearchContentProps<TData>) {
  const id = React.useId()
  const box = useAtomValue(searchBox(id))
  const typed = useAtomValue(searchHasQuery(id))
  const hasQuery = typed ?? Str.isNonEmpty(searchQuery)
  const setHasQuery = useAtomSet(searchHasQuery(id))
  const timer = useAtomValue(oneTimer(id))
  const escape = useAtomValue(escapeRefs(refKey([table])))
  escape.draw(closeOnEscape(table))

  function debouncedSearch(query: string) {
    timer.start(() => table.setSearchQuery(query), SEARCH_DELAY)
  }

  function onCompositionStart() {
    box.setComposing(true)
  }

  function onCompositionEnd(event: React.CompositionEvent<HTMLInputElement>) {
    box.setComposing(false)
    const value = event.currentTarget.value
    setHasQuery(Str.isNonEmpty(value))
    debouncedSearch(value)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    event.stopPropagation()

    if (event.key === "Enter") {
      if (event.nativeEvent.isComposing) return
      event.preventDefault()
      if (event.shiftKey) {
        table.goToPrevSearchMatch()
      } else {
        table.goToNextSearchMatch()
      }
    }
  }

  function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (box.isComposing()) return
    const value = event.target.value
    setHasQuery(Str.isNonEmpty(value))
    debouncedSearch(value)
  }

  function onClose() {
    table.closeSearch()
  }

  function onPrevMatch() {
    table.goToPrevSearchMatch()
  }

  function onNextMatch() {
    table.goToNextSearchMatch()
  }

  if (!searchOpen) return null

  return (
    <div
      ref={escape.ref}
      role="search"
      data-slot="data-grid-search"
      className="absolute inset-e-4 top-4 z-50 flex animate-in flex-col gap-2 rounded-lg border bg-background p-2 shadow-lg fade-in-0 slide-in-from-top-2"
    >
      <div className="flex items-center gap-2">
        <Input
          aria-label="Find in table"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="Find in table..."
          className="w-64"
          ref={box.inputRef}
          defaultValue={searchQuery}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onCompositionStart={onCompositionStart}
          onCompositionEnd={onCompositionEnd}
        />
        <div className="flex items-center gap-1">
          <Button
            aria-label="Previous match"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onPrevMatch}
            onPointerDown={onTriggerPointerDown}
            disabled={matchCount === 0}
          >
            <ChevronUp />
          </Button>
          <Button
            aria-label="Next match"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onNextMatch}
            onPointerDown={onTriggerPointerDown}
            disabled={matchCount === 0}
          >
            <ChevronDown />
          </Button>
          <Button aria-label="Close search" variant="ghost" size="icon" className="size-7" onClick={onClose}>
            <X />
          </Button>
        </div>
      </div>
      <div role="status" className="flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground">
        {matchCount > 0 ? (
          <span>
            {matchIndex + 1} of {matchCount}
          </span>
        ) : hasQuery ? (
          <span>No results</span>
        ) : (
          <span>Type to search</span>
        )}
      </div>
    </div>
  )
}

function onTriggerPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
  const target = event.target
  if (!(target instanceof HTMLElement)) return
  if (target.hasPointerCapture(event.pointerId)) {
    target.releasePointerCapture(event.pointerId)
  }

  // Keeps the trigger from taking focus from the input.
  if (event.button === 0 && !event.ctrlKey && event.pointerType === "mouse") {
    event.preventDefault()
  }
}
