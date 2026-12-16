/**
 * The reasons for the flagged rows on the current review screen.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type * as React from "react"

import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@inventory/ui/components/drawer"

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
 * Show the current count and render the caller's explanations when the drawer is open.
 *
 * @category constructors
 */
export function ReviewFlagExplanation({ rows, explain, open, onOpenChange }: ReviewFlagExplanationProps) {
  const say = useControls()
  const c = RegionControl.cases
  return (
    <Drawer side="right" open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="overflow-y-auto" closeLabel={say(c.Close.make({}))}>
        <DrawerHeader>
          <DrawerTitle>{say(c.Why.make({}))}</DrawerTitle>
          <DrawerDescription>
            {A.isReadonlyArrayEmpty(rows)
              ? say(c.NoneFlagged.make({}))
              : say(c.FlagExplain.make({ count: rows.length }))}
          </DrawerDescription>
        </DrawerHeader>
        {open && A.isReadonlyArrayNonEmpty(rows) ? <div className="px-4 pb-6">{explain(rows)}</div> : null}
      </DrawerContent>
    </Drawer>
  )
}
