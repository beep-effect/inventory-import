/**
 * The derived table and its controls, drawn from the active binding.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import { ArrowDownUp, CirclePlus, ListFilter, ListTree, Settings2 } from "lucide-react"
import * as React from "react"

import { ColumnAccess } from "@beep/table-schema/Edit"
import { Facet } from "@beep/table-schema/Facet"
import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import type { GroupPath } from "@beep/table-schema/Group"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { QueryRefused } from "@beep/table-schema/QueryRefused"
import type { TableQuery } from "@beep/table-schema/TableQuery"
import type { ColumnPin, TableView } from "@beep/table-schema/TableView"
import type { Calculation, GroupNode, TableSummary } from "@beep/table-schema/Totals"
import { TotalValue } from "@beep/table-schema/Totals"

import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { CellBlank, CellMismatch, CellMissing, CellRefused } from "@inventory/data-table/Cell.component"
import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
import { theirValue } from "@inventory/data-table/CellEditor.rules"
import { alignsRight, formatCount, formatWhole } from "@inventory/data-table/CellFormat.rules"
import { clock } from "@inventory/data-table/Clock.atoms"
import type { DragStart } from "@inventory/data-table/ColumnResize.atoms"
import { resizeDraftOf } from "@inventory/data-table/ColumnResize.atoms"
import { columnWords } from "@inventory/data-table/ColumnWords.data"
import { heldLetGoSentence } from "@inventory/data-table/ColumnWords.rules"
import type { ColumnResize, DataTableLines } from "@inventory/data-table/DataTable.component"
import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableFootCell,
  DataTableGroupRow,
  DataTableGroupToggle,
  DataTableHead,
  DataTableRow,
  DataTableSubhead
} from "@inventory/data-table/DataTable.component"
import type { CardGroup, CardRow } from "@inventory/data-table/DataTableCards.component"
import { DataTableCards } from "@inventory/data-table/DataTableCards.component"
import type { DataTableColumnHeaderProps, HeadingFormats } from "@inventory/data-table/DataTableColumnHeader.component"
import { DataTableColumnHeader } from "@inventory/data-table/DataTableColumnHeader.component"
import { headingFactsOf } from "@inventory/data-table/DataTableColumnHeader.rules"
import type { FacetOption } from "@inventory/data-table/DataTableFacetedFilter.component"
import { DataTableFacetedFilter } from "@inventory/data-table/DataTableFacetedFilter.component"
import { searchTextOf } from "@inventory/data-table/DataTableSearch.atoms"
import { DataTableSearch } from "@inventory/data-table/DataTableSearch.component"
import { DataTableToolbar } from "@inventory/data-table/DataTableToolbar.component"
import { DataTableTotal } from "@inventory/data-table/DataTableTotal.component"
import { marksAnEdit } from "@inventory/data-table/Definition.rules"
import { EditLineBar } from "@inventory/data-table/EditLineBar.component"
import { harnessWords } from "@inventory/data-table/EditWords.data"
import { EditableCell } from "@inventory/data-table/EditableCell.component"
import { withFormat, withFormats } from "@inventory/data-table/FormatChoice.rules"
import type { ReaderSettings } from "@inventory/data-table/Formatted.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { groupLine, itemLine, rowKeyOfLine } from "@inventory/data-table/GridMove.rules"
import { groups, pathOf } from "@inventory/data-table/Group.rules"
import { drawKey } from "@inventory/data-table/GroupHeading.rules"
import { groupIconAlone } from "@inventory/data-table/GroupMenu.rules"
import { groupWords } from "@inventory/data-table/GroupWords.data"
import { resizable } from "@inventory/data-table/HeadingMenu.rules"
import type { Held } from "@inventory/data-table/HoldInPlace.rules"
import { heldMove, heldMoveSentence, holdInPlace } from "@inventory/data-table/HoldInPlace.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import {
  chooseOrder,
  clearAll,
  facetChosen,
  orderShown,
  setFacet,
  setSearch,
  sortFirst,
  tickedChoice,
  withOrderShown
} from "@inventory/data-table/QueryEdit.rules"
import { queryWords } from "@inventory/data-table/QueryWords.data"
import type { CountNoun } from "@inventory/data-table/QueryWords.rules"
import { countSentence } from "@inventory/data-table/QueryWords.rules"
import { RefusalNote } from "@inventory/data-table/RefusalNote.component"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import { saidOf } from "@inventory/data-table/Said.rules"
import { widthStep } from "@inventory/data-table/TableView.data"
import {
  chooseFormat,
  chooseTotal,
  clampWidth,
  drawnEdge,
  heldInRoom,
  hideColumn,
  iconRoom,
  inViewOrder,
  isClosed,
  laidOutApart,
  moveColumn,
  pinColumn,
  placeHeld,
  reorderColumns,
  resetColumns,
  resetWidth,
  resizeColumn,
  runOf,
  shownColumns,
  shownWidths,
  switchCoverage,
  switchTypeIcons,
  toggleColumn,
  toggleGroup,
  toggleGroupBy,
  unpinColumn,
  widthForEdge,
  widthRange
} from "@inventory/data-table/TableView.rules"
import { isTitleColumn, titleAt, titleColumnIn } from "@inventory/data-table/TitleColumn.rules"
import { calculationsOf, offers } from "@inventory/data-table/TotalChoice.rules"
import { totalsWords } from "@inventory/data-table/TotalsWords.data"
import { typeIcon } from "@inventory/data-table/TypeIcon.rules"
import type { EditAccess } from "@inventory/data-table/values/EditorKey.value"
import { EditIntent } from "@inventory/data-table/values/EditorKey.value"
import { Said } from "@inventory/data-table/values/Said.value"
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { PageHeaderLine } from "@inventory/ui/PageHeader.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"
import { TableCell, TableRow } from "@inventory/ui/components/table"

import { HarnessRole, harnessRole, itemsMeddle } from "./DataTable.atoms.ts"
import type { DisplayColumn, TableBinding } from "./DerivedTable.binding.ts"
import { HeadingMode } from "./DerivedTable.binding.ts"
import { readerLocale } from "./primitives/ReaderLocale.atoms.ts"

const isRefused = S.is(QueryRefused)

// The key a quick filter's "Not set" entry is ticked by: no value a column holds is written this way.
const notSetKey = "\u0000not-set"

// The longest search the query holds (`SearchText`).
const maxSearch = 200

// The menus, the slider and the calendar, and the View list load after the table, as today's toolbar loads its menus:
// until they arrive, disabled stand-ins of the same size and label hold their places.
const menus = loadChunk(() => import("./DataTableMenus.component.tsx"))
const sortMenu = menus.pipe(Effect.map((module) => module.DataTableMenusSort))
const filterMenu = menus.pipe(Effect.map((module) => module.DataTableMenusFilter))
const rangeStrip = menus.pipe(Effect.map((module) => module.DataTableMenusRangeStrip))
const groupMenu = menus.pipe(Effect.map((module) => module.DataTableMenusGroup))
const viewOptions = loadChunk(() => import("@inventory/data-table/DataTableViewOptions.component")).pipe(
  Effect.map((module) => module.DataTableViewOptions)
)

// A menu's place while its code loads: today's `FilterStandIn`, the button it will be, disabled.
const StandIn = (props: { readonly icon: React.ReactNode; readonly label: string; readonly className?: string }) => (
  <Button variant="outline" disabled {...(props.className === undefined ? {} : { className: props.className })}>
    {props.icon}
    {props.label}
  </Button>
)

// The Group menu's place while its code loads, drawn as the menu draws it: its icon alone while nothing is grouped
// (`groupIconAlone`).
const GroupStandIn = (props: { readonly groupBy: ReadonlyArray<string> }) =>
  groupIconAlone(props.groupBy) ? (
    <Button variant="outline" size="icon" disabled aria-label={groupWords.group}>
      <ListTree className="text-muted-foreground" />
    </Button>
  ) : (
    <StandIn icon={<ListTree className="text-muted-foreground" />} label={groupWords.group} />
  )

const columnNamed: {
  (name: string): <Row>(binding: TableBinding<Row>) => O.Option<ResolvedColumn<Row>>
  <Row>(binding: TableBinding<Row>, name: string): O.Option<ResolvedColumn<Row>>
} = dual(2, <Row,>(binding: TableBinding<Row>, name: string): O.Option<ResolvedColumn<Row>> =>
  A.findFirst(binding.columns, (column) => column.property.name === name)
)

// What the table says of a column's value outside its cells: as the column says it, else (no such column) as written.
const saidBy: {
  (value: unknown): <Row>(column: O.Option<ResolvedColumn<Row>>) => Said
  <Row>(column: O.Option<ResolvedColumn<Row>>, value: unknown): Said
} = dual(2, <Row,>(column: O.Option<ResolvedColumn<Row>>, value: unknown): Said =>
  O.match(column, {
    onNone: () => Said.cases.AsWritten.make({ text: String(value) }),
    onSome: (found) => saidOf(found, value)
  })
)

// The search box, over the query's search.
const BoundSearch = (props: { readonly query: Atom.Writable<TableQuery>; readonly placeholder: string }) => {
  const narrow = useAtomValue(isNarrow)
  return (
    <DataTableSearch
      text={searchTextOf(props.query)}
      placeholder={props.placeholder}
      working={false}
      maxLength={maxSearch}
      shortcutHint={!narrow}
      className={narrow ? "w-auto min-w-0 flex-1" : "w-80"}
    />
  )
}

// One quick filter: the column's values with the rows each would show, and "Not set" where a held row is blank.
const QuickFacet = <Row,>(props: { readonly binding: TableBinding<Row>; readonly property: PropertyApiName }) => {
  const query = useAtomValue(props.binding.query)
  const setQuery = useAtomSet(props.binding.query)
  const facets = useAtomValue(props.binding.facets)
  const column = columnNamed(props.binding, props.property)
  const facet = facets.pipe(
    AsyncResult.value,
    O.flatMap(A.findFirst((found) => found.property === props.property)),
    O.filter(Facet.guards.Values)
  )
  const values = A.flatMap(O.toArray(facet), (found) => found.values)
  const chosen = facetChosen(query, props.property)
  const listed = A.map(values, (entry) => ({
    label: saidBy(column, entry.value).text,
    value: String(entry.value),
    count: O.some(entry.count)
  }))
  // In the facet's order, the one the filter menu lists too (`facetValues`: a code by the words shown, a yes or no
  // Yes first); the rows with none ("Not set") first, as today's held list puts them, and only where a held row is
  // blank (or it is ticked, so it can be unticked).
  const ordered = listed
  const notSetShown = chosen.blank || O.exists(facet, (found) => found.held > 0)
  const options: ReadonlyArray<FacetOption> = notSetShown
    ? A.prepend(ordered, {
        label: queryWords.notSet,
        value: notSetKey,
        count: O.map(facet, (found) => found.blank)
      })
    : ordered
  const selected = A.appendAll(A.map(chosen.values, String), chosen.blank ? [notSetKey] : [])
  // A value chosen that the list does not show stays chosen: only the one unticked goes (`tickedChoice`).
  const onChange = (keys: ReadonlyArray<string>) =>
    setQuery(
      setFacet(
        query,
        props.property,
        tickedChoice(
          chosen,
          A.map(values, (entry) => entry.value),
          keys,
          notSetKey
        )
      )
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

// What a cell holds at the clock's moment, set as today's Items cells set it: numbers at the end in figures that line
// up, the title in semibold with the whole title on hover.
const cellContent: {
  <Row>(column: ResolvedColumn<Row>, row: Row, reading: ReaderSettings): (binding: TableBinding<Row>) => React.ReactNode
  <Row>(binding: TableBinding<Row>, column: ResolvedColumn<Row>, row: Row, reading: ReaderSettings): React.ReactNode
} = dual(
  4,
  <Row,>(
    binding: TableBinding<Row>,
    column: ResolvedColumn<Row>,
    row: Row,
    reading: ReaderSettings
  ): React.ReactNode => {
    const drawn = column.draw(row, reading)
    const inner = drawnSaying(() => <CellBlank />)(drawn)
    return alignsRight(column.property.definition.dataType) ? (
      <div className="text-end tabular-nums">{inner}</div>
    ) : column.property.name === binding.metadata.objectType.titleProperty ? (
      // The title's words as plain text, as today's: its own cell would say them on hover a second time.
      <span className="block truncate font-semibold" title={binding.titleOf(row)}>
        {Drawn.$is("Shown")(drawn) ? binding.titleOf(row) : inner}
      </span>
    ) : (
      inner
    )
  }
)

// A drawn value as a cell says it: what it shows, or why not; a blank as `blank` says it.
const drawnSaying =
  (blank: () => React.ReactNode) =>
  (drawn: Drawn): React.ReactNode =>
    Drawn.$match(drawn, {
      Blank: blank,
      Missing: () => <CellMissing />,
      Shown: ({ element }) => element,
      Mismatch: ({ expected }) => <CellMismatch expected={expected} />,
      Refused: ({ reason, text }) => <CellRefused reason={reason} text={text} />
    })

// A drawn value as a cell says it, a blank as nothing.
const drawnContent = drawnSaying(() => null)

// What a calculation gave, as its cell reads it: a count in plain figures (PT5, `formatCount`: "133 of 155" for Filled), a value in the
// column's format (the chosen one, else its own), or why there is no number, muted.
const totalContent: {
  (result: TotalValue, reading: ReaderSettings): <Row>(column: ResolvedColumn<Row>) => React.ReactNode
  <Row>(column: ResolvedColumn<Row>, result: TotalValue, reading: ReaderSettings): React.ReactNode
} = dual(3, <Row,>(column: ResolvedColumn<Row>, result: TotalValue, reading: ReaderSettings): React.ReactNode =>
  TotalValue.match(result, {
    Counted: ({ count, of }) =>
      O.match(of, {
        onNone: () => formatCount(count, reading.formatters),
        onSome: (rows) =>
          `${formatCount(count, reading.formatters)} ${totalsWords.of} ${formatCount(rows, reading.formatters)}`
      }),
    Value: ({ value, as, unit }) => drawnContent(column.drawTotal(value, as, O.none(), unit, reading)),
    NotSet: () => <span className="text-muted-foreground">{totalsWords.notSet}</span>,
    MixedUnits: ({ units }) => (
      <span className="text-muted-foreground" title={A.join(units, ", ")}>
        {totalsWords.mixedUnits}
      </span>
    ),
    OutOfRange: () => <span className="text-muted-foreground">{totalsWords.outOfRange}</span>,
    NotNumbers: () => <span className="text-muted-foreground">{totalsWords.notNumbers}</span>
  })
)

// The row count as the totals row says it under the first column: "155 items", "1 item".
const rowCount: {
  (noun: CountNoun): (count: number) => string
  (count: number, noun: CountNoun): string
} = dual(2, (count: number, noun: CountNoun): string => countSentence({ matching: count, held: count }, noun))

// The empty row's words, as today's Items page says them.
const NoMatch = (props: {
  readonly noneMatch: string
  readonly search: string
  readonly filtered: boolean
  readonly onClear: () => void
}) =>
  Str.isEmpty(props.search) ? (
    props.noneMatch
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

// A shown column in its place: a column of the row, or one the screen draws (display only).
type Slot<Row> = Data.TaggedEnum<{
  readonly Property: {
    readonly id: string
    readonly width: number
    readonly pin: ColumnPin
    /** The column as the view draws it: in the format it chose. */
    readonly column: ResolvedColumn<Row>
    /** The column as the table defines it, before the view's format: what the Format menu previews each choice from. */
    readonly own: ResolvedColumn<Row>
    /** How its heading is drawn. */
    readonly heading: HeadingMode
  }
  readonly Display: {
    readonly id: string
    readonly width: number
    readonly pin: ColumnPin
    readonly display: DisplayColumn<Row>
  }
}>

