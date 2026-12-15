/**
 * Shows import decisions, audit events and confirmed imports.
 * The one thing a reader must not break: once someone chooses a list, that choice takes precedence over the counts.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { auditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.atoms"
import { importDecisions } from "@inventory/catalog-web/Activity/ImportDecisions.atoms"
import { confirmedImportCount, pastImportCount } from "@inventory/catalog-web/Activity/PastImports.atoms"
import { failureOf } from "@inventory/client/SayError.rules"
import { PageHeader, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { location } from "@inventory/ui/Route.atoms"
import { navigate } from "@inventory/ui/Route.browser"
import { Views } from "@inventory/ui/Views.component"
import { Button } from "@inventory/ui/components/button"

import { ActivityList, ActivityListFailed } from "./ActivityList.component.tsx"
import { ActivityView } from "./values/ActivityView.value.ts"

/** One list as the page shows it: what was read, why it failed, whether it is being read again, and how to ask. */
type Shaped<A> = {
  readonly data: O.Option<A>
  readonly error: O.Option<unknown>
  readonly updating: boolean
  readonly refetch: () => void
}

/** Each list in the same shape, for the one error and skeleton of the page. */
const shapeOf: {
  (refetch: () => void): <A>(read: AsyncResult.AsyncResult<A, unknown>) => Shaped<A>
  <A>(read: AsyncResult.AsyncResult<A, unknown>, refetch: () => void): Shaped<A>
} = dual(2, <A,>(read: AsyncResult.AsyncResult<A, unknown>, refetch: () => void): Shaped<A> => ({
  data: AsyncResult.value(read),
  error: AsyncResult.isFailure(read) && !read.waiting ? failureOf(read.cause) : O.none(),
  updating: read.waiting,
  refetch
}))

/**
 * The list the page opens on until the person chooses: the one that has something in it, since an empty
 * "Decisions" beside nine events reads as "nothing has happened here".
 */
const openingView = ({
  changes,
  events
}: {
  readonly changes: Shaped<ReadonlyArray<unknown>>
  readonly events: Shaped<ReadonlyArray<unknown>>
}): ActivityView =>
  O.exists(changes.data, A.isReadonlyArrayEmpty) && O.exists(events.data, A.isReadonlyArrayNonEmpty)
    ? "Events"
    : "Decisions"

/**
 * Who decided what: the shell over three lists. "Decisions" is the catalog screens' list of every value an import
 * wrote that differs from the file (`@inventory/catalog-web/Activity/ImportDecisions.component`). "Events" is the audit trail (the access screens' list, `@inventory/access-web/AuditEvents/AuditEvents.component`).
 * "Imports" lists every confirmed import, a clean file's too, each a link back to its result.
 *
 * @category constructors
 */
export function ActivityPage() {
  const { path, params } = useAtomValue(location)
  const chosen = O.filter(O.fromNullOr(params.get("view")), ActivityView.is)
  const setView = (view: ActivityView) => {
    const next = new URLSearchParams(params)
    next.set("view", view)
    navigate(`${path}?${next.toString()}`, { replace: false })
  }
  const changesRead = useAtomValue(importDecisions)
  const askChangesAgain = useAtomRefresh(importDecisions)
  const count: Atom.Atom<
    AsyncResult.AsyncResult<number, Atom.Failure<typeof confirmedImportCount> | Atom.Failure<typeof pastImportCount>>
  > = O.exists(chosen, ActivityView.is.Imports) ? confirmedImportCount : pastImportCount
  const pastRead = useAtomValue(count)
  const askPastAgain = useAtomRefresh(count)
  const changes = shapeOf(changesRead, askChangesAgain)
  const eventsRead = useAtomValue(auditEvents)
  const askEventsAgain = useAtomRefresh(auditEvents)
  const events = shapeOf(eventsRead, askEventsAgain)
  const past = shapeOf(pastRead, askPastAgain)
  const screenOf = (selected: ActivityView) => ({
    view: selected,
    shown: ActivityView.match(selected, { Decisions: () => changes, Events: () => events, Imports: () => past })
  })
  const { view, shown } = O.match(chosen, {
    onNone: () => screenOf(openingView({ changes, events })),
    onSome: screenOf
  })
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
          {O.match(past.data, { onNone: () => "Imports", onSome: (total) => `Imports ${total}` })}
        </Button>
      </Views>
      {O.match(shown.error, {
        onSome: (failed) => <ActivityListFailed failed={failed} refetch={shown.refetch} />,
        onNone: () => (
          <ActivityList view={view} pastRead={O.isSome(past.data)} loading={loading} updating={events.updating} />
        )
      })}
    </div>
  )
}
