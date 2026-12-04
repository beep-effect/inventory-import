/**
 * The screen: the derived items table over the rows the scratch query reads, under the table's query (search, filter
 * chips, sort), with the count of the rows it leaves and what could not be typed.
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"

import { sampleRows, selectedSample, shownRows, tableQuery } from "./DataTable.atoms.ts"
import { itemsTable, leftOut, sampleFileNames, skeletonColumns } from "./DataTable.data.ts"
import { formatWhole } from "./primitives/CellFormat.rules.ts"
import { MenuHead } from "./primitives/HeaderMenu.component.tsx"
import { NoMatch } from "./primitives/NoMatch.component.tsx"
import * as Table from "./primitives/Table.component.tsx"
import { CountLine, RefusalNote, Toolbar } from "./primitives/Toolbar.component.tsx"
import { LeftOutNote, UntypedNote } from "./primitives/UntypedNote.component.tsx"
import { ItemSample } from "./source/ScratchItems.query.ts"
import { QueryRefused } from "./table/QueryRefused.ts"

const isRefused = S.is(QueryRefused)

export const DataTableScreen = () => {
  const sample = useAtomValue(selectedSample)
  const setSample = useAtomSet(selectedSample)
  const rows = useAtomValue(sampleRows)
  const shown = useAtomValue(shownRows)
  const query = useAtomValue(tableQuery)
  const fileName = sampleFileNames[sample]
  const filtered = O.isSome(query.where) || Str.isNonEmpty(Str.trim(query.search))
  const readFailed = (
    <p role="alert">
      Could not read the rows of {fileName}. Reload the page; if it happens again, run the experiment's tests.
    </p>
  )
  return (
    <main className="flex min-w-0 flex-col pb-8">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Data table</PageHeaderTitle>
          {AsyncResult.match(rows, {
            onInitial: () => <PageHeaderLine loading />,
            onFailure: () => <PageHeaderLine>{fileName}</PageHeaderLine>,
            onSuccess: ({ value }) => (
              <PageHeaderLine>
                {fileName} · <span className="tabular-nums">{formatWhole(value.length)} rows</span>
              </PageHeaderLine>
            )
          })}
        </PageHeaderContent>
      </PageHeader>
      {/* The page header's own inline padding, so the switch and the table line up under the title. */}
      <div className="flex min-w-0 flex-col gap-4 px-4 sm:px-9">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sample file">
          {A.map(ItemSample.literals, (option) => (
            <Button
              key={option}
              aria-pressed={sample === option}
              variant="ghost"
              size="sm"
              onClick={() => setSample(option)}
            >
              {sampleFileNames[option]}
            </Button>
          ))}
        </div>
        {Result.match(itemsTable, {
          // The row could not be typed: the refusal, never a guess at a table.
          onFailure: (fields) => <UntypedNote fields={fields} />,
          onSuccess: (table) => {
            const head = (column: (typeof table.columns)[number]) => <MenuHead column={column} query={tableQuery} />
            return (
              <div className="flex min-w-0 flex-col gap-3">
                <Toolbar table={table} query={tableQuery} />
                {AsyncResult.matchWithError(shown, {
                  onInitial: () => <TableSkeleton caption="Items" columns={skeletonColumns} />,
                  onError: (error) =>
                    // A refused query is said, and the table shows every row as if no filter were set: never the
                    // rows of a filter that did not run.
                    isRefused(error) ? (
                      <>
                        <RefusalNote reasons={error.reasons} table={table} />
                        {AsyncResult.match(rows, {
                          onInitial: () => <TableSkeleton caption="Items" columns={skeletonColumns} />,
                          onFailure: () => readFailed,
                          onSuccess: ({ value }) => (
                            <Table.Root label="Items">
                              <CountLine matching={value.length} held={value.length} filtered={false} />
                              <Table.Grid table={table} rows={value} head={head} />
                            </Table.Root>
                          )
                        })}
                      </>
                    ) : (
                      readFailed
                    ),
                  onDefect: () => readFailed,
                  onSuccess: ({ value }) =>
                    value.held === 0 ? (
                      <p role="status">{fileName} has no Ready rows. Choose the other sample file.</p>
                    ) : (
                      <Table.Root label="Items">
                        <CountLine matching={value.matching} held={value.held} filtered={filtered} />
                        <Table.Grid
                          table={table}
                          rows={value.rows}
                          head={head}
                          noMatch={
                            <NoMatch
                              colSpan={table.columns.length}
                              search={query.search}
                              filtered={O.isSome(query.where)}
                              query={tableQuery}
                            />
                          }
                        />
                        <LeftOutNote fields={leftOut} />
                      </Table.Root>
                    )
                })}
              </div>
            )
          }
        })}
      </div>
    </main>
  )
}
