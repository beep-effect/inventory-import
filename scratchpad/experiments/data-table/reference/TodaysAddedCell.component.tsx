/**
 * The reference table’s Added cell.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { day, when } from "@inventory/ui/Dates.rules"

import { todaysRenderTime } from "./TodaysColumns.atoms.ts"

interface TodaysAddedCellProps {
  readonly row: StoredItem
}

/**
 * The day an item was added and the person who added it, with the full time on hover.
 *
 * @category components
 */
export function TodaysAddedCell({ row }: TodaysAddedCellProps) {
  const now = useAtomValue(todaysRenderTime)
  const absolute = DateTime.formatIsoDateUtc(row.createdAt)
  const label = AsyncResult.match(now, {
    onInitial: () => absolute,
    onFailure: () => absolute,
    onSuccess: ({ value }) => day(row.createdAt, value)
  })
  return (
    <span title={`${when(row.createdAt)} · ${row.createdBy}`}>
      {label} · {row.createdBy}
    </span>
  )
}
