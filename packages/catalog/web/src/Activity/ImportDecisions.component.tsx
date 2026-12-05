/**
 * The Activity page's "Decisions" list: every value an import wrote that differs from its file, what it was, what it
 * became, who proposed it and who accepted or typed it. The app's Activity page shows it beside the audit trail.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { ListTable } from "@inventory/ui/ListTable.component"

import { importDecisionColumnList, importDecisionRows } from "./ImportDecisions.atoms.ts"
import { importDecisionsCaption } from "./ImportDecisions.data.ts"

interface ImportDecisionsProps {
  readonly columns: typeof importDecisionColumnList
}

/**
 * The decisions list. The person searches it, sorts it and narrows it by field, by who proposed and by file.
 *
 * @category constructors
 */
export function ImportDecisions({ columns }: ImportDecisionsProps) {
  return (
    <ListTable
      key="decisions"
      caption={importDecisionsCaption}
      searchLabel="Search decisions"
      urlState="decisions"
      columns={columns}
      rows={importDecisionRows}
      rowKey={(change) =>
        O.match(change.part, {
          onNone: () =>
            `${change.importId}:${change.rowNumber}.0:${change.change.field}:${DateTime.formatIso(change.createdAt)}`,
          onSome: (part) =>
            `${change.importId}:${change.rowNumber}.${part}:${change.change.field}:${DateTime.formatIso(change.createdAt)}`
        })
      }
      empty="No decisions yet. They appear here once an import with accepted or typed values is confirmed."
    />
  )
}
