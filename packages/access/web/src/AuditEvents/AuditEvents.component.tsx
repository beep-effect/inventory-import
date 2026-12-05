/**
 * The audit trail of the signed-in member's organization, as a list a person searches and filters: every upload,
 * import, take-back and change of role, newest first. The one thing a reader must not break: the trail is read once and
 * shared, and anything that writes an audit line says `accessKeys.activity` changed, so the list is asked again and
 * never shows a trail older than the write the person just made.
 *
 * @packageDocumentation
 */

import { ListTable } from "@inventory/ui/ListTable.component"

import { auditEventColumnList, auditEventRows } from "./AuditEvents.atoms.ts"
import { auditEventsCaption } from "./AuditEvents.data.ts"

/**
 * What the audit trail's list takes: whether a newer trail is on its way.
 *
 * @category models
 */
export type AuditEventsProps = { readonly updating?: boolean }

/** The audit trail as a list a person searches and filters: every upload, import, take-back and change of role.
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
