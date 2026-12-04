/** The screen: the derived items table over the rows the scratch query reads, and what could not be typed. */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Result from "effect/Result"

import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"

import { sampleRows, selectedSample } from "./DataTable.atoms.ts"
import { itemsTable, sampleFileNames, skeletonColumns, untypedWithStocking } from "./DataTable.data.ts"
import { formatWhole } from "./primitives/CellFormat.rules.ts"
import * as Table from "./primitives/Table.component.tsx"
import { UntypedNote } from "./primitives/UntypedNote.component.tsx"
import { ItemSample } from "./source/ScratchItems.query.ts"

export const DataTableScreen = () => {
  const sample = useAtomValue(selectedSample)
  const setSample = useAtomSet(selectedSample)
  const rows = useAtomValue(sampleRows)
  const fileName = sampleFileNames[sample]
  return (
    <main className="flex min-w-0 flex-col gap-4 p-8">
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
      <div className="flex flex-wrap gap-2" role="group" aria-label="Sample file">
        {A.map(ItemSample.literals, (option) => (
          <Button
            key={option}
            aria-pressed={sample === option}
            variant={sample === option ? "default" : "outline"}
            onClick={() => setSample(option)}
          >
            {sampleFileNames[option]}
          </Button>
        ))}
      </div>
      {Result.match(itemsTable, {
        // The row could not be typed: the refusal, never a guess at a table.
        onFailure: (fields) => <UntypedNote fields={fields} />,
        onSuccess: (table) =>
          AsyncResult.match(rows, {
            onInitial: () => <TableSkeleton caption="Items" columns={skeletonColumns} />,
            onFailure: () => (
              <p role="alert">
                Could not read the rows of {fileName}. Reload the page; if it happens again, run the experiment's
                tests.
              </p>
            ),
            onSuccess: ({ value }) =>
              A.isReadonlyArrayEmpty(value) ? (
                <p role="status">{fileName} has no Ready rows. Choose the other sample file.</p>
              ) : (
                <Table.Root label="Items">
                  <Table.Grid table={table} rows={value} />
                  <UntypedNote fields={untypedWithStocking} />
                </Table.Root>
              )
          })
      })}
    </main>
  )
}
