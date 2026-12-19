/**
 * The audit trail's list as a table of constants: its columns ({@link auditEventColumns}), each cell drawn by a
 * component of `AuditEventsTable.component.tsx`, and its caption ({@link auditEventsCaption}).
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { activityActionWord } from "@inventory/kernel/Activity"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"

import { AuditEventsTableDetailCell, AuditEventsTableWhenCell } from "./AuditEventsTable.component.tsx"

/**
 * The {@link ListColumn} definitions for each row of {@link AuditTrail}: what was done, who did it, the
 * sentence, and when.
 *
 * @category constants
 */
export const auditEventColumns: ReadonlyArray<ListColumn<AuditTrail[number]>> = [
  {
    title: O.none(),
    cell: O.none(),
    id: "action",
    label: "What",
    width: O.some(260),
    value: O.some((event) => activityActionWord("actionLabel" in event ? event.actionLabel : event.action)),
    facet: true
  },
  {
    title: O.none(),
    cell: O.none(),
    id: "who",
    label: "Who",
    width: O.some(200),
    value: O.some((event) =>
      O.match(event.operator, {
        onNone: () => event.actorName,
        onSome: (operator) => `${event.actorName} (signed in by ${operator})`
      })
    ),
    facet: true
  },
  // A confirm or take-back that failed on our side carries its reference, under its detail, for the person to quote;
  // the search finds a line by it.
  {
    title: O.none(),
    cell: O.some(AuditEventsTableDetailCell),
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
    cell: O.some(AuditEventsTableWhenCell),
    title: O.some((event) => when(event.createdAt)),
    value: O.some((event) => DateTime.formatIso(event.createdAt)),
    searchable: false
  }
]

/**
 * What the audit trail's list is called, for its table and for the placeholder shown while it loads.
 *
 * @category constants
 */
export const auditEventsCaption = "Uploads and imports"
