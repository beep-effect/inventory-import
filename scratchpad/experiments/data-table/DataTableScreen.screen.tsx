/**
 * The screen: a derived table over the rows the scratch query reads, in today's frame (the search, Reset, the quick
 * filters with their counts, the Sort and Filter menus, View, and a sort menu on each heading; on a phone, today's
 * cards), a totals row held at the foot (the row count under the first column, a calculation's menu under each) and a
 * coverage line under the headings switched on from View (on a phone the totals as one block after the cards), the rows
 * grouped from the Group menu or a heading's "Group by" (a row for each group that opens and closes, its count and its
 * subtotals; on a phone a heading above its cards), a strip
 * of today's slider and calendar filters, the count of the rows the query leaves in the header, what
 * could not be typed, a "Today's" tab with today's own table for comparison, and an "Every type" tab with one column
 * of each data type.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { skeletonColumns } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"

import { sampleRows, selectedSample, shownRows } from "./DataTable.atoms.ts"
import { leftOut, sampleFileNames } from "./DataTable.data.tsx"
import { DataTableResult, DataTableResultCount, DataTableResultHarness } from "./DataTableResult.component.tsx"
import { tabWords } from "./DataTableTab.data.ts"
import { everyTypeBinding, itemsBinding } from "./DerivedTables.bindings.tsx"
import { countSentence, itemsNoun } from "./primitives/QueryWords.rules.ts"
import { UntypedNote, UntypedNoteLeftOut } from "./primitives/UntypedNote.component.tsx"
import { ThemeToggle } from "./reference/ThemeToggle.component.tsx"
import { TodaysMenus } from "./reference/TodaysMenus.component.tsx"
import { TableTab, shownTab } from "./reference/TodaysTable.atoms.ts"
import { TodaysTable } from "./reference/TodaysTable.component.tsx"
import { ItemSample } from "./source/ScratchItems.query.ts"
import { BuildFailure } from "./table/Table.ts"

export const DataTableScreen = () => {
  const sample = useAtomValue(selectedSample)
  const setSample = useAtomSet(selectedSample)
  const tab = useAtomValue(shownTab)
  const setTab = useAtomSet(shownTab)
  const shown = useAtomValue(shownRows)
  const todays = useAtomValue(sampleRows)
  const fileName = sampleFileNames[sample]
  const itemsLine = AsyncResult.match(shown, {
    onInitial: () => <PageHeaderLine loading />,
    onFailure: () => <PageHeaderLine>{fileName}</PageHeaderLine>,
    onSuccess: ({ value }) => <PageHeaderLine>{countSentence(value, itemsNoun)}</PageHeaderLine>
  })
  const readFailed = (
    <p role="alert">
      Could not read the rows of {fileName}. Reload the page; if it happens again, run the experiment's tests.
    </p>
  )
  return (
    // Today's shell: the page as high as the window, so the table scrolls inside its frame under its heading row.
    <main className="flex h-svh min-w-0 flex-col overflow-hidden">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Data table</PageHeaderTitle>
          {TableTab.match(tab, {
            Derived: () => itemsLine,
            // Today's table keeps its own filters, which the page cannot read: the line counts the rows it holds, never
            // the Derived tab's query.
            Todays: () =>
              AsyncResult.match(todays, {
                onInitial: () => <PageHeaderLine loading />,
                onFailure: () => <PageHeaderLine>{fileName}</PageHeaderLine>,
                onSuccess: ({ value }) => (
                  <PageHeaderLine>
                    {countSentence({ matching: value.length, held: value.length }, itemsNoun)}
                  </PageHeaderLine>
                )
              }),
            EveryType: () =>
              Result.match(everyTypeBinding, {
                onFailure: () => itemsLine,
                onSuccess: (binding) => <DataTableResultCount binding={binding} failed="Every type" />
              })
          })}
        </PageHeaderContent>
        {/* Today's theme switch, as the app's shell draws it: light by default, dark by choice. */}
        <PageHeaderActions>
          <ThemeToggle />
        </PageHeaderActions>
      </PageHeader>
      {/* The page header's own inline padding, so the switches and the table line up under the title. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 px-4 pb-3 sm:px-9">
        <div className="flex flex-wrap gap-6">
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
          <div className="flex flex-wrap gap-2" role="group" aria-label="Table">
            {A.map(TableTab.literals, (option) => (
              <Button
                key={option}
                aria-pressed={tab === option}
                variant="ghost"
                size="sm"
                onClick={() => setTab(option)}
              >
                {tabWords[option]}
              </Button>
            ))}
          </div>
          {TableTab.is.Derived(tab)
            ? Result.match(itemsBinding, {
                onFailure: () => null,
                onSuccess: (binding) =>
                  O.match(binding.edit, { onNone: () => null, onSome: (kit) => <DataTableResultHarness kit={kit} /> })
              })
            : null}
        </div>
        {TableTab.match(tab, {
          // As the Items page: its skeleton while the rows load and the failure said, never an empty table for either.
          Todays: () =>
            AsyncResult.match(todays, {
              onInitial: () => (
                <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
                  <TableSkeleton caption="Items, today's table" columns={skeletonColumns} />
                </div>
              ),
              onFailure: () => readFailed,
              onSuccess: () => (
                <div className="-mx-4 flex min-h-0 flex-1 flex-col gap-3 sm:-mx-9">
                  <TodaysMenus />
                  <TodaysTable />
                </div>
              )
            }),
          // Each table keyed by its binding: switching tabs makes every menu's state again over that table's query.
          EveryType: () =>
            Result.match(everyTypeBinding, {
              onFailure: (failure) =>
                BuildFailure.$is("Untyped")(failure) ? (
                  <UntypedNote fields={failure.fields} />
                ) : (
                  <p role="alert">Could not read the table definition.</p>
                ),
              onSuccess: (binding) => (
                <DataTableResult
                  key={binding.id}
                  binding={binding}
                  failed={<p role="alert">Could not read the rows of every type.</p>}
                />
              )
            }),
          Derived: () =>
            Result.match(itemsBinding, {
              // The row could not be typed: the refusal, never a guess at a table.
              onFailure: (failure) =>
                BuildFailure.$is("Untyped")(failure) ? (
                  <UntypedNote fields={failure.fields} />
                ) : (
                  <p role="alert">Could not read the table definition.</p>
                ),
              onSuccess: (binding) => (
                <DataTableResult
                  key={binding.id}
                  binding={binding}
                  failed={readFailed}
                  after={<UntypedNoteLeftOut fields={leftOut} />}
                />
              )
            })
        })}
      </div>
    </main>
  )
}