interface SlotDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Slot<this["A"]>
}

const Slot = Data.taggedEnum<SlotDefinition>()

// What the body lists in order: a group's row (with the path the view names it by and how deep it is), or a row.
type Entry<Row> = Data.TaggedEnum<{
  readonly Group: {
    readonly node: GroupNode
    readonly path: GroupPath
    readonly depth: number
    readonly open: boolean
  }
  readonly Row: { readonly row: Row }
}>

interface EntryDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Entry<this["A"]>
}

const Entry = Data.taggedEnum<EntryDefinition>()

// The shown columns in their places: the view's at their widths, then the display-only ones, each held where it says;
// and the room the view's columns have in the frame, what a held column must leave for the others (`leavesRoom`).
const useSlots = <Row,>(binding: TableBinding<Row>) => {
  const room = useAtomValue(contentWidth)
  const displayWidth = A.reduce(binding.display, 0, (sum, display) => sum + display.width)
  const frameRoom = room - binding.around - displayWidth
  // The held columns this frame can keep: in a frame too narrow for them, the last ones a person held scroll with the
  // rest, then the definition's (`heldInRoom`, said by `HeldLetGo`).
  const view = heldInRoom(useAtomValue(binding.view), useAtomValue(binding.opened), frameRoom).view
  // A column being sized is drawn at its width now; the view takes it when the gesture ends.
  const draft = useAtomValue(resizeDraftOf(binding.id))
  const properties = A.filterMap(
    A.zip(shownWidths(view, room - displayWidth, binding.around), shownColumns(view)),
    ([[property, width], shown]) =>
      O.all({ own: columnNamed(binding, property), heading: R.get(binding.headings, property) }).pipe(
        O.map(({ heading, own }): Slot<Row> =>
          Slot.Property<Row>({
            id: property,
            width: draft.pipe(
              O.filter((sizing) => sizing.column === property),
              O.match({
                onSome: (sizing) => sizing.width,
                onNone: () => width
              })
            ),
            pin: shown.pin,
            column: withFormat(own, shown.format),
            own,
            heading
          })
        ),
        Result.fromOption(() => undefined)
      )
  )
  const slots = placeHeld(
    A.appendAll(
      properties,
      A.map(binding.display, (display): Slot<Row> =>
        Slot.Display<Row>({
          id: display.id,
          width: display.width,
          pin: display.pin,
          display
        })
      )
    )
  )
  return { slots, frameRoom }
}

