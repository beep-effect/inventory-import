/**
 * Today's toolbar (`data-table-toolbar.tsx`) as the Items page lays it out: the search box alone at the left with
 * Reset when anything is filtered, and at the right the quick filters, what the screen adds, then View.
 *
 * @packageDocumentation
 */

import { X } from "lucide-react"
import type * as React from "react"

import { Button } from "@inventory/ui/components/button"

import { focusAfterDraw } from "./FocusAfterDraw.runtime.ts"

/**
 * What {@link DataTableToolbar} takes.
 *
 * @category models
 */
export interface DataTableToolbarProps {
  readonly search: React.ReactNode
  /** A filter or a search is on: Reset shows. */
  readonly filtered: boolean
  readonly onReset: () => void
  /** The quick filters and any menus, before View. */
  readonly children: React.ReactNode
  readonly viewOptions: React.ReactNode
}

/**
 * The toolbar above the table.
 *
 * @category constructors
 */
export const DataTableToolbar = (props: DataTableToolbarProps) => (
  <div data-slot="data-table-toolbar" className="flex w-full flex-wrap items-start justify-between gap-2 p-1">
    <div className="flex min-w-[min(100%,24rem)] flex-1 flex-wrap items-center gap-2">
      {props.search}
      {props.filtered && (
        <Button
          aria-label="Reset filters"
          variant="outline"
          onClick={(event) => {
            // The button leaves with the filters: focus goes to the search box, not the body.
            const toolbar = event.currentTarget.closest('[data-slot="data-table-toolbar"]')
            props.onReset()
            focusAfterDraw(toolbar, ["input"])
          }}
        >
          <X />
          Reset
        </Button>
      )}
    </div>
    <div className="ms-auto flex flex-wrap items-center gap-2">
      {props.children}
      {props.viewOptions}
    </div>
  </div>
)
