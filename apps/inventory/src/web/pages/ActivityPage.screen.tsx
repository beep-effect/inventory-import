/**
 * Shows import decisions, audit events and confirmed imports.
 * The one thing a reader must not break: once someone chooses a list, that choice takes precedence over the counts.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { auditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.atoms"
import { AuditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.component"
import { auditEventColumns, auditEventsCaption } from "@inventory/access-web/AuditEvents/AuditEvents.data"
import { importDecisions } from "@inventory/catalog-web/Activity/ImportDecisions.atoms"
import { ImportDecisions } from "@inventory/catalog-web/Activity/ImportDecisions.component"
import { importDecisionsCaption } from "@inventory/catalog-web/Activity/ImportDecisions.data"
import { importDecisionColumns } from "@inventory/catalog-web/Activity/ImportDecisionsTable.data"
import { PastImports } from "@inventory/catalog-web/Activity/PastImports.component"
import { pastImportColumns, pastImportsCaption } from "@inventory/catalog-web/Activity/PastImports.data"
import { pastImports } from "@inventory/catalog-web/Import/Imports.atoms"
import { ofMember } from "@inventory/client/Member.atoms"
import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { PageHeader, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Views } from "@inventory/ui/Views.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { readerDecisionColumns } from "@/Activity/ActivityPage.atoms"

/** The three lists of the page. */
const ActivityView = LiteralKit(["Decisions", "Events", "Imports"]).annotate({
  description: "The lists of the Activity page: import decisions, audit events, confirmed imports"
})
/** One of the Activity page's lists. */
type ActivityView = typeof ActivityView.Type

/** The list the person chose; none until they choose, and the page opens on the one with something in it. */
export const chosenView = ofMember((): O.Option<ActivityView> => O.none())

/** A table's columns as its skeleton draws them. */
const skeletonColumns = (columns: ReadonlyArray<{ readonly label: string; readonly width: O.Option<number> }>) =>
  A.map(columns, (column) => ({ label: O.some(column.label), ...R.getSomes({ width: column.width }) }))

/** One list as the page shows it: what was read, why it failed, whether it is being read again, and how to ask. */
type Shaped<A> = {
  readonly data: O.Option<A>
  readonly error: O.Option<unknown>
  readonly updating: boolean
  readonly refetch: () => void
}

/**
 * Who decided what: the shell over three lists. "Decisions" is the catalog screens' list of every value an import
 * wrote that differs from the file (`@inventory/catalog-web/Activity/ImportDecisions.component`). "Events" is the audit trail (the access screens' list, `@inventory/access-web/AuditEvents/AuditEvents.component`).
 * "Imports" lists every confirmed import, a clean file's too, each a link back to its result.
 */
export function ActivityPage() {
  const [chosen, choose] = useAtom(chosenView)
  const setView = (view: ActivityView) => choose(O.some(view))
  const changesRead = useAtomValue(importDecisions)
  const askChangesAgain = useAtomRefresh(importDecisions)
  const pastRead = useAtomValue(pastImports)
  const askPastAgain = useAtomRefresh(pastImports)
  // Each list in the same shape, for the one error and skeleton below.
  const shapeOf: {
    (refetch: () => void): <A>(read: AsyncResult.AsyncResult<A, unknown>) => Shaped<A>
    <A>(read: AsyncResult.AsyncResult<A, unknown>, refetch: () => void): Shaped<A>
  } = dual(2, <A,>(read: AsyncResult.AsyncResult<A, unknown>, refetch: () => void): Shaped<A> => ({
    data: AsyncResult.value(read),
    error: AsyncResult.isFailure(read) && !read.waiting ? failureOf(read.cause) : O.none(),
    updating: read.waiting,
    refetch
  }))
  const changes = shapeOf(changesRead, askChangesAgain)
  const eventsRead = useAtomValue(auditEvents)
  const askEventsAgain = useAtomRefresh(auditEvents)
  const events = shapeOf(eventsRead, askEventsAgain)
  const past = shapeOf(pastRead, askPastAgain)
  // Until the person chooses, the page opens on the list that has something in it: an empty "Decisions" beside
  // nine events read as "nothing has happened here".
  const view = O.match(chosen, {
    onSome: (chosen) => chosen,
    onNone: () =>
      O.exists(changes.data, A.isReadonlyArrayEmpty) && O.exists(events.data, A.isReadonlyArrayNonEmpty)
        ? "Events"
        : "Decisions"
  })
  const shown = ActivityView.match(view, { Decisions: () => changes, Events: () => events, Imports: () => past })
  const loading = O.isNone<unknown>(shown.data)
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Activity</PageHeaderTitle>
        </PageHeaderContent>
      </PageHeader>
      <Views label="What to show">
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={ActivityView.is.Decisions(view)}
          onClick={() => setView("Decisions")}
        >
          Decisions {O.match(changes.data, { onNone: () => "", onSome: (rows) => rows.length })}
        </Button>
        <Button variant="ghost" size="sm" aria-pressed={ActivityView.is.Events(view)} onClick={() => setView("Events")}>
          Events {O.match(events.data, { onNone: () => "", onSome: (rows) => rows.length })}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={ActivityView.is.Imports(view)}
          onClick={() => setView("Imports")}
        >
          Imports {O.match(past.data, { onNone: () => "", onSome: (page) => page.imports.length + page.older })}
        </Button>
      </Views>
      {O.match(shown.error, {
        onSome: (failed) => (
          <div className="px-4 sm:px-9">
            <Alert variant="destructive">
              <AlertTitle>The activity could not be loaded</AlertTitle>
              <AlertDescription>
                {sayError(failed, { fields: {} }).sentence}
                <ReferenceLine reference={sayError(failed, { fields: {} }).reference} />
                <Button variant="outline" size="sm" onClick={() => shown.refetch()}>
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          </div>
        ),
        onNone: () =>
          ActivityView.match(view, {
            Imports: () =>
              O.match(past.data, {
                onNone: () => (
                  <TableSkeleton caption={pastImportsCaption} columns={skeletonColumns(pastImportColumns)} />
                ),
                onSome: (page) => <PastImports older={page.older} />
              }),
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
                <AuditEvents updating={events.updating} />
              )
          })
      })}
    </div>
  )
}