// The skeleton while the rows load, in the columns and widths the table will show (`firstFits` reads them first).
const BoundSkeleton = <Row,>(props: { readonly binding: TableBinding<Row> }) => {
  const { slots } = useSlots(props.binding)
  return (
    // The skeleton frame has the page's gutters of its own.
    <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
      <TableSkeleton
        caption={props.binding.label}
        columns={A.map(slots, (slot) =>
          Slot.$is("Property")(slot) && alignsRight(slot.column.property.definition.dataType)
            ? { label: O.some(slot.column.label), width: slot.width, align: "right" as const }
            : { label: O.some(Slot.$is("Property")(slot) ? slot.column.label : slot.display.label), width: slot.width }
        )}
      />
    </div>
  )
}

// Whether the query narrows the rows by a condition or a quick filter (a search aside).
const isNarrowed = (query: TableQuery): boolean => O.isSome(query.where) || A.isReadonlyArrayNonEmpty(query.within)

// Whether the query leaves out any row: a condition, a search or a quick filter.
const isFiltered = (query: TableQuery): boolean => isNarrowed(query) || Str.isNonEmpty(query.search)

// The heading's sort for assistive technology: the direction of the first key, where it is this column's.
const ariaSortOf = (sorted: O.Option<PropertyOrdering>): "ascending" | "descending" | undefined =>
  O.match(sorted, {
    onNone: () => undefined,
    onSome: (key) => (O.contains(key.direction, "Desc") ? "descending" : "ascending")
  })

// The summary's groups, when the view groups the rows and the summary has any.
const groupingOf: {
  (summary: O.Option<TableSummary>): (view: TableView) => O.Option<A.NonEmptyReadonlyArray<GroupNode>>
  (view: TableView, summary: O.Option<TableSummary>): O.Option<A.NonEmptyReadonlyArray<GroupNode>>
} = dual(2, (view: TableView, summary: O.Option<TableSummary>): O.Option<A.NonEmptyReadonlyArray<GroupNode>> =>
  A.isReadonlyArrayNonEmpty(view.groupBy)
    ? summary.pipe(
        O.map((found) => found.groups),
        O.filter(A.isReadonlyArrayNonEmpty)
      )
    : O.none()
)

// The held row's line, drawn as the table holds the row now: as the query has it, else as the table holds it outside
// the query, else (the table no longer holds it) as it was when it was held.
const heldEntryOf = <Row,>(input: {
  readonly held: Held<Row>
  readonly rows: ReadonlyArray<Row>
  readonly all: O.Option<ReadonlyArray<Row>>
  readonly rowKey: (row: Row) => string
}): Entry<Row> => {
  const isHeld = (row: Row) => input.rowKey(row) === input.held.key
  return O.match(
    A.findFirst(input.rows, isHeld).pipe(O.orElse(() => O.flatMap(input.all, (rows) => A.findFirst(rows, isHeld)))),
    {
      onNone: (): Entry<Row> => Entry.Row({ row: input.held.item }),
      onSome: (row): Entry<Row> => Entry.Row({ row })
    }
  )
}

// A group's value as its heading says it: "Not set" for the rows with none, else as its column says the value
// ("components"), else (no such column) as the group holds it.
const groupSaid: {
  <Row>(group: Data.TaggedEnum.Value<Entry<Row>, "Group">): (binding: TableBinding<Row>) => string
  <Row>(binding: TableBinding<Row>, group: Data.TaggedEnum.Value<Entry<Row>, "Group">): string
} = dual(2, <Row,>(binding: TableBinding<Row>, group: Data.TaggedEnum.Value<Entry<Row>, "Group">): string => {
  const text = A.lastNonEmpty(group.path)
  return Str.isEmpty(text) ? queryWords.notSet : saidBy(columnNamed(binding, group.node.property), text).text
})

// A slot's place in the frame: its id, width, pin and offset.
const slotPlace = <Row,>(slot: Slot<Row> & { readonly offset: number }) => ({
  id: slot.id,
  width: slot.width,
  pin: slot.pin,
  offset: slot.offset
})

// Each slot's property, where it draws one: where the title column is drawn is read from these (`titleAt`).
const drawnProperties = <Row,>(slots: ReadonlyArray<Slot<Row>>): ReadonlyArray<O.Option<string>> =>
  A.map(slots, (slot) => (Slot.$is("Property")(slot) ? O.some(slot.column.property.name) : O.none()))

// The coverage line, when it is on: under each column of the row, how many of the rows hold a value in it.
const coverageCells = <Row,>(input: {
  readonly slots: ReadonlyArray<Slot<Row> & { readonly offset: number }>
  readonly summary: O.Option<TableSummary>
  readonly coverage: boolean
  readonly reading: ReaderSettings
}) =>
  Bool.match(input.coverage, {
    onFalse: () => undefined,
    onTrue: () =>
      A.map(input.slots, (slot) => (
        <DataTableSubhead
          key={slot.id}
          column={slotPlace(slot)}
          end={Slot.$is("Property")(slot) && alignsRight(slot.column.property.definition.dataType)}
        >
          {Slot.$is("Display")(slot)
            ? null
            : input.summary.pipe(
                O.flatMap((found) =>
                  O.map(
                    A.findFirst(found.coverage, (entry) => entry.property === slot.column.property.name),
                    (entry) =>
                      `${formatWhole(entry.filled, input.reading.formatters)} ${totalsWords.of} ${formatWhole(
                        found.rows,
                        input.reading.formatters
                      )}`
                  )
                ),
                O.toArray
              )}
        </DataTableSubhead>
      ))
  })

