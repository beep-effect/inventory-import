/**
 * This step shows what happened to each row and lets the person download the rows left out or take back
 * an import. Use the server's result for counts and keep the review's decisions when a take-back reopens it.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { registryOf } from "@inventory/client/Api.atoms"
import { readerWording } from "@inventory/client/Reader.atoms"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { Views } from "@inventory/ui/Views.component"
import { Button } from "@inventory/ui/components/button"
import { RecordsTable } from "@inventory/ui/components/data-table/data-table-records"

import { ResultActions } from "./ResultActions.component.tsx"
import { ResultNotices } from "./ResultNotices.component.tsx"
import { ResultParts } from "./ResultParts.component.tsx"
import { chosenFilterOf, noTakeBack, shownRowsOf, takeBackAvailabilityOf } from "./ResultStep.atoms.ts"
import { filterOf, headerLineSentence, resultViews, takeBackOffered } from "./ResultStep.rules.ts"
import { reopenResult, takeBackResult } from "./ResultStep.runtime.ts"
import { columns } from "./ResultTable.data.ts"
import type { ResultFilter } from "./values/ResultFilter.value.ts"

/**
 * The stored import, its result and table, and whether the reader can change it.
 *
 * @category models
 */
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
 *
 * @category constructors
 */
export function ResultStep(props: ResultStepProps) {
  const { view, result } = props
  const takenBack = ImportStatus.is.TakenBack(view.status)
  // The stored preview still decides whether a take-back would affect any items.
  const offered = takeBackOffered({ view, canImport: props.canImport })
  const availability = useAtomValue(offered ? takeBackAvailabilityOf(view.id) : noTakeBack)
  const [chosen, choose] = useAtom(chosenFilterOf(view.id))
  const filter = filterOf({ view, result, chosen })
  const setFilter = (next: ResultFilter) => choose(O.some(next))
  const registry = useAtomValue(registryOf)
  const reader = useAtomValue(readerWording)
  const shown = useAtomValue(shownRowsOf(view.id))

  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{takenBack ? `Took back ${view.fileName}` : `Imported ${view.fileName}`}</PageHeaderTitle>
          <PageHeaderLine>{headerLineSentence({ view, result })}</PageHeaderLine>
        </PageHeaderContent>
        <ResultActions
          view={view}
          result={result}
          canImport={props.canImport}
          offered={offered}
          ready={availability === "Ready"}
          onReopen={() => reopenResult({ registry, view, reader })}
          onTakeBack={() => takeBackResult({ registry, view, reader, offered })}
        />
      </PageHeader>
      <ResultNotices view={view} result={result} offered={offered} availability={availability} />
      <Views label="Rows to show">
        {A.map(resultViews({ result, filter }), ([id, label, n]) => (
          <Button key={id} variant="ghost" size="sm" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label} {n}
          </Button>
        ))}
      </Views>
      <ResultParts result={result} fileName={view.fileName} />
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
