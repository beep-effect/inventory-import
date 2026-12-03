/**
 * This step shows what happened to each row and lets the person download the rows left out or take back
 * an import. Use the server's result for counts and keep the review's decisions when a take-back reopens it.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { toast } from "sonner"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow, invalidate, press } from "@inventory/client/Api.runtime"
import { toastCause } from "@inventory/client/Toast.browser"
import { when } from "@inventory/ui/Dates.rules"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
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
import { RecordsTable } from "@inventory/ui/components/data-table/data-table-records"

import { catalogKeys } from "../Catalog.data.ts"
import { leftOverLines } from "../Draft/LeftOver.rules.ts"
import { importAddress } from "../Import/ImportAddress.rules.ts"
import { importWords } from "../Import/ImportWords.data.ts"
import { notImportedColumn } from "../Import/ImportWords.rules.ts"
import { reopenImport, takeBackImport } from "../Import/Imports.atoms.ts"
import { followDraftOf, namingLeftOverOf, rowsLeftOverOf } from "../Review/ReviewDraft.atoms.ts"
import { ChangedList } from "./ChangedList.component.tsx"
import { chosenFilterOf, saveNotImported, shownRowsOf } from "./ResultStep.atoms.ts"
import { eventLine, filterOf, items } from "./ResultStep.rules.ts"
import { columns } from "./ResultTable.data.ts"
import type { ResultFilter } from "./values/ResultFilter.value.ts"

/** The stored import, its result and table, and whether the reader can change it. */
export type ResultStepProps = {
  readonly view: ImportView
  readonly result: ImportResult
  readonly table: StagedTable
  readonly canImport: boolean
}

/**
 * What the import did, row by row: imported, updated, already there, not imported with the reason, or taken back. The rows
 * that were not imported can be downloaded with their reasons. While its items are as it created them, the import
 * can be taken back: the confirm says what it will remove and keep, and once every item has changed the screen says
 * it can no longer be done. After a take-back the review comes back with every decision, so nothing is done twice.
 */
export function ResultStep(props: ResultStepProps) {
  const { view, result, table } = props
  const [chosen, choose] = useAtom(chosenFilterOf(view.id))
  const filter = filterOf({ view, result, chosen })
  const setFilter = (next: ResultFilter) => choose(O.some(next))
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
            setFilter("TakenBack")
          }
        })
    })
  const shown = useAtomValue(shownRowsOf(view.id))
  const views: ReadonlyArray<readonly [ResultFilter, string, number]> = [
    ...(result.takenBack > 0 || filter === "TakenBack"
      ? [["TakenBack", importWords.TakenBack, result.takenBack] as const]
      : []),
    ["NotImported", importWords.NotImported, result.notImported],
    ["Created", importWords.Created, result.created],
    // Rows that replaced a stored item, as the person chose in the review: shown only when there are any.
    ...(result.updated > 0 || filter === "Updated" ? [["Updated", importWords.Updated, result.updated] as const] : []),
    ["Already", importWords.Already, result.already],
    ["All", importWords.all, result.rows.length]
  ]

  // The draft is followed here too: rows this browser kept, waiting, for an import somebody else then confirmed are
  // found by it, named below, and let go when this screen leaves.
  useAtomMount(followDraftOf(view.id))
  useAtomMount(namingLeftOverOf(view.id))
  const leftOver = useAtomValue(rowsLeftOverOf(view.id))

  const { removable, restorable, changed, changedCount, kept, keptCount, confirms } = view.takeBack
  const takenBack = ImportStatus.is.TakenBack(view.status)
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
              RowOutcome.guards.NotImported(row)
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
                <ul className="list-disc ps-4">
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
            <Button variant="link" size="sm" onClick={() => setFilter("All")}>
              Show all {result.rows.length}
            </Button>
          </>
        }
      />
    </div>
  )
}