// On a phone the totals read as one block after the cards: the row count, then each calculation chosen, in the
// column's format, each at the end of its line. The block reads them; the menus that choose them are under the
// table's columns.
const phoneTotalsOf = <Row,>(input: {
  readonly slots: ReadonlyArray<Slot<Row>>
  readonly chosenOf: (column: ResolvedColumn<Row>) => O.Option<Calculation>
  readonly resultOf: (column: ResolvedColumn<Row>) => O.Option<TotalValue>
  readonly reading: ReaderSettings
}) =>
  A.getSomes(
    A.map(input.slots, (slot) =>
      Slot.$is("Display")(slot)
        ? O.none()
        : O.map(
            O.all({ calculation: input.chosenOf(slot.column), result: input.resultOf(slot.column) }),
            ({ calculation, result }) => ({
              id: slot.id,
              label: `${slot.column.label} · ${totalsWords.calculations[calculation]}`,
              // A total is a figure, or the words for why there is none: at the line's end, as the cards' numbers are.
              content: <div className="text-end tabular-nums">{totalContent(slot.column, result, input.reading)}</div>
            })
          )
    )
  )

// The body's lines for the frame, each line's kind and key worked out once a draw, and each line drawn once: a long
// body drawn again as it scrolls gets the same element for a line it already drew, which React does not draw again.
const linesOf = <Row,>(input: {
  readonly entries: ReadonlyArray<Entry<Row>>
  readonly lineOf: (entry: Entry<Row>) => string
  readonly drawEntry: {
    (rowIndex: number | undefined): (entry: Entry<Row>) => React.ReactNode
    (entry: Entry<Row>, rowIndex: number | undefined): React.ReactNode
  }
}): DataTableLines => {
  const drawnLines = MutableHashMap.empty<number, { readonly element: React.ReactNode }>()
  const drawLine = ({ index, rowIndex }: { readonly index: number; readonly rowIndex: number | undefined }) => {
    const element = O.match(A.get(input.entries, index), {
      onNone: () => null,
      onSome: (entry) => input.drawEntry(entry, rowIndex)
    })
    MutableHashMap.set(drawnLines, index, { element })
    return element
  }
  return {
    count: input.entries.length,
    kindOf: (index) => (O.exists(A.get(input.entries, index), Entry.$is("Group")) ? "Group" : "Item"),
    // The frame asks only for the lines it counts, so a place past the end names no line.
    keyOf: (index) => O.match(A.get(input.entries, index), { onNone: () => "", onSome: input.lineOf }),
    openOf: (index) => O.exists(A.get(input.entries, index), (entry) => Entry.$is("Group")(entry) && entry.open),
    // A line drawn before in this draw is given again; any other is drawn now.
    draw: dual(2, (index: number, rowIndex: number | undefined): React.ReactNode =>
      drawnLines.pipe(
        MutableHashMap.get(index),
        O.match({ onNone: () => drawLine({ index, rowIndex }), onSome: (drawn) => drawn.element })
      )
    )
  }
}

