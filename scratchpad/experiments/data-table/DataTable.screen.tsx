/**
 * The screen: the derived items table over the rows the scratch query reads, in today's frame (the search, Reset, the
 * Category and UoM quick filters with their counts, the Sort and Filter menus, View, and a sort menu on each heading),
 * a strip of today's slider and calendar filters, the count of the rows the
 * query leaves in the header, what could not be typed, and a "Today's" tab with today's own table for comparison.
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type * as React from "react"

import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"

import { facetsShown, sampleRows, selectedSample, shownRows, tableQuery } from "./DataTable.atoms.ts"
import {
  itemsAlwaysShown,
  itemsAround,
  itemsHeadings,
  itemsQuickFacets,
  itemsTable,
  leftOut,
  sampleFileNames,
  skeletonColumns
} from "./DataTable.data.tsx"
import { ItemsFilterMenu, ItemsRangeStrip, ItemsSortMenu } from "./DataTableMenus.component.tsx"
import { tableView } from "./DataTableView.atoms.ts"
import * as Cell from "./primitives/Cell.component.tsx"
import { alignsRight } from "./primitives/CellFormat.rules.ts"
import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableRow
} from "./primitives/DataTable.component.tsx"
import { DataTableColumnHeader } from "./primitives/DataTableColumnHeader.component.tsx"
import type { FacetOption } from "./primitives/DataTableFacetedFilter.component.tsx"
import { DataTableFacetedFilter } from "./primitives/DataTableFacetedFilter.component.tsx"
import { DataTableToolbar } from "./primitives/DataTableToolbar.component.tsx"
import { DataTableViewOptions } from "./primitives/DataTableViewOptions.component.tsx"
import { queryWords } from "./primitives/QueryWords.data.ts"
import { countSentence } from "./primitives/QueryWords.rules.ts"
import { RefusalNote } from "./primitives/RefusalNote.component.tsx"
import { SearchScope } from "./primitives/Search.atoms.ts"
import { TableSearch } from "./primitives/TableSearch.component.tsx"
import { LeftOutNote, UntypedNote } from "./primitives/UntypedNote.component.tsx"
import { TableTab, shownTab } from "./reference/TodaysTable.atoms.ts"
import { TodaysMenus } from "./reference/TodaysMenus.component.tsx"
import { TodaysTable } from "./reference/TodaysTable.component.tsx"
import type { ItemRow } from "./source/ItemsSource.service.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"
import { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import { Drawn } from "./table/Kit.ts"
import type { Metadata } from "./table/Metadata.ts"
import { clearAll, facetChosen, setFacet, setSearch, sortFirst } from "./table/QueryEdit.rules.ts"
import { QueryRefused } from "./table/QueryRefused.ts"
import type { ResolvedColumn } from "./table/Resolve.ts"
import { hideColumn, shownLayout, toggleColumn } from "./table/TableView.rules.ts"

const isRefused = S.is(QueryRefused)

// The key a quick filter's "Not set" entry is ticked by: no value a column holds is written this way.
const notSetKey = "\u0000not-set"

// The longest search the query holds (`SearchText`).
const maxSearch = 200

interface ItemsTableShape {
  readonly metadata: Metadata<ItemRow>
  readonly columns: ReadonlyArray<ResolvedColumn<ItemRow>>
}

const columnNamed = (table: ItemsTableShape, name: string): O.Option<ResolvedColumn<ItemRow>> =>
  A.findFirst(table.columns, (column) => column.property.name === name)

const wordsFor = (column: O.Option<ResolvedColumn<ItemRow>>, value: unknown): string =>
  O.getOrElse(
    O.flatMap(
      O.flatMap(column, (found) => found.words),
      (say) => say(value)
    ),
    () => String(value)
  )

// The search box, over the query's search.
const ItemsSearch = () => {
  const searched = useAtomValue(SearchScope.use())
  const narrow = useAtomValue(isNarrow)
  return (
    <TableSearch
      table={searched}
      placeholder={queryWords.searchItems}
      working={false}
      maxLength={maxSearch}
      shortcutHint={!narrow}
      className={narrow ? "w-auto min-w-0 flex-1" : "w-80"}
    />
  )
}

// One quick filter: the column's values with the rows each would show, and "Not set".
const QuickFacet = (props: { readonly table: ItemsTableShape; readonly property: PropertyApiName }) => {
  const query = useAtomValue(tableQuery)
  const setQuery = useAtomSet(tableQuery)
  const facets = useAtomValue(facetsShown)
  const column = columnNamed(props.table, props.property)
  const facet = A.findFirst(AsyncResult.getOrElse(facets, () => []), (found) => found.property === props.property)
  const values = O.getOrElse(
    O.map(
      O.filter(facet, (found) => found._tag === "Values"),
      (found) => (found._tag === "Values" ? found.values : [])
    ),
    () => []
  )
  const blank = O.flatMap(facet, (found) => (found._tag === "Values" ? O.some(found.blank) : O.none()))
  // As today's held list orders them: by their words, the rows with none ("Not set", an empty text there) first.
  const options: ReadonlyArray<FacetOption> = A.prepend(
    A.sort(
      A.map(values, (entry) => ({ label: wordsFor(column, entry.value), value: String(entry.value), count: entry.count })),
      Order.mapInput(Order.make<string>((a, b) => Str.localeCompare(b)(a)), (option: FacetOption) => option.label)
    ),
    { label: queryWords.notSet, value: notSetKey, count: O.getOrUndefined(blank) }
  )
  const chosen = facetChosen(query, props.property)
  const selected = A.appendAll(A.map(chosen.values, String), chosen.blank ? [notSetKey] : [])
  const onChange = (keys: ReadonlyArray<string>) =>
    setQuery(
      setFacet(query, props.property, {
        values: A.filterMap(values, (entry) =>
          A.contains(keys, String(entry.value)) ? Result.succeed(entry.value) : Result.failVoid
        ),
        blank: A.contains(keys, notSetKey)
      })
    )
  return (
    <DataTableFacetedFilter
      title={O.match(column, { onNone: () => props.property, onSome: (found) => found.label })}
      options={options}
      selected={selected}
      onChange={onChange}
    />
  )
}

// What a cell holds, set as today's Items cells set it: numbers at the end in figures that line up, the name in
// semibold with the whole name on hover.
const cellContent = (table: ItemsTableShape, column: ResolvedColumn<ItemRow>, row: ItemRow): React.ReactNode => {
  const drawn = column.draw(row)
  const inner = Drawn.$match(drawn, {
    Blank: () => <Cell.Blank />,
    Missing: () => <Cell.Missing />,
    Shown: ({ element }) => element,
    Mismatch: ({ expected }) => <Cell.Mismatch expected={expected} />
  })
  return alignsRight(column.property.definition.dataType) ? (
    <div className="text-end tabular-nums">{inner}</div>
  ) : column.property.name === table.metadata.objectType.titleProperty ? (
    <span className="block truncate font-semibold" title={row.name}>
      {inner}
    </span>
  ) : (
    inner
  )
}

// The empty row's words, as today's Items page says them.
const NoMatch = (props: { readonly search: string; readonly filtered: boolean; readonly onClear: () => void }) =>
  Str.isEmpty(props.search) ? (
    queryWords.noItemsMatch
  ) : (
    <span>
      {queryWords.noItemsMatchSearch.before}
      {props.search}
      {queryWords.noItemsMatchSearch.after}
      {props.filtered ? queryWords.noItemsMatchSearch.withFilters : ""}
      {queryWords.noItemsMatchSearch.end}{" "}
      <Button variant="link" size="sm" onClick={props.onClear}>
        {queryWords.clearTheSearch}
      </Button>
    </span>
  )

// The derived table in today's frame.
const ItemsTable = (props: { readonly table: ItemsTableShape; readonly rows: ReadonlyArray<ItemRow> }) => {
  const query = useAtomValue(tableQuery)
  const setQuery = useAtomSet(tableQuery)
  const view = useAtomValue(tableView)
  const setView = useAtomSet(tableView)
  const room = useAtomValue(contentWidth)
  const shown = A.filterMap(shownLayout(view, room, itemsAround), (laid) =>
    Result.fromOption(
      O.map(columnNamed(props.table, laid.property), (column) => ({
        column,
        place: { id: laid.property, width: laid.width, pin: laid.pin, offset: laid.offset }
      })),
      () => undefined
    )
  )
  const first = A.head(query.orderBy)
  const sortedBy = (name: string) =>
    O.match(
      A.findFirst(query.orderBy, (key) => key.property === name),
      {
        onNone: () => "None" as const,
        onSome: (key) => O.getOrElse(key.direction, () => "Asc" as const)
      }
    )
  const filtered = O.isSome(query.where) || Str.isNonEmpty(query.search)
  const head = A.map(shown, ({ column, place }) => {
    const name = column.property.name
    const kind = itemsHeadings[name] ?? "Label"
    const ariaSort = O.getOrUndefined(
      O.map(
        O.filter(first, (key) => key.property === name),
        (key) => (O.getOrElse(key.direction, () => "Asc") === "Desc" ? "descending" : "ascending")
      )
    )
    return (
      <DataTableHead key={name} column={place} sort={ariaSort}>
        {kind === "Label" ? (
          column.label
        ) : (
          <DataTableColumnHeader
            label={column.label}
            sorted={sortedBy(name)}
            canSort={column.sortable}
            canHide={!A.contains(itemsAlwaysShown, name)}
            onSort={(direction) => setQuery(sortFirst(query, PropertyApiName.make(name), direction))}
            onHide={() => setView(hideColumn(view, PropertyApiName.make(name)))}
            {...(kind === "MenuEnd" ? { className: "justify-end" } : {})}
          />
        )}
      </DataTableHead>
    )
  })
  const toolbar = (
    <DataTableToolbar
      search={
        <SearchScope.Provider value={tableQuery}>
          <ItemsSearch />
        </SearchScope.Provider>
      }
      filtered={filtered}
      onReset={() => setQuery(clearAll(query))}
      viewOptions={
        <DataTableViewOptions
          columns={A.filterMap(view.columns, (entry) =>
            A.contains(itemsAlwaysShown, entry.property)
              ? Result.failVoid
              : Result.fromOption(
                  O.map(columnNamed(props.table, entry.property), (column) => ({
                    id: entry.property,
                    label: column.label,
                    shown: !entry.hidden
                  })),
                  () => undefined
                )
          )}
          onToggle={(id) =>
            O.match(
              A.findFirst(view.columns, (entry) => entry.property === id),
              { onNone: () => undefined, onSome: (entry) => setView(toggleColumn(view, entry.property)) }
            )
          }
        />
      }
    >
      {A.map(itemsQuickFacets, (property) => (
        <QuickFacet key={property} table={props.table} property={property} />
      ))}
      <ItemsSortMenu table={props.table} />
      <ItemsFilterMenu table={props.table} />
    </DataTableToolbar>
  )
  return (
    <DataTable
      label="Items"
      toolbar={toolbar}
      columns={A.map(shown, ({ place }) => place)}
      head={head}
      className="min-h-0 flex-1"
    >
      {A.isReadonlyArrayEmpty(props.rows) ? (
        <DataTableEmpty columns={shown.length}>
          <NoMatch
            search={query.search}
            filtered={O.isSome(query.where)}
            onClear={() => setQuery(setSearch(query, ""))}
          />
        </DataTableEmpty>
      ) : (
        A.map(props.rows, (row) => (
          <DataTableRow key={row.id}>
            {A.map(shown, ({ column, place }) => {
              const drawn = column.draw(row)
              return (
                <DataTableCell
                  key={column.property.name}
                  column={place}
                  refused={Drawn.$is("Mismatch")(drawn) || Drawn.$is("Missing")(drawn)}
                >
                  {cellContent(props.table, column, row)}
                </DataTableCell>
              )
            })}
          </DataTableRow>
        ))
      )}
    </DataTable>
  )
}

export const DataTableScreen = () => {
  const sample = useAtomValue(selectedSample)
  const setSample = useAtomSet(selectedSample)
  const tab = useAtomValue(shownTab)
  const setTab = useAtomSet(shownTab)
  const rows = useAtomValue(sampleRows)
  const shown = useAtomValue(shownRows)
  const fileName = sampleFileNames[sample]
  const readFailed = (
    <p role="alert">
      Could not read the rows of {fileName}. Reload the page; if it happens again, run the experiment's tests.
    </p>
  )
  const tabWords = { [TableTab.Enum.Derived]: "Derived", [TableTab.Enum.Todays]: "Today's" } as const
  return (
    <main className="flex h-full min-w-0 flex-col pb-8">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Data table</PageHeaderTitle>
          {AsyncResult.match(shown, {
            onInitial: () => <PageHeaderLine loading />,
            onFailure: () => <PageHeaderLine>{fileName}</PageHeaderLine>,
            onSuccess: ({ value }) => <PageHeaderLine>{countSentence(value)}</PageHeaderLine>
          })}
        </PageHeaderContent>
      </PageHeader>
      {/* The page header's own inline padding, so the switches and the table line up under the title. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 px-4 sm:px-9">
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
        </div>
        {tab === TableTab.Enum.Todays ? (
          <div className="-mx-4 flex min-h-0 flex-1 flex-col gap-3 sm:-mx-9">
            <TodaysMenus />
            <TodaysTable />
          </div>
        ) : (
          Result.match(itemsTable, {
            // The row could not be typed: the refusal, never a guess at a table.
            onFailure: (fields) => <UntypedNote fields={fields} />,
            onSuccess: (table) => (
              <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
                <ItemsRangeStrip table={table} />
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
                          onSuccess: ({ value }) => <ItemsTable table={table} rows={value} />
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
                      <>
                        <ItemsTable table={table} rows={value.rows} />
                        <LeftOutNote fields={leftOut} />
                      </>
                    )
                })}
              </div>
            )
          })
        )}
      </div>
    </main>
  )
}
