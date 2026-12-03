/**
 * This step shows what happened to each row and lets the person download the rows left out or take back
 * an import. Use the server's result for counts and keep the review's decisions when a take-back reopens it.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { toast } from "sonner"

import { perKey } from "@beep/browser/PerKey.runtime"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import type { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { RowOutcome, outcomeReasonOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { rowPlace } from "@inventory/catalog-domain/Review/Review.rules"
import { answerOf, registryOf } from "@inventory/client/Api.atoms"
import { apiNow, invalidate, press } from "@inventory/client/Api.runtime"
import { toastCause } from "@inventory/client/Toast.browser"
import { Code } from "@inventory/ui/Code.component"
import { when, whenShort } from "@inventory/ui/Dates.rules"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
import { saveCsv } from "@inventory/ui/SaveFile.browser"
import { Views } from "@inventory/ui/Views.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"
import type { RecordColumn } from "@inventory/ui/components/data-table/data-table-records"
import { RecordsTable } from "@inventory/ui/components/data-table/data-table-records"

import { catalogKeys } from "./Catalog.data.ts"
import { leftOverLines } from "./Draft/LeftOver.rules.ts"
import { importAddress } from "./Import/ImportAddress.rules.ts"
import { importViewOf } from "./Import/ImportView.atoms.ts"
import { importWords } from "./Import/ImportWords.data.ts"
import { notImportedColumn } from "./Import/ImportWords.rules.ts"
import { reopenImport, takeBackImport } from "./Import/Imports.atoms.ts"
import { ResultTableOutcome, ResultTableText } from "./Result/ResultTable.component.tsx"
import { followDraft, namingLeftOver, rowsLeftOver } from "./ReviewDraft.atoms.ts"

/** The rows the result shows: all of them, or those of one outcome. */
const Filter = LiteralKit(["all", ...OutcomeKind.literals]).annotate({
  description: "The rows the result shows: all, or those of one outcome"
})
type Filter = typeof Filter.Type

const columns: ReadonlyArray<RecordColumn<RowOutcome>> = [
  {
    id: "name",
    label: "Name",
    width: 300,
    cell: (row) => <ResultTableText value={row.name} />,
    sort: (row) => row.name
  },
  {
    id: "status",
    label: "Status",
    width: 140,
    cell: (row) => <ResultTableOutcome outcome={row.outcome} />,
    sort: (row) => row.outcome
  },
  {
    id: "reason",
    label: "Reason",
    blank: (row) => O.match(outcomeReasonOf(row), { onNone: () => true, onSome: Str.isEmpty }),
    // Why, for a row that was already there or not imported; and who left it out, when someone did.
    cell: (row) => {
      const reason = O.match(outcomeReasonOf(row), { onNone: () => null, onSome: (said) => said })
      return RowOutcome.guards.notImported(row)
        ? DecidedBy.match(row.decidedBy, {
            person: (person) =>
              `${englishFailure(row.reason)} (${O.match(person.name, { onNone: () => importWords.notRecorded, onSome: (name) => name })})`,
            nobody: () => reason
          })
        : reason
    }
  },
  {
    id: "sku",
    label: "SKU",
    width: 190,
    cell: (row) => (
      <Code>
        <ResultTableText value={row.sku} />
      </Code>
    ),
    title: (row) => row.sku,
    sort: (row) => row.sku
  },
  {
    id: "row",
    label: "Row",
    width: 80,
    align: "right",
    // One of several items on its row says which ("8 · 2"); a row that is one item shows its number alone.
    cell: (row) => rowPlace({ rowNumber: row.rowNumber, label: O.map(row.part, String) }),
    sort: (row) =>
      O.match(row.part, { onNone: () => row.rowNumber * 1000, onSome: (part) => row.rowNumber * 1000 + part })
  }
]