// The derived table in today's frame, or on a phone today's cards.
const DerivedTable = <Row,>(props: {
  readonly binding: TableBinding<Row>
  readonly rows: ReadonlyArray<Row>
  readonly held: number
  /** Editing in the cells, and who may: none draws every cell as it reads. */
  readonly edit: O.Option<{ readonly kit: CellEditKit<Row>; readonly access: EditAccess }>
  /** The reader's settings every cell is drawn in: their language, and the clock's moment. */
  readonly reading: ReaderSettings
}) => {
  const binding = props.binding
  const reading = props.reading
  const [query, setQuery] = useAtom(binding.query)
  const [hold, setHold] = useAtom(binding.hold)
  // Every row the table holds, once it has them.
  const all = AsyncResult.value(useAtomValue(binding.all))
  const [view, setView] = useAtom(binding.view)
  const opened = useAtomValue(binding.opened)
  const narrow = useAtomValue(isNarrow)
  const { slots, frameRoom } = useSlots(binding)
  // The columns in the view's order, so the Sort, Filter and Group menus list them as the table draws them.
  const ordered = inViewOrder(binding.columns, view, (column) => column.property.name)
  // What says a column's values outside its cells (the quick filters, the filter menu) reads them in the format the
  // view chose, as the cells, the cards and a group's heading do.
  const said: TableBinding<Row> = { ...binding, columns: withFormats(ordered, view) }
  // A heading's Move left, Move right, Pin to start and Unpin, each where its column can take it.
  const act = (next: O.Option<TableView>) => O.map(next, (found) => () => setView(found))
  // A heading's resize handle: a drag sets the width that puts the column's drawn edge under the pointer, an arrow
  // key a step; both are drawn as they go and written once, when they end, unless the width came back to where it was.
  const [draft, setDraft] = useAtom(resizeDraftOf(binding.id))
  const resizeOf: {
    (label: string): (slot: Slot<Row> & { readonly offset: number }) => ColumnResize
    (slot: Slot<Row> & { readonly offset: number }, label: string): ColumnResize
  } = dual(2, (slot: Slot<Row> & { readonly offset: number }, label: string): ColumnResize => {
    const name = PropertyApiName.make(slot.id)
    // The handle sizes the column as drawn, its icon room with it; the view keeps the column's own width.
    const added = iconRoom(view)
    const [least, most] = widthRange(view, name, frameRoom)
    const range = [least + added, most + added] as const
    const at = A.findFirstIndex(slots, (other) => other.id === slot.id)
    const total = (some: ReadonlyArray<Slot<Row>>) => A.reduce(some, 0, (sum, other) => sum + other.width)
    const widthsBefore = O.match(at, { onNone: () => 0, onSome: (index) => total(A.take(slots, index)) })
    const widthsAfter = O.match(at, { onNone: () => 0, onSome: (index) => total(A.drop(slots, index + 1)) })
    const mine = O.filter(draft, (sizing) => sizing.column === slot.id)
    const write = () =>
      O.map(mine, (sizing) => {
        setDraft(O.none())
        if (Math.round(sizing.width) !== Math.round(sizing.from))
          setView(resizeColumn(view, name, sizing.width - added, frameRoom))
      })
    return {
      label,
      width: slot.width,
      range,
      onStart: dual(2, (x: number, frame: number): void => {
        const shape = { before: widthsBefore, after: widthsAfter, frame }
        setDraft(
          O.some({
            column: slot.id,
            width: slot.width,
            from: slot.width,
            drag: O.some({ x, edge: drawnEdge({ ...shape, own: slot.width }), frame: shape })
          })
        )
      }),
      onMove: (x) =>
        mine.pipe(
          O.flatMap((sizing) => O.map(sizing.drag, (start) => ({ sizing, start }))),
          O.map(({ sizing, start }) =>
            setDraft(O.some({ ...sizing, width: widthForEdge(start.edge + x - start.x, start.frame, range) }))
          )
        ),
      onStep: (steps) =>
        mine.pipe(
          O.match({
            onNone: () => ({
              column: slot.id,
              width: clampWidth(slot.width + steps * widthStep, range),
              from: slot.width,
              drag: O.none<DragStart>()
            }),
            onSome: (now) => ({ ...now, width: clampWidth(now.width + steps * widthStep, range) })
          }),
          O.some,
          setDraft
        ),
      onEnd: write,
      onReset: () => {
        setDraft(O.none())
        setView(resetWidth(view, opened, name))
      }
    }
  })
  const movesOf = (name: PropertyApiName) => ({
    left: act(moveColumn(view, opened, name, "Left")),
    right: act(moveColumn(view, opened, name, "Right")),
    pin: act(pinColumn(view, opened, name, frameRoom)),
    unpin: act(unpinColumn(view, opened, name))
  })
  // The last summary worked out, kept while the next is on its way so the totals row does not flicker.
  const summary: O.Option<TableSummary> = AsyncResult.value(useAtomValue(binding.summary))
  // The order shown: the one chosen, else the table's own (Items: SKU ascending), which its heading says.
  const shownOrder = orderShown(query, binding.defaultOrder)
  const first = A.head(shownOrder)
  const sortedBy = (name: string) =>
    O.match(
      A.findFirst(shownOrder, (key) => key.property === name),
      {
        onNone: () => "None" as const,
        onSome: PropertyOrdering.directionOf
      }
    )
  const filtered = isFiltered(query)
  const place = slotPlace<Row>
  // A display column's heading: its label, resizable where the frame allows it.
  const displayHead: {
    (label: string): (slot: Slot<Row> & { readonly offset: number }) => React.JSX.Element
    (slot: Slot<Row> & { readonly offset: number }, label: string): React.JSX.Element
  } = dual(2, (slot: Slot<Row> & { readonly offset: number }, label: string) => (
    <DataTableHead
      key={slot.id}
      column={place(slot)}
      sort={undefined}
      {...(resizable({ ofTheView: false, facts: O.none() }) ? { resize: resizeOf(slot, label) } : {})}
    >
      {label}
    </DataTableHead>
  ))
  // A property column's heading menu: sort, hide, its formats, grouping where the column groups, its moves.
  const headerOf: {
    (kind: HeadingMode, formats: HeadingFormats): (column: ResolvedColumn<Row>) => DataTableColumnHeaderProps
    (column: ResolvedColumn<Row>, kind: HeadingMode, formats: HeadingFormats): DataTableColumnHeaderProps
  } = dual(3, (column: ResolvedColumn<Row>, kind: HeadingMode, formats: HeadingFormats): DataTableColumnHeaderProps => {
    const name = column.property.name
    return {
      label: column.label,
      plain: HeadingMode.is.Label(kind),
      sorted: sortedBy(name),
      canSort: column.sortable,
      canHide: !A.contains(binding.alwaysShown, name),
      onSort: (direction) =>
        setQuery(
          chooseOrder(
            query,
            sortFirst(withOrderShown(query, binding.defaultOrder), PropertyApiName.make(name), direction).orderBy,
            binding.defaultOrder
          )
        ),
      onHide: () => setView(hideColumn(view, PropertyApiName.make(name))),
      formats,
      ...(groups(column)
        ? {
            grouping: {
              grouped: A.contains(view.groupBy, name),
              onToggle: () => setView(toggleGroupBy(view, PropertyApiName.make(name)))
            }
          }
        : {}),
      moves: movesOf(PropertyApiName.make(name)),
      ...(view.typeIcons ? { typeIcon: typeIcon(column.property.definition.dataType.type) } : {}),
      ...(HeadingMode.is.MenuEnd(kind) ? { className: "justify-end" } : {})
    }
  })
  // A property column's heading: its menu, its sort for assistive technology, resizable where the frame allows it.
  const propertyHead = (slot: Data.TaggedEnum.Value<Slot<Row>, "Property"> & { readonly offset: number }) => {
    const { column, own } = slot
    const name = column.property.name
    // The Format submenu: each choice beside the column's first value of the shown rows drawn in it, worked out here
    // so that no row reaches the heading.
    const firstShown = A.findFirst(props.rows, (row) => Drawn.$is("Shown")(own.draw(row, reading)))
    const formats = (): HeadingFormats => ({
      options: A.map(own.formats, (choice) => ({
        id: choice.id,
        words: choice.words,
        preview: O.flatMap(firstShown, (row) => own.previewAs(row, choice.rule, reading))
      })),
      chosen: O.flatMap(
        A.findFirst(view.columns, (entry) => entry.property === name),
        (entry) => entry.format
      ),
      defaultPreview: O.flatMap(firstShown, (row) => {
        const drawn = own.draw(row, reading)
        return Drawn.$is("Shown")(drawn) ? O.some(drawn.element) : O.none()
      }),
      onChoose: (id) => setView(chooseFormat(view, PropertyApiName.make(name), O.map(id, FormatChoiceId.make)))
    })
    const header = headerOf(column, slot.heading, formats())
    return (
      <DataTableHead
        key={name}
        column={place(slot)}
        sort={first.pipe(
          O.filter((key) => key.property === name),
          ariaSortOf
        )}
        {...(resizable({ ofTheView: true, facts: O.some(headingFactsOf(header)) })
          ? { resize: resizeOf(slot, column.label) }
          : {})}
      >
        <DataTableColumnHeader {...header} />
      </DataTableHead>
    )
  }
  const head = A.map(slots, (slot) =>
    Slot.$is("Display")(slot) ? displayHead(slot, slot.display.label) : propertyHead(slot)
  )
  // A list that holds no rows has nothing to search, filter or sort: no toolbar, as today's held list.
  const drawToolbar = () => (
    <DataTableToolbar
      search={<BoundSearch query={binding.query} placeholder={binding.words.search} />}
      filtered={filtered}
      onReset={() => setQuery(clearAll(query))}
      viewOptions={
        <React.Suspense
          fallback={<StandIn icon={<Settings2 className="text-muted-foreground" />} label="View" className="ms-auto" />}
        >
          <LazyScreen
            screen={viewOptions}
            props={{
              columns: A.filterMap(view.columns, (entry) =>
                A.contains(binding.alwaysShown, entry.property)
                  ? Result.failVoid
                  : columnNamed(binding, entry.property).pipe(
                      O.map((column) => ({
                        id: entry.property,
                        label: column.label,
                        shown: !entry.hidden,
                        run: runOf(view, opened, entry.property)
                      })),
                      Result.fromOption(() => undefined)
                    )
              ),
              onToggle: (id) =>
                O.match(
                  A.findFirst(view.columns, (entry) => entry.property === id),
                  { onNone: () => undefined, onSome: (entry) => setView(toggleColumn(view, entry.property)) }
                ),
              onReorder: O.some((listed: ReadonlyArray<string>) =>
                O.map(
                  reorderColumns(
                    view,
                    opened,
                    A.map(listed, (id) => PropertyApiName.make(id))
                  ),
                  (next) => setView(next)
                )
              ),
              coverage: O.some({
                label: totalsWords.coverage,
                on: view.coverage,
                onSwitch: () => setView(switchCoverage(view))
              }),
              typeIcons: O.some({
                label: columnWords.typeIcons,
                on: view.typeIcons,
                onSwitch: () => setView(switchTypeIcons(view))
              }),
              onReset: laidOutApart(view, opened) ? O.some(() => setView(resetColumns(view, opened))) : O.none()
            }}
          />
        </React.Suspense>
      }
    >
      {A.map(binding.quickFacets, (property) => (
        <QuickFacet key={property} binding={said} property={property} />
      ))}
      {/* Additions after today's quick filters: the slider and the calendar (today's Items has neither). */}
      <React.Suspense
        fallback={A.filterMap(binding.rangeFilters, (name) =>
          columnNamed(binding, name).pipe(
            O.map((column) => (
              <StandIn key={name} icon={<CirclePlus className="text-muted-foreground" />} label={column.label} />
            )),
            Result.fromOption(() => undefined)
          )
        )}
      >
        <LazyScreen screen={rangeStrip} props={{ table: binding }} />
      </React.Suspense>
      {/* Cards have no headings to sort by: on a phone the Sort menu orders them, as on Items. */}
      <React.Suspense fallback={<StandIn icon={<ArrowDownUp className="text-muted-foreground" />} label="Sort" />}>
        <LazyScreen screen={sortMenu} props={{ table: { ...binding, columns: ordered } }} />
      </React.Suspense>
      <React.Suspense fallback={<StandIn icon={<ListFilter className="text-muted-foreground" />} label="Filter" />}>
        <LazyScreen screen={filterMenu} props={{ table: said }} />
      </React.Suspense>
      {/* An addition after today's Sort and Filter: the Group menu (View stays last, as today's). */}
      <React.Suspense fallback={<GroupStandIn groupBy={view.groupBy} />}>
        <LazyScreen screen={groupMenu} props={{ columns: ordered, view: binding.view }} />
      </React.Suspense>
    </DataTableToolbar>
  )
  // The line under the toolbar: what the last save or undo did. Nothing, and no room, until the first.
  const lineBar = O.match(props.edit, { onNone: () => null, onSome: ({ kit }) => <EditLineBar kit={kit} /> })
  // Over a list that holds rows: the toolbar and the line under it, and the words for a search or filter that matches
  // none. Over a list that holds none: no bars, and the words for an empty list.
  const { bars, empty } =
    props.held === 0
      ? { bars: O.none(), empty: binding.words.none }
      : {
          bars: O.some(
            <>
              {drawToolbar()}
              {lineBar}
            </>
          ),
          empty: (
            <NoMatch
              noneMatch={binding.words.noneMatch}
              search={query.search}
              filtered={isNarrowed(query)}
              onClear={() => setQuery(setSearch(query, ""))}
            />
          )
        }
  const drawn: {
    (row: Row): (slot: Slot<Row>) => React.ReactNode
    (slot: Slot<Row>, row: Row): React.ReactNode
  } = dual(2, (slot: Slot<Row>, row: Row): React.ReactNode =>
    Slot.$is("Display")(slot) ? slot.display.cell(row) : cellContent(binding, slot.column, row, reading)
  )
  const isBlank: {
    (row: Row): (slot: Slot<Row>) => boolean
    (slot: Slot<Row>, row: Row): boolean
  } = dual(2, (slot: Slot<Row>, row: Row): boolean =>
    Slot.$is("Display")(slot) ? slot.display.blank(row) : Drawn.$is("Blank")(slot.column.draw(row, reading))
  )
  // The calculation chosen under a column, when the column offers it (an address's other choice is refused there).
  const chosenOf = (column: ResolvedColumn<Row>): O.Option<Calculation> =>
    A.findFirst(view.columns, (entry) => entry.property === column.property.name).pipe(
      O.flatMap((entry) => entry.total),
      O.filter((total) => offers(column, total))
    )
  const resultOf = (column: ResolvedColumn<Row>): O.Option<TotalValue> =>
    O.flatMap(summary, (found) =>
      O.map(
        A.findFirst(found.totals, (total) => total.property === column.property.name),
        (total) => total.result
      )
    )
  const count = rowCount(props.rows.length, binding.words.noun)
  // Where the title column is drawn: a card's heading, a group's button and the totals' row count follow it, wherever
  // it was moved or pinned (decided: a group's name and the row count sit under the Name column).
  const titleIndex = titleAt(drawnProperties(slots), binding.metadata.objectType.titleProperty)
  // The totals row: under each column of the row its calculation's menu and result; the row count under the title
  // column while nothing is chosen there (a calculation chosen under it takes its place, as it did under the first
  // column); nothing under a column the screen draws.
  // Two lines high once any column of the row has a calculation chosen: its name on the line above its result.
  const twoLines = A.some(slots, (slot) => Slot.$is("Property")(slot) && O.isSome(chosenOf(slot.column)))
  const foot = A.map(slots, (slot, index) => (
    <DataTableFootCell key={slot.id} column={place(slot)}>
      {Slot.$is("Display")(slot) ? (
        isTitleColumn(titleIndex, index) ? (
          count
        ) : null
      ) : (
        <DataTableTotal
          label={slot.column.label}
          offered={calculationsOf(slot.column.metrics)}
          chosen={chosenOf(slot.column)}
          result={O.match(chosenOf(slot.column), {
            onNone: () => (isTitleColumn(titleIndex, index) ? O.some<React.ReactNode>(count) : O.none()),
            onSome: () =>
              O.map(resultOf(slot.column), (result): React.ReactNode => totalContent(slot.column, result, reading))
          })}
          end={alignsRight(slot.column.property.definition.dataType)}
          twoLines={twoLines}
          onChoose={(calculation) =>
            setView(chooseTotal(view, PropertyApiName.make(slot.column.property.name), calculation))
          }
        />
      )}
    </DataTableFootCell>
  ))
  const subhead = coverageCells({ slots, summary, coverage: view.coverage, reading })
  const phoneTotals = phoneTotalsOf({ slots, chosenOf, resultOf, reading })
  // The rows grouped, when the view groups them and the summary has its groups: each group's row, then (when open) its
  // inner groups or its rows, in the query's order; else every row in that order.
  const placed = HashMap.fromIterable(A.map(props.rows, (row, at) => [binding.rowKey(row), { row, at }] as const))
  const queryOrder = Order.mapInput(Num.Order, (found: { readonly at: number }) => found.at)
  const rowsOf = (node: GroupNode): ReadonlyArray<Row> =>
    A.map(
      A.sort(
        A.filterMap(node.rows, (key) =>
          placed.pipe(
            HashMap.get(key),
            Result.fromOption(() => undefined)
          )
        ),
        queryOrder
      ),
      (found) => found.row
    )
  const entriesOf: {
    (above: ReadonlyArray<string>, depth: number): (nodes: ReadonlyArray<GroupNode>) => ReadonlyArray<Entry<Row>>
    (nodes: ReadonlyArray<GroupNode>, above: ReadonlyArray<string>, depth: number): ReadonlyArray<Entry<Row>>
  } = dual(
    3,
    (nodes: ReadonlyArray<GroupNode>, above: ReadonlyArray<string>, depth: number): ReadonlyArray<Entry<Row>> =>
      A.flatMap(nodes, (node) => {
        const path = pathOf(above, node.key)
        const open = !isClosed(view, path)
        const inner: ReadonlyArray<Entry<Row>> = !open
          ? []
          : A.isReadonlyArrayNonEmpty(node.groups)
            ? entriesOf(node.groups, path, depth + 1)
            : A.map(rowsOf(node), (row): Entry<Row> => Entry.Row({ row }))
        return A.prepend(inner, Entry.Group<Row>({ node, path, depth, open }))
      })
  )
  const grouping = groupingOf(view, summary)
  const queried: ReadonlyArray<Entry<Row>> = O.match(grouping, {
    onNone: () => A.map(props.rows, (row): Entry<Row> => Entry.Row({ row })),
    onSome: (nodes) => entriesOf(nodes, [], 0)
  })
  // The edited row held where it was while focus is in it (decided), drawn as the table holds it now: as the query
  // has it, or as the table holds it outside the query, or as it was when it is no longer held at all.
  const entryKey = (entry: Entry<Row>): O.Option<string> =>
    Entry.$is("Row")(entry) ? O.some(binding.rowKey(entry.row)) : O.none()
  const isKey = (key: string) => (row: Row) => binding.rowKey(row) === key
  const holding = O.map(hold, (held) => ({
    held,
    item: heldEntryOf({ held, rows: props.rows, all, rowKey: binding.rowKey })
  }))
  const entries: ReadonlyArray<Entry<Row>> = O.match(holding, {
    onNone: () => queried,
    onSome: ({ held, item }) =>
      holdInPlace({
        items: queried,
        held: { key: held.key, index: held.index, item },
        keyOf: entryKey
      })
  })
  // The group a line is in: the nearest group heading above it.
  const groupAbove: {
    (index: number): (list: ReadonlyArray<Entry<Row>>) => O.Option<Data.TaggedEnum.Value<Entry<Row>, "Group">>
    (list: ReadonlyArray<Entry<Row>>, index: number): O.Option<Data.TaggedEnum.Value<Entry<Row>, "Group">>
  } = dual(2, (list: ReadonlyArray<Entry<Row>>, index: number): O.Option<Data.TaggedEnum.Value<Entry<Row>, "Group">> =>
    A.findLast(A.take(list, index), (entry): entry is Data.TaggedEnum.Value<Entry<Row>, "Group"> =>
      Entry.$is("Group")(entry)
    )
  )
  // What the quiet line under the held row says it will do when focus leaves it.
  const heldNote = O.flatMap(holding, ({ held }) => {
    const indexNow = A.findFirstIndex(queried, (entry) => O.exists(entryKey(entry), (key) => key === held.key))
    return O.map(
      heldMove({
        inTable: O.exists(all, (rows) => A.some(rows, isKey(held.key))),
        inQuery: A.some(props.rows, isKey(held.key)),
        groupThen: A.findFirstIndex(entries, (entry) => O.exists(entryKey(entry), (key) => key === held.key)).pipe(
          O.flatMap((index) => groupAbove(entries, index)),
          O.map((group) => groupLine(group.path))
        ),
        groupNow: indexNow.pipe(
          O.flatMap((index) => groupAbove(queried, index)),
          O.map((group) => ({ line: groupLine(group.path), words: groupSaid(binding, group) }))
        ),
        indexThen: held.index,
        indexNow
      }),
      (move) => ({ key: held.key, words: heldMoveSentence(move) })
    )
  })
  // An editor opened on a row holds it where it is; focus leaving the row lets it go.
  const edit = O.map(props.edit, ({ kit, access }) => ({
    access,
    act: (intent: EditIntent) => {
      if (EditIntent.guards.Edit(intent))
        rowKeyOfLine(intent.cell.line).pipe(
          O.filter((key) => !O.exists(hold, (held) => held.key === key)),
          O.map((key) =>
            O.map(
              A.findFirst(
                A.map(entries, (entry, index) => ({ entry, index })),
                ({ entry }) => O.exists(entryKey(entry), (found) => found === key)
              ),
              ({ entry, index }) => {
                if (Entry.$is("Row")(entry)) setHold(O.some({ key, index, item: entry.row }))
              }
            )
          )
        )
      kit.act(intent)
    },
    focusLine: (line: O.Option<string>) =>
      hold.pipe(
        O.filter((held) => !O.exists(line, (found) => found === itemLine(held.key))),
        O.map(() => setHold(O.none()))
      )
  }))
  // A group's button: its column's label, its value drawn as the column's cell draws it (in the chosen format), its
  // count in the table's noun.
  const toggleOf = (entry: Data.TaggedEnum.Value<Entry<Row>, "Group">) => {
    const column = O.map(columnNamed(binding, entry.node.property), (found) =>
      withFormat(
        found,
        O.flatMap(
          A.findFirst(view.columns, (viewed) => viewed.property === entry.node.property),
          (viewed) => viewed.format
        )
      )
    )
    const value = O.match(column, {
      onNone: () => null,
      onSome: (found) => {
        const drawnKey = drawKey(found, entry.node.key, reading)
        return Drawn.$is("Blank")(drawnKey) ? queryWords.notSet : drawnContent(drawnKey)
      }
    })
    return (
      <DataTableGroupToggle
        label={O.match(column, { onNone: () => entry.node.property, onSome: (found) => found.label })}
        value={value}
        count={rowCount(entry.node.count, binding.words.noun)}
        open={entry.open}
        onToggle={() => setView(toggleGroup(view, entry.path))}
      />
    )
  }
  // Under each column of a group's row, the totals row's calculation over the group's rows.
  const subtotalOf: {
    (slot: Slot<Row>): (node: GroupNode) => React.ReactNode
    (node: GroupNode, slot: Slot<Row>): React.ReactNode
  } = dual(2, (node: GroupNode, slot: Slot<Row>): React.ReactNode => {
    if (Slot.$is("Display")(slot)) return null
    return chosenOf(slot.column).pipe(
      O.flatMap(() => A.findFirst(node.subtotals, (total) => total.property === slot.column.property.name)),
      O.match({ onNone: () => null, onSome: (total) => totalContent(slot.column, total.result, reading) })
    )
  })
  // A card's heading is the table's title column where it is shown, else the first column drawn (`titleAt`); its lines
  // are the other columns in the table's order, so a moved or pinned column moves its line and never becomes the
  // heading (decided: a card's heading stays the name and its lines follow the order).
  const headingSlot = titleColumnIn(slots, titleIndex)
  const card = (row: Row): CardRow => ({
    key: binding.rowKey(row),
    heading: O.match(headingSlot, { onNone: () => null, onSome: (slot) => drawn(slot, row) }),
    lines: A.filterMap(
      A.filter(slots, (slot) => !O.exists(headingSlot, (heading) => heading.id === slot.id)),
      (slot) =>
        isBlank(slot, row)
          ? Result.failVoid
          : Result.succeed({
              id: slot.id,
              label: Slot.$is("Display")(slot) ? slot.display.label : slot.column.label,
              content: drawn(slot, row)
            })
    )
  })
  // The body's lines for the frame, which draws them all or, for a long list, those near the view.
  const lineOf = (entry: Entry<Row>): string =>
    Entry.$is("Group")(entry) ? groupLine(entry.path) : itemLine(binding.rowKey(entry.row))
  const drawEntry: {
    (rowIndex: number | undefined): (entry: Entry<Row>) => React.ReactNode
    (entry: Entry<Row>, rowIndex: number | undefined): React.ReactNode
  } = dual(2, (entry: Entry<Row>, rowIndex: number | undefined): React.ReactNode =>
    Entry.$is("Group")(entry) ? (
      <DataTableGroupRow
        key={lineOf(entry)}
        line={lineOf(entry)}
        open={entry.open}
        rowIndex={rowIndex}
        columns={A.map(slots, place)}
        depth={entry.depth}
        titleAt={titleIndex}
        toggle={toggleOf(entry)}
        cells={A.map(slots, (slot) => subtotalOf(entry.node, slot))}
        end={A.map(
          slots,
          (slot) => Slot.$is("Property")(slot) && alignsRight(slot.column.property.definition.dataType)
        )}
      />
    ) : (
      <React.Fragment key={binding.rowKey(entry.row)}>
        <DataTableRow line={lineOf(entry)} rowIndex={rowIndex}>
          {A.map(slots, (slot) => {
            const row = entry.row
            const refused =
              Slot.$is("Property")(slot) &&
              (Drawn.$is("Mismatch")(slot.column.draw(row, reading)) ||
                Drawn.$is("Missing")(slot.column.draw(row, reading)) ||
                Drawn.$is("Refused")(slot.column.draw(row, reading)))
            return (
              <DataTableCell key={slot.id} column={place(slot)} refused={refused}>
                {Slot.$is("Property")(slot) && ColumnAccess.is.Edits(slot.column.access)
                  ? O.match(props.edit, {
                      onNone: () => drawn(slot, row),
                      onSome: ({ kit }) => (
                        <EditableCell kit={kit} column={slot.column} row={binding.rowKey(row)}>
                          {drawn(slot, row)}
                        </EditableCell>
                      )
                    })
                  : drawn(slot, row)}
              </DataTableCell>
            )
          })}
        </DataTableRow>
        {heldNote.pipe(
          O.filter((note) => note.key === binding.rowKey(entry.row)),
          O.match({
            onNone: () => null,
            onSome: (note) => (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={slots.length} role="status" className="py-1 text-xs text-muted-foreground">
                  {note.words}
                </TableCell>
              </TableRow>
            )
          })
        )}
      </React.Fragment>
    )
  )
  const lines = linesOf({ entries, lineOf, drawEntry })
  const cardsFrame = () => (
    // As narrow as a phone: the rows as cards, the toolbar above them; the cards span the page's gutters.
    <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
      {O.match(bars, { onNone: () => null, onSome: (shown) => <div className="px-3 pb-2">{shown}</div> })}
      <DataTableCards
        label={binding.label}
        empty={empty}
        after={{ heading: count, lines: phoneTotals }}
        // Decided (a phone's cards are not windowed, and the cost is recorded): the cards draw every line, never a
        // window of them, so a long list (15,035 cards on Long) is drawn whole; its cost is in the experiment's note.
        rows={A.map(entries, (entry): CardRow | CardGroup =>
          Entry.$is("Row")(entry)
            ? card(entry.row)
            : { key: groupLine(entry.path), depth: entry.depth, heading: toggleOf(entry) }
        )}
      />
    </div>
  )
  const tableFrame = () => (
    <DataTable
      label={binding.label}
      toolbar={O.match(bars, { onNone: () => null, onSome: (shown) => <>{shown}</> })}
      {...O.match(edit, { onNone: () => ({}), onSome: (found) => ({ edit: found }) })}
      grid={marksAnEdit(binding.columns)}
      columns={A.map(slots, place)}
      head={head}
      foot={foot}
      subhead={subhead}
      {...(A.isReadonlyArrayEmpty(props.rows) ? {} : { lines })}
      className="min-h-0 flex-1"
    >
      {A.isReadonlyArrayEmpty(props.rows) ? <DataTableEmpty columns={slots.length}>{empty}</DataTableEmpty> : null}
    </DataTable>
  )
  return Bool.match(narrow, { onFalse: tableFrame, onTrue: cardsFrame })
}

