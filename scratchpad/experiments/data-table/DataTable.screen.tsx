/**
 * The screen: a derived table over the rows the scratch query reads, in today's frame (the search, Reset, the quick
 * filters with their counts, the Sort and Filter menus, View, and a sort menu on each heading; on a phone, today's
 * cards), a totals row held at the foot (the row count under the first column, a calculation's menu under each) and a
 * coverage line under the headings switched on from View (on a phone the totals as one block after the cards), the rows
 * grouped from the Group menu or a heading's "Group by" (a row for each group that opens and closes, its count and its
 * subtotals; on a phone a heading above its cards), a strip
 * of today's slider and calendar filters, the count of the rows the query leaves in the header, what
 * could not be typed, a "Today's" tab with today's own table for comparison, and an "Every type" tab with one column
 * of each data type. The table itself is the package's `HeldTable`; this screen keeps the harness around it.
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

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

import { HarnessRole, harnessRole, itemsMeddle, sampleRows, selectedSample, shownRows } from "./DataTable.atoms.ts"
import { leftOut, sampleFileNames } from "./DataTable.data.tsx"
import { everyTypeBinding, itemsBinding } from "./DerivedTables.bindings.tsx"
import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
import { theirValue } from "@inventory/data-table/CellEditor.rules"
import { harnessWords } from "@inventory/data-table/EditWords.data"
import { HeldTable } from "@inventory/data-table/HeldTable.component"
import type { HeldTableBinding } from "@inventory/data-table/HeldTable.rules"
import { countSentence, itemsNoun } from "@inventory/data-table/QueryWords.rules"
import { LeftOutNote } from "@inventory/data-table/LeftOutNote.component"
import { UntypedNote } from "@inventory/data-table/UntypedNote.component"
import { TableTab, shownTab } from "./reference/TodaysTable.atoms.ts"
import { TodaysMenus } from "./reference/TodaysMenus.component.tsx"
import { TodaysTable } from "./reference/TodaysTable.component.tsx"
import { ThemeToggle } from "./reference/ThemeToggle.component.tsx"
import { ItemSample } from "./source/ScratchItems.query.ts"

// The harness's hands on editing: who it plays, and a save or a removal by someone else on the cell the last editor
// opened on, to reach a conflict, a refused undo and a gone item. Pressing one keeps focus where it is, so an editor
// left open stays open.
const HarnessEditing = <Row,>(props: { readonly kit: Atom.Atom<CellEditKit<Row>> }) => {
  const role = useAtomValue(harnessRole)
  const setRole = useAtomSet(harnessRole)
  const kit = useAtomValue(props.kit)
  const lastCell = useAtomValue(kit.lastCell)
  const meddle = AsyncResult.value(useAtomValue(itemsMeddle))
  const theirs = O.flatMap(lastCell, (cell) =>
    O.flatMap(
      O.all({ stored: kit.storedOf(cell), column: kit.columnOf(cell.property) }),
      ({ stored, column }) => O.map(theirValue(stored, column.property.definition.options), (after) => ({ cell, after }))
    )
  )
  const keepFocus = (event: React.MouseEvent) => event.preventDefault()
  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label={harnessWords.role}>
        {A.map(HarnessRole.literals, (option) => (
          <Button
            key={option}
            aria-pressed={role === option}
            variant="ghost"
            size="sm"
            onMouseDown={keepFocus}
            onClick={() => setRole(option)}
          >
            {HarnessRole.match(option, { Editor: () => harnessWords.editor, Viewer: () => harnessWords.viewer })}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={harnessWords.meddle}>
        <Button
          variant="ghost"
          size="sm"
          disabled={O.isNone(theirs) || O.isNone(meddle)}
          onMouseDown={keepFocus}
          onClick={() =>
            O.map(O.all({ theirs, meddle }), ({ theirs: { cell, after }, meddle: hands }) =>
              Effect.runFork(hands.saveAsSomeoneElse(cell, after).pipe(Effect.ignore))
            )
          }
        >
          {harnessWords.saveAsSomeoneElse}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={O.isNone(lastCell) || O.isNone(meddle)}
          onMouseDown={keepFocus}
          onClick={() =>
            O.map(O.all({ cell: lastCell, meddle }), ({ cell, meddle: hands }) =>
              Effect.runFork(hands.remove(cell.row).pipe(Effect.ignore))
            )
          }
        >
          {harnessWords.remove}
        </Button>
      </div>
    </>
  )
}

const tabWords = {
  [TableTab.Enum.Derived]: "Derived",
  [TableTab.Enum.Todays]: "Today's",
  [TableTab.Enum.EveryType]: "Every type"
} as const

// The line under the title: the rows the shown table holds and shows, in its own noun.
const CountLine = <Row,>(props: { readonly binding: HeldTableBinding<Row>; readonly failed: string }) =>
  AsyncResult.match(useAtomValue(props.binding.shown), {
    onInitial: () => <PageHeaderLine loading />,
    onFailure: () => <PageHeaderLine>{props.failed}</PageHeaderLine>,
    onSuccess: ({ value }) => <PageHeaderLine>{countSentence(value, props.binding.words.noun)}</PageHeaderLine>
  })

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
                  <PageHeaderLine>{countSentence({ matching: value.length, held: value.length }, itemsNoun)}</PageHeaderLine>
                )
              }),
            EveryType: () =>
              Result.match(everyTypeBinding, {
                onFailure: () => itemsLine,
                onSuccess: (binding) => <CountLine binding={binding} failed="Every type" />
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
              <Button key={option} aria-pressed={tab === option} variant="ghost" size="sm" onClick={() => setTab(option)}>
                {tabWords[option]}
              </Button>
            ))}
          </div>
          {TableTab.is.Derived(tab)
            ? Result.match(itemsBinding, {
                onFailure: () => null,
                onSuccess: (binding) =>
                  O.match(binding.edit, { onNone: () => null, onSome: (kit) => <HarnessEditing kit={kit} /> })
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
              onFailure: (failure) => failure._tag === "Untyped"
                ? <UntypedNote fields={failure.fields} />
                : <p role="alert">Could not read the table definition.</p>,
              onSuccess: (binding) => (
                <HeldTable
                  key={binding.id}
                  binding={binding}
                  failed={<p role="alert">Could not read the rows of every type.</p>}
                />
              )
            }),
          Derived: () =>
            Result.match(itemsBinding, {
              // The row could not be typed: the refusal, never a guess at a table.
              onFailure: (failure) => failure._tag === "Untyped"
                ? <UntypedNote fields={failure.fields} />
                : <p role="alert">Could not read the table definition.</p>,
              onSuccess: (binding) => (
                <HeldTable
                  key={binding.id}
                  binding={binding}
                  failed={readFailed}
                  after={<LeftOutNote fields={leftOut} />}
                />
              )
            })
        })}
      </div>
    </main>
  )
}