const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`

/** An item someone changed, in words: its SKU and name, who changed it and when. */
function Changed(props: { readonly item: ChangedItem }) {
  // Read where the line is drawn: the take-back dialog's lines are drawn when it opens, which may be long after the page.
  const registry = useAtomValue(registryOf)
  return (
    <>
      <Code>{props.item.sku}</Code> {props.item.name}
      {O.match(props.item.changedBy, { onNone: () => ", changed since", onSome: (who) => `, changed by ${who}` })}
      {/* The moment is said when it was stored. */}
      {O.match(props.item.changedAt, { onNone: () => "", onSome: (at) => ` on ${whenShort(at, apiNow(registry))}` })}
    </>
  )
}

/** The items named one after another, and how many more there are than the list shows. */
function ChangedList(props: { readonly items: ReadonlyArray<ChangedItem>; readonly count: number }) {
  return (
    <ul className="mt-1 flex flex-col gap-0.5">
      {A.map(props.items, (item) => (
        <li key={item.sku}>
          <Changed item={item} />
        </li>
      ))}
      {props.count > props.items.length ? <li>and {props.count - props.items.length} more</li> : null}
    </ul>
  )
}

/** One line of the import's history, from what its confirms and take-backs stored. */
const eventLine = (now: DateTime.Utc): ((event: ImportEvent) => string) =>
  ImportEvent.match({
    Confirmed: (event) =>
      `Imported ${items(event.created)}${event.updated === 0 ? "" : `, updated ${event.updated}`}, ${event.by}, ${whenShort(event.at, now)}`,
    TakenBack: (event) =>
      `Took back ${items(event.removed)}${event.restored === 0 ? "" : `, restored ${event.restored}`}${event.kept === 0 ? "" : `, kept ${event.kept}`}, ${event.by}, ${whenShort(event.at, now)}`
  })

/** The view the person chose on one import's result; none until they choose, and the step opens on its own. */
const chosenFilter = perKey((_id: ImportId) => Atom.make<O.Option<Filter>>(O.none()))

/**
 * Saves the rows not imported as a CSV with their reasons. The writer brings the CSV reader with it, so it is its own
 * chunk, fetched at the press as the reader is at the upload: the page never carries it. A failure is said in a toast.
 */
const saveNotImported = Atom.fn(
  (input: {
    readonly fileName: string
    readonly table: StagedTable
    readonly rows: ReadonlyArray<{
      readonly rowNumber: number
      readonly label: O.Option<string>
      readonly reason: string
    }>
  }) =>
    Effect.promise(() => import("@inventory/catalog-domain/Review/NotImported.rules")).pipe(
      Effect.flatMap((rules) => Effect.sync(() => saveCsv(input.fileName, rules.notImportedCsv(input)))),
      Effect.catchCause((cause) => Effect.sync(() => toastCause(cause, { lead: O.some("The file was not saved.") })))
    )
)

/** The view the result opens on until the person picks one: what was taken back, else what was left out, else all. */
const filterOf = (input: {
  readonly view: ImportView
  readonly result: ImportResult
  readonly chosen: O.Option<Filter>
}): Filter =>
  O.match(input.chosen, {
    onSome: (chosen) => chosen,
    onNone: () =>
      ImportStatus.is.takenBack(input.view.status)
        ? Filter.Enum.takenBack
        : input.result.notImported > 0
          ? Filter.Enum.notImported
          : Filter.Enum.all
  })

/**
 * One import as the server last answered it, not the read itself: the read is a new object when it starts asking
 * again and another when it has answered (every return to the tab asks again), and the rows would be filtered, and
 * the table worked out, for each. From the answer they are worked out once per answer.
 */
const viewAnswer = perKey((id: ImportId) => answerOf(importViewOf(id)))

/** The rows the view on screen shows: the same rows while the result and the view are the same, so the table keeps its state. */
export const shownRows = perKey((id: ImportId) =>
  Atom.readable((get): ImportResult["rows"] =>
    O.match(
      O.flatMap(get(viewAnswer(id)), (view) => O.map(view.result, (result) => ({ view, result }))),
      {
        onNone: A.empty,
        onSome: ({ view, result }) => {
          const filter = filterOf({ view, result, chosen: get(chosenFilter(id)) })
          return A.filter(result.rows, (row) => Filter.is.all(filter) || row.outcome === filter)
        }
      }
    )
  )
)

/**
 * What the import did, row by row: imported, updated, already there, not imported with the reason, or taken back. The rows
 * that were not imported can be downloaded with their reasons. While its items are as it created them, the import
 * can be taken back: the confirm says what it will remove and keep, and once every item has changed the screen says
 * it can no longer be done. After a take-back the review comes back with every decision, so nothing is done twice.
 */
export function ResultStep(props: {
  readonly view: ImportView
  readonly result: ImportResult
  readonly table: StagedTable
  readonly canImport: boolean
}) {
  const { view, result, table } = props
  const [chosen, choose] = useAtom(chosenFilter(view.id))
  const filter = filterOf({ view, result, chosen })
  const setFilter = (next: Filter) => choose(O.some(next))
  const registry = useAtomValue(registryOf)
  const now = apiNow(registry)
  const showEvent = eventLine(now)
  const reopening = useAtomValue(reopenImport).waiting
  const reopen = () =>
    press({
      registry,
      write: reopenImport,
      value: view.id,
      ended: (exit) =>
        Exit.match(exit, {
          onSuccess: (reopened) => navigate(importAddress(reopened.id, "review"), { replace: false }),
          onFailure: (cause) => toastCause(cause, { lead: O.none() })
        })
    })
  const saveNow = useAtomSet(saveNotImported)
  const takingBack = useAtomValue(takeBackImport).waiting
  const takeBack = () =>
    press({
      registry,
      write: takeBackImport,
      value: view,
      ended: (exit) =>
        Exit.match(exit, {
          onFailure: (cause) => {
            toastCause(cause, { lead: O.none() })
            invalidate(catalogKeys.import(view.id))
          },
          onSuccess: (done) => {
            const last = O.filter(A.last(done.history), ImportEvent.guards.TakenBack)
            toast.success(
              O.match(last, {
                // The event's numbers are the whole take-back's, over every confirm it undid.
                onSome: (event) =>
                  `Took back ${items(event.removed)} from ${done.fileName}${event.restored === 0 ? "" : `, restored ${event.restored}`}${event.kept === 0 ? "" : `, kept ${event.kept}`}`,
                onNone: () => `${done.fileName} has nothing left to take back`
              })
            )
            setFilter("takenBack")
          }
        })
    })
  const shown = useAtomValue(shownRows(view.id))
  const views: ReadonlyArray<readonly [Filter, string, number]> = [
    ...(result.takenBack > 0 || filter === "takenBack"
      ? [["takenBack", importWords.takenBack, result.takenBack] as const]
      : []),
    ["notImported", importWords.notImported, result.notImported],
    ["created", importWords.created, result.created],
    // Rows that replaced a stored item, as the person chose in the review: shown only when there are any.
    ...(result.updated > 0 || filter === "updated" ? [["updated", importWords.updated, result.updated] as const] : []),
    ["already", importWords.already, result.already],
    ["all", importWords.all, result.rows.length]
  ]

  // The draft is followed here too: rows this browser kept, waiting, for an import somebody else then confirmed are
  // found by it, named below, and let go when this screen leaves.
  useAtomMount(followDraft(view.id))
  useAtomMount(namingLeftOver(view.id))
  const leftOver = useAtomValue(rowsLeftOver(view.id))

  const { removable, restorable, changed, changedCount, kept, keptCount, confirms } = view.takeBack
  const takenBack = ImportStatus.is.takenBack(view.status)
  const lastTakeBack = A.findLast(view.history, ImportEvent.guards.TakenBack)
  // A take-back is possible while a confirm is in force and one of its items is as it created or replaced it.
  const canTakeBack =
    props.canImport && !takenBack && A.isReadonlyArrayNonEmpty(confirms) && (removable > 0 || restorable > 0)
  const noLonger =
    !takenBack && A.isReadonlyArrayNonEmpty(confirms) && removable === 0 && restorable === 0 && changedCount > 0
  // What a take-back does now: removes the items the import created and puts back the ones it replaced.
  const undoes = A.join(
    [
      ...(removable === 0 ? [] : [`removes the ${items(removable)} that ${view.fileName} created`]),
      ...(restorable === 0
        ? []
        : [`puts back the ${items(restorable)} it replaced as ${restorable === 1 ? "it was" : "they were"} before`])
    ],
    " and "
  )
  const putsBack = O.map(
    O.liftPredicate((replaced: number) => !takenBack && replaced > 0)(result.updated),
    (replaced) =>
      `A take-back puts back the ${items(replaced)} this import replaced as ${replaced === 1 ? "it was" : "they were"} before, unless changed since.`
  )
  const omitted = [
    ...O.match(putsBack, { onNone: A.empty, onSome: (line) => [line] }),
    ...A.map(view.unusedColumns, notImportedColumn)
  ]

  const downloadButton =
    result.notImported === 0 ? null : (
      <Button
        variant="outline"
        onClick={() =>
          saveNow({
            fileName: `not-imported-${Str.replace(/\.[^.]+$/, "")(view.fileName)}.csv`,
            table,
            rows: A.flatMap(result.rows, (row) =>
              RowOutcome.guards.notImported(row)
                ? [
                    {
                      rowNumber: row.rowNumber,
                      label: O.map(row.part, String),
                      reason: englishFailure(row.reason)
                    }
                  ]
                : []
            )
          })
        }
      >
        Download {result.notImported} not imported
      </Button>
    )

  const takeBackButton = canTakeBack ? (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={takingBack}>
          {takingBack ? "Taking back" : "Take back this import"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Take back this import?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-2">
              <p>
                This {undoes}.
                {changedCount === 0
                  ? null
                  : ` It keeps the ${changedCount === 1 ? "item" : `${changedCount} items`} someone changed since:`}
              </p>
              {changedCount === 0 ? null : <ChangedList items={changed} count={changedCount} />}
              <p>Your decisions in the review are kept, so you can review the file again and confirm it.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep the items</AlertDialogCancel>
          <AlertDialogAction onClick={() => takeBack()}>
            {restorable === 0 ? `Take back ${items(removable)}` : "Take back this import"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ) : null

  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{takenBack ? `Took back ${view.fileName}` : `Imported ${view.fileName}`}</PageHeaderTitle>
          <PageHeaderLine>
            {O.match(
              O.filter(lastTakeBack, () => takenBack),
              {
                onSome: (lastTakeBack) =>
                  `${lastTakeBack.by} · ${when(lastTakeBack.at)} · removed ${items(lastTakeBack.removed)}${lastTakeBack.restored > 0 ? ` · restored ${lastTakeBack.restored}` : ""}`,
                onNone: () =>
                  `${result.importedBy} · ${when(result.importedAt)}${result.fixed.cells === 0 ? "" : ` · ${result.fixed.cells} values fixed for you in ${result.fixed.rows} ${result.fixed.rows === 1 ? "row" : "rows"}`}`
              }
            )}
          </PageHeaderLine>
        </PageHeaderContent>
        <PageHeaderActions>
          {takenBack ? (
            <>
              <Button variant="outline" onClick={() => navigate("/items", { replace: false })}>
                View items
              </Button>
              {props.canImport ? (
                <Button disabled={reopening} onClick={() => reopen()}>
                  {reopening ? "Opening the review" : "Review again"}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              {downloadButton}
              {result.notImported === 0 || !props.canImport ? null : (
                <Button variant="outline" disabled={reopening} onClick={() => reopen()}>
                  {reopening ? "Opening the review" : `Fix ${result.notImported} not imported`}
                </Button>
              )}
              {takeBackButton}
              <Button onClick={() => navigate("/items", { replace: false })}>View items</Button>
            </>
          )}
        </PageHeaderActions>
      </PageHeader>
      {O.match(O.map(leftOver, leftOverLines), {
        onNone: () => null,
        onSome: (lines) => (
          <div className="px-4 pb-3 sm:px-9">
            <Alert role="alert">
              <AlertTitle>
                {lines.length === 1
                  ? "1 decision of yours was not part of this import"
                  : `${lines.length} decisions of yours were not part of this import`}
              </AlertTitle>
              <AlertDescription>
                <p>
                  The import was confirmed before {lines.length === 1 ? "it was" : "they were"} saved, so the rows were
                  imported as the review stood without {lines.length === 1 ? "it" : "them"}:
                </p>
                <ul className="list-disc pl-4">
                  {A.map(lines, (line) => (
                    <li key={line.id}>
                      {line.row}: you {line.decided}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          </div>
        )
      })}
      {changedCount > 0 && !takenBack ? (
        <div className="px-4 pb-3 sm:px-9">
          <Alert>
            <AlertTitle>
              {noLonger
                ? "This import can no longer be taken back"
                : `${changedCount === 1 ? "One item" : `${changedCount} items`} changed after this import`}
            </AlertTitle>
            <AlertDescription>
              <p>
                {noLonger
                  ? "Every item it created or replaced has been changed since:"
                  : `Taking it back ${undoes} and keeps ${changedCount === 1 ? "this one" : "these"}:`}
              </p>
              <ChangedList items={changed} count={changedCount} />
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      {takenBack && keptCount > 0 ? (
        <div className="px-4 pb-3 sm:px-9">
          <Alert>
            <AlertTitle>
              Kept {items(keptCount)} that {keptCount === 1 ? "was" : "were"} changed after the import
            </AlertTitle>
            <AlertDescription>
              <ChangedList items={kept} count={keptCount} />
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      {A.isReadonlyArrayEmpty(omitted) ? null : (
        <p className="px-4 pb-2 text-sm text-muted-foreground sm:px-9">{A.join(omitted, " · ")}</p>
      )}
      {view.history.length > 1 ? (
        <ol
          aria-label="History of this import"
          className="flex flex-wrap gap-x-4 gap-y-0.5 px-4 pb-2 text-sm text-muted-foreground sm:px-9"
        >
          {A.map(view.history, (event, index) => (
            <li key={`${event.batchId}:${event._tag}`} className="tabular-nums">
              {index === 0 ? "" : "Then: "}
              {showEvent(event)}
            </li>
          ))}
        </ol>
      ) : null}
      <Views label="Rows to show">
        {A.map(views, ([id, label, n]) => (
          <Button key={id} variant="ghost" size="sm" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label} {n}
          </Button>
        ))}
      </Views>
      <RecordsTable
        key={filter}
        caption={`What happened to each row of ${view.fileName}`}
        columns={columns}
        rows={shown}
        rowKey={(row) => rowId({ rowNumber: row.rowNumber, part: row.part })}
        empty={
          <>
            No rows here.{" "}
            <Button variant="link" size="sm" onClick={() => setFilter("all")}>
              Show all {result.rows.length}
            </Button>
          </>
        }
      />
    </div>
  )
}