// What the address held that the table could not read: said, never dropped without a word.
const AddressRefused = (props: { readonly refused: Atom.Atom<ReadonlyArray<string>> }) => {
  const refused = useAtomValue(props.refused)
  return A.isReadonlyArrayEmpty(refused) ? null : (
    <p role="status" className="text-sm text-muted-foreground">
      The address held what this table could not read, so it was left out: {A.join(refused, "; ")}.
    </p>
  )
}

// The held columns this frame is too narrow to keep held, a person's or the definition's: said by name, so a link
// opened on a narrower screen, or a column sized wider than the frame, never hides a column without a word.
const HeldLetGo = <Row,>(props: { readonly binding: TableBinding<Row> }) => {
  const binding = props.binding
  const room =
    useAtomValue(contentWidth) - binding.around - A.reduce(binding.display, 0, (sum, display) => sum + display.width)
  const released = heldInRoom(useAtomValue(binding.view), useAtomValue(binding.opened), room).released
  const narrow = useAtomValue(isNarrow)
  return narrow || A.isReadonlyArrayEmpty(released) ? null : (
    <p role="status" className="text-sm text-muted-foreground">
      {heldLetGoSentence(
        A.filterMap(released, (property) =>
          columnNamed(binding, property).pipe(
            O.map((column) => column.label),
            Result.fromOption(() => undefined)
          )
        )
      )}
    </p>
  )
}

