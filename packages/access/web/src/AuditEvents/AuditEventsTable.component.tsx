/**
 * The cells of the audit trail's list that draw more than a word: the detail with the reference under it, and when.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import type * as DateTime from "effect/DateTime"

import type { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { whenShort } from "@inventory/ui/Dates.rules"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"

/**
 * What the detail cell takes: its row, one line of {@link AuditTrail}.
 *
 * @category models
 */
export type AuditEventsTableDetailCellProps = AuditTrail[number]

/**
 * A line's detail. A confirm or take-back that failed on our side shows its reference in {@link ReferenceLine},
 * under its detail, for the person to quote.
 *
 * @category constructors
 */
export function AuditEventsTableDetailCell(event: AuditEventsTableDetailCellProps) {
  return (
    <>
      {event.detail}
      <ReferenceLine reference={event.reference} />
    </>
  )
}

type AuditEventsTableDateProps = { readonly at: DateTime.Utc }

function AuditEventsTableDate({ at }: AuditEventsTableDateProps) {
  const registry = useAtomValue(registryOf)
  return whenShort(at, apiNow(registry))
}

/**
 * What the when cell takes: its row, one line of {@link AuditTrail}.
 *
 * @category models
 */
export type AuditEventsTableWhenCellProps = AuditTrail[number]

/** When a line was written, formatted by {@link whenShort} in the same short form as the decisions' column, so the
 * lists on the Activity page read alike.
 *
 * @category constructors
 */
export function AuditEventsTableWhenCell(event: AuditEventsTableWhenCellProps) {
  return <AuditEventsTableDate at={event.createdAt} />
}
