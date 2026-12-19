/**
 * The audit trail of the signed-in member's organization, in a searchable, filterable {@link ListTable}: every
 * upload, import, take-back and change of role, newest first. The one thing a reader must not break:
 * {@link auditEventRows} reads the trail once and shares it, and anything that writes an audit line says
 * `accessKeys.activity` changed, so the list is asked again and never shows a trail older than the write the
 * person just made.
 *
 * @packageDocumentation
 */

import { ListTable } from "@inventory/ui/ListTable.component"

import { auditEventColumnList, auditEventRows } from "./AuditEvents.atoms.ts"
import { auditEventsCaption } from "./AuditEvents.data.ts"

/**
 * Tells {@link AuditEvents} whether {@link ListTable} should show that a newer trail is on its way.
 *
 * @category models
 */
export type AuditEventsProps = { readonly updating?: boolean }

/** Show uploads, imports, take-backs and role changes in a searchable, filterable {@link ListTable} using
 * {@link auditEventRows} and {@link auditEventColumnList}.
 *
 * @category constructors
 */
export function AuditEvents({ updating = false }: AuditEventsProps) {
  return (
    <ListTable
      key="events"
      caption={auditEventsCaption}
      searchLabel="Search events"
      urlState="events"
      columns={auditEventColumnList}
      rows={auditEventRows}
      rowKey={(event) => event.id}
      empty="Nothing has happened yet."
      updating={updating}
    />
  )
}