// A derived table with its rows: the skeleton while they load, a refused query's note over every row, then the table.
// The derived table with its editing, where its binding offers it: who may edit read once for the whole table.
const EditingTable = <Row,>(props: {
  readonly binding: TableBinding<Row>
  readonly rows: ReadonlyArray<Row>
  readonly held: number
  readonly kit: Atom.Atom<CellEditKit<Row>>
  readonly reading: ReaderSettings
}) => {
  const kit = useAtomValue(props.kit)
  const access = useAtomValue(kit.access)
  return (
    <DerivedTable
      binding={props.binding}
      rows={props.rows}
      held={props.held}
      edit={O.some({ kit, access })}
      reading={props.reading}
    />
  )
}

// The table drawn at the clock's moment, in the reader's language: until the clock first answers, the skeleton the
// table shows while its rows load, never a cell drawn at a made-up time.
const EditedTable = <Row,>(props: {
  readonly binding: TableBinding<Row>
  readonly rows: ReadonlyArray<Row>
  readonly held: number
}) => {
  const locale = useAtomValue(readerLocale)
  return useAtomValue(clock).pipe(
    AsyncResult.value,
    O.map(readerSettings(locale)),
    O.match({
      onNone: () => <BoundSkeleton binding={props.binding} />,
      onSome: (reading) =>
        O.match(props.binding.edit, {
          onNone: () => (
            <DerivedTable
              binding={props.binding}
              rows={props.rows}
              held={props.held}
              edit={O.none<{ readonly kit: CellEditKit<Row>; readonly access: EditAccess }>()}
              reading={reading}
            />
          ),
          onSome: (kit) => (
            <EditingTable binding={props.binding} rows={props.rows} held={props.held} kit={kit} reading={reading} />
          )
        })
    })
  )
}

