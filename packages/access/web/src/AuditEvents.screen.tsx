/**
 * The audit trail of the signed-in member's organization, as a list a person searches and filters: every upload,
 * import, take-back and change of role, newest first. The one thing a reader must not break: the trail is read once and
 * shared, and anything that writes an audit line says `accessKeys.activity` changed, so the list is asked again and
 * never shows a trail older than the write the person just made.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { answerOf, registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { when, whenShort } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"
import { ListTable } from "@inventory/ui/ListTable.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"

import { accessKeys } from "./Access.data.ts"
import { accessApi } from "./Access.runtime.ts"

type AuditEvent = AuditTrail[number]

function EventDate({ at }: { readonly at: DateTime.Utc }) {
  const registry = useAtomValue(registryOf)
  return whenShort(at, apiNow(registry))
}

/** The columns of the audit trail's list: what was done, who did it, the sentence, and when. */
export const auditEventColumns: ReadonlyArray<ListColumn<AuditEvent>> = [
  {
    title: O.none(),
    cell: O.none(),
    id: "action",
    label: "What",
    width: O.some(260),
    value: O.some((event) => event.action),
    facet: true
  },
  {
    title: O.none(),
    cell: O.none(),
    id: "who",
    label: "Who",
    width: O.some(200),
    value: O.some((event) => event.actorName),
    facet: true
  },
  // A confirm or take-back that failed on our side carries its reference, under its detail, for the person to quote;
  // the search finds a line by it.
  {
    title: O.none(),
    cell: O.some((event) => (
      <>
        {event.detail}
        <ReferenceLine reference={event.reference} />
      </>
    )),
    width: O.none(),
    id: "detail",
    label: "Detail",
    value: O.some((event) =>
      O.match(event.reference, {
        onNone: () => event.detail,
        onSome: (reference) => `${event.detail} Reference ${reference}`
      })
    ),
    sortable: false,
    wrap: true
  },
  // The same short form as the decisions' column, so the lists on the Activity page read alike.
  {
    id: "when",
    label: "When",
    width: O.some(150),
    cell: O.some((event) => <EventDate at={event.createdAt} />),
    title: O.some((event) => when(event.createdAt)),
    value: O.some((event) => DateTime.formatIso(event.createdAt)),
    searchable: false
  }
]

/** What the audit trail's list is called, for its table and for the placeholder shown while it loads. */
export const auditEventsCaption = "Uploads and imports"

/**
 * The audit trail of the signed-in member's organization, newest first, fetched once and shared. Anything that writes
 * an audit line says `accessKeys.activity` changed, and it is asked again.
 */
export const auditEvents = accessApi.query((api) => api.activity.recent(), {
  keep: "unwatched",
  reactivityKeys: O.some(accessKeys.activity)
})

const auditEventAnswer = answerOf(auditEvents)
/** The audit trail's rows and columns as the list follows them: empty until the trail has been read. */
const auditEventRows = Atom.map(auditEventAnswer, (answer) =>
  O.match(answer, { onNone: A.empty<AuditEvent>, onSome: identity })
)
const auditEventColumnsAtom = Atom.make(auditEventColumns)

/** The audit trail as a list a person searches and filters: every upload, import, take-back and change of role. */
export function AuditEvents({ updating = false }: { readonly updating?: boolean }) {
  return (
    <ListTable
      key="events"
      caption={auditEventsCaption}
      searchLabel="Search events"
      columns={auditEventColumnsAtom}
      rows={auditEventRows}
      rowKey={(event) => event.id}
      empty="Nothing has happened yet."
      updating={updating}
    />
  )
}
