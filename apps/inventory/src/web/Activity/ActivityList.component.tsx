/**
 * The Activity page's chosen list, its skeleton while it is first read, and what shows when it could not be read.
 * The one thing a reader must not break: a list that has been read once stays drawn while it is read again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { AuditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.component"
import { auditEventColumns, auditEventsCaption } from "@inventory/access-web/AuditEvents/AuditEvents.data"
import { ImportDecisions } from "@inventory/catalog-web/Activity/ImportDecisions.component"
import { importDecisionsCaption } from "@inventory/catalog-web/Activity/ImportDecisions.data"
import { importDecisionColumns } from "@inventory/catalog-web/Activity/ImportDecisionsTable.data"
import { PastImports } from "@inventory/catalog-web/Activity/PastImports.component"
import { pastImportColumns, pastImportsCaption } from "@inventory/catalog-web/Activity/PastImports.data"
import { sayError } from "@inventory/client/SayError.rules"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { readerDecisionColumns } from "./ActivityPage.atoms.ts"
import { ActivityView } from "./values/ActivityView.value.ts"

/** A table's columns as its skeleton draws them. */
const skeletonColumns = (columns: ReadonlyArray<{ readonly label: string; readonly width: O.Option<number> }>) =>
  A.map(columns, (column) => ({ label: O.some(column.label), ...R.getSomes({ width: column.width }) }))

/**
 * The list chosen, whether the confirmed imports have been read, whether the chosen list is still on its first read,
 * and whether the events are being read again.
 *
 * @category models
 */
export type ActivityListProps = {
  readonly view: ActivityView
  readonly pastRead: boolean
  readonly loading: boolean
  readonly updating: boolean
}

/**
 * The chosen list, or its skeleton while it is first read.
 *
 * @category constructors
 */
export function ActivityList({ view, pastRead, loading, updating }: ActivityListProps) {
  return ActivityView.match(view, {
    Imports: () =>
      pastRead ? (
        <PastImports />
      ) : (
        <TableSkeleton caption={pastImportsCaption} columns={skeletonColumns(pastImportColumns)} />
      ),
    Decisions: () =>
      loading ? (
        <TableSkeleton caption={importDecisionsCaption} columns={skeletonColumns(importDecisionColumns)} />
      ) : (
        <ImportDecisions columns={readerDecisionColumns} />
      ),
    Events: () =>
      loading ? (
        <TableSkeleton caption={auditEventsCaption} columns={skeletonColumns(auditEventColumns)} />
      ) : (
        <AuditEvents updating={updating} />
      )
  })
}

/**
 * Why the chosen list could not be read, and how to read it again.
 *
 * @category models
 */
export type ActivityListFailedProps = { readonly failed: unknown; readonly refetch: () => void }

/**
 * Why the chosen list could not be read, in the person's words, with Try again.
 *
 * @category constructors
 */
export function ActivityListFailed({ failed, refetch }: ActivityListFailedProps) {
  return (
    <div className="px-4 sm:px-9">
      <Alert variant="destructive">
        <AlertTitle>The activity could not be loaded</AlertTitle>
        <AlertDescription>
          {sayError(failed, { fields: {} }).sentence}
          <ReferenceLine reference={sayError(failed, { fields: {} }).reference} />
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  )
}