interface DataTableResultProps<Row> {
  readonly binding: TableBinding<Row>
  readonly failed: React.ReactNode
  readonly after?: React.ReactNode
}

/**
 * The bindings’ loading, refused and ready table states.
 *
 * @category components
 */
export const DataTableResult = <Row,>(props: DataTableResultProps<Row>) => {
  const binding = props.binding
  const shown = useAtomValue(binding.shown)
  const all = useAtomValue(binding.all)
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <AddressRefused refused={binding.refused} />
      <HeldLetGo binding={binding} />
      {AsyncResult.matchWithError(shown, {
        onInitial: () => <BoundSkeleton binding={binding} />,
        onError: (error) =>
          // A refused query is said, and the table shows every row as if no filter were set: never the rows of a
          // filter that did not run.
          isRefused(error) ? (
            <>
              <RefusalNote reasons={error.reasons} table={binding} />
              {AsyncResult.match(all, {
                onInitial: () => <BoundSkeleton binding={binding} />,
                onFailure: () => props.failed,
                onSuccess: ({ value }) => <EditedTable binding={binding} rows={value} held={value.length} />
              })}
            </>
          ) : (
            props.failed
          ),
        onDefect: () => props.failed,
        onSuccess: ({ value }) => (
          <>
            <EditedTable binding={binding} rows={value.rows} held={value.held} />
            {props.after}
          </>
        )
      })}
    </div>
  )
}

/** What the harness's hands take: the editing kit of the table they meddle with. */
interface DataTableResultHarnessProps<Row> {
  readonly kit: Atom.Atom<CellEditKit<Row>>
}

/**
 * The harness's hands on editing: who it plays, and a save or a removal by someone else on the cell the last editor
 * opened on, to reach a conflict, a refused undo and a gone item. Pressing one keeps focus where it is, so an editor
 * left open stays open.
 *
 * @category components
 */
export const DataTableResultHarness = <Row,>(props: DataTableResultHarnessProps<Row>) => {
  const role = useAtomValue(harnessRole)
  const setRole = useAtomSet(harnessRole)
  const kit = useAtomValue(props.kit)
  const lastCell = useAtomValue(kit.lastCell)
  const meddle = AsyncResult.value(useAtomValue(itemsMeddle))
  const theirs = O.flatMap(lastCell, (cell) =>
    O.flatMap(O.all({ stored: kit.storedOf(cell), column: kit.columnOf(cell.property) }), ({ stored, column }) =>
      O.map(theirValue(stored, column.property.definition.options), (after) => ({ cell, after }))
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
              Effect.runFork(
                hands
                  .saveAsSomeoneElse(cell, after)
                  .pipe(Effect.ignore({ log: "Debug", message: "The harness's save as someone else was refused" }))
              )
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
              Effect.runFork(
                hands
                  .remove(cell.row)
                  .pipe(Effect.ignore({ log: "Debug", message: "The harness's removal was refused: the item is gone" }))
              )
            )
          }
        >
          {harnessWords.remove}
        </Button>
      </div>
    </>
  )
}

// The line under the title: the rows the shown table holds and shows, in its own noun.
interface DataTableResultCountProps<Row> {
  readonly binding: TableBinding<Row>
  readonly failed: string
}

/**
 * The row count of the current tab, shown under the screen title.
 *
 * @category components
 */
export const DataTableResultCount = <Row,>(props: DataTableResultCountProps<Row>) =>
  AsyncResult.match(useAtomValue(props.binding.shown), {
    onInitial: () => <PageHeaderLine loading />,
    onFailure: () => <PageHeaderLine>{props.failed}</PageHeaderLine>,
    onSuccess: ({ value }) => <PageHeaderLine>{countSentence(value, props.binding.words.noun)}</PageHeaderLine>
  })
