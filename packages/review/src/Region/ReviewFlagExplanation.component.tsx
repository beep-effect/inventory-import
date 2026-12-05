/**
 * The reasons for the flagged rows on the current review screen.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type * as React from "react"

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@inventory/ui/components/sheet"

import { RegionControl } from "./RegionControls.catalog.ts"
import { useControls } from "./RegionReader.hook.ts"
import type { ReviewRow } from "./values/ReviewRow.value.ts"

type ReviewFlagExplanationProps = {
  readonly rows: ReadonlyArray<ReviewRow>
  readonly explain: (rows: ReadonlyArray<ReviewRow>) => React.ReactNode
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}

/**
 * Show the current count and render the caller's explanations when the sheet is open.
 *
 * @category constructors
 */
export function ReviewFlagExplanation({ rows, explain, open, onOpenChange }: ReviewFlagExplanationProps) {
  const say = useControls()
  const c = RegionControl.cases
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto" closeLabel={say(c.Close.make({}))}>
        <SheetHeader>
          <SheetTitle>{say(c.Why.make({}))}</SheetTitle>
          <SheetDescription>
            {A.isReadonlyArrayEmpty(rows)
              ? say(c.NoneFlagged.make({}))
              : say(c.FlagExplain.make({ count: rows.length }))}
          </SheetDescription>
        </SheetHeader>
        {open && A.isReadonlyArrayNonEmpty(rows) ? <div className="px-4 pb-6">{explain(rows)}</div> : null}
      </SheetContent>
    </Sheet>
  )
}
