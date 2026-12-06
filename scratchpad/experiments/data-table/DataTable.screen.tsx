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
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as N from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import { ArrowDownUp, CirclePlus, ListFilter, ListTree, Settings2 } from "lucide-react"
import * as React from "react"

import { skeletonColumns } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"
import { TableCell, TableRow } from "@inventory/ui/components/table"

import { HarnessRole, harnessRole, itemsMeddle, sampleRows, selectedSample, shownRows } from "./DataTable.atoms.ts"
import { leftOut, sampleFileNames } from "./DataTable.data.tsx"
import type { DisplayColumn, TableBinding } from "./DerivedTable.binding.ts"
import { HeadingMode } from "./DerivedTable.binding.ts"
import { everyTypeBinding, itemsBinding } from "./DerivedTables.bindings.tsx"
import { CellBlank, CellMismatch, CellMissing, CellRefused } from "@inventory/data-table/Cell.component"
import type { CellEditKit } from "@inventory/data-table/CellEdit.atoms"
import { EditableCell } from "@inventory/data-table/EditableCell.component"
import { EditLineBar } from "@inventory/data-table/EditLineBar.component"
import { theirValue } from "@inventory/data-table/CellEditor.rules"
import { EditIntent } from "@inventory/data-table/values/EditorKey.value"
import type { EditAccess } from "@inventory/data-table/values/EditorKey.value"
import { harnessWords } from "@inventory/data-table/EditWords.data"
import { alignsRight, formatCount, formatWhole } from "@inventory/data-table/CellFormat.rules"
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
import type { DataTableColumnHeaderProps, HeadingFormats } from "@inventory/data-table/DataTableColumnHeader.component"
import { DataTableColumnHeader } from "@inventory/data-table/DataTableColumnHeader.component"
import { headingFactsOf } from "@inventory/data-table/DataTableColumnHeader.rules"
import type { ColumnResize, DataTableLines } from "@inventory/data-table/DataTable.component"
import { marksAnEdit } from "@inventory/data-table/Definition.rules"
import type { DragStart } from "@inventory/data-table/ColumnResize.atoms"
import { resizeDraftOf } from "@inventory/data-table/ColumnResize.atoms"
import { resizable } from "@inventory/data-table/HeadingMenu.rules"
import type { FacetOption } from "@inventory/data-table/DataTableFacetedFilter.component"
import { DataTableFacetedFilter } from "@inventory/data-table/DataTableFacetedFilter.component"
import type { CardGroup, CardRow } from "@inventory/data-table/DataTableCards.component"
import { DataTableCards } from "@inventory/data-table/DataTableCards.component"
import { DataTableToolbar } from "@inventory/data-table/DataTableToolbar.component"
import { DataTableTotal } from "@inventory/data-table/DataTableTotal.component"
import { groupLine, itemLine, rowKeyOfLine } from "@inventory/data-table/GridMove.rules"
import { groupIconAlone } from "@inventory/data-table/GroupMenu.rules"
import { groupWords } from "@inventory/data-table/GroupWords.data"
import { queryWords } from "@inventory/data-table/QueryWords.data"
import type { CountNoun } from "@inventory/data-table/QueryWords.rules"
import { countSentence, itemsNoun } from "@inventory/data-table/QueryWords.rules"
import { columnWords } from "@inventory/data-table/ColumnWords.data"
import { heldLetGoSentence } from "@inventory/data-table/ColumnWords.rules"
import { RefusalNote } from "@inventory/data-table/RefusalNote.component"
import { searchTextOf } from "@inventory/data-table/DataTableSearch.atoms"
import { DataTableSearch } from "@inventory/data-table/DataTableSearch.component"
import { totalsWords } from "@inventory/data-table/TotalsWords.data"
import { typeIcon } from "@inventory/data-table/TypeIcon.rules"
import { LeftOutNote } from "@inventory/data-table/LeftOutNote.component"
import { UntypedNote } from "@inventory/data-table/UntypedNote.component"
import { TableTab, shownTab } from "./reference/TodaysTable.atoms.ts"
import { TodaysMenus } from "./reference/TodaysMenus.component.tsx"
import { TodaysTable } from "./reference/TodaysTable.component.tsx"
import { ThemeToggle } from "./reference/ThemeToggle.component.tsx"
import { ItemSample } from "./source/ScratchItems.query.ts"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { Facet } from "@beep/table-schema/Facet"
import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import { withFormat, withFormats } from "@inventory/data-table/FormatChoice.rules"
import type { GroupPath } from "@beep/table-schema/Group"
import { groups, pathOf } from "@inventory/data-table/Group.rules"
import { heldMove, heldMoveSentence, holdInPlace } from "@inventory/data-table/HoldInPlace.rules"
import { drawKey } from "@inventory/data-table/GroupHeading.rules"
import { clock } from "@inventory/data-table/Clock.atoms"
import type { ReaderSettings } from "@inventory/data-table/Formatted.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { readerLocale } from "./primitives/ReaderLocale.atoms.ts"
import { ColumnAccess } from "@beep/table-schema/Edit"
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
import { QueryRefused } from "@beep/table-schema/QueryRefused"
import type { TableQuery } from "@beep/table-schema/TableQuery"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import { chooseFormat, chooseTotal, heldInRoom, hideColumn, iconRoom, inViewOrder, isClosed, clampWidth, drawnEdge, laidOutApart, moveColumn, pinColumn, placeHeld, reorderColumns, resetColumns, resetWidth, resizeColumn, runOf, shownColumns, shownWidths, switchCoverage, switchTypeIcons, toggleColumn, toggleGroup, toggleGroupBy, unpinColumn, widthForEdge, widthRange } from "@inventory/data-table/TableView.rules"
import { widthStep } from "@inventory/data-table/TableView.data"
import type { ColumnPin, TableView } from "@beep/table-schema/TableView"
import { isTitleColumn, titleAt, titleColumnIn } from "@inventory/data-table/TitleColumn.rules"
import { calculationsOf, offers } from "@inventory/data-table/TotalChoice.rules"
import type { Calculation, GroupNode, TableSummary } from "@beep/table-schema/Totals"
import { TotalValue } from "@beep/table-schema/Totals"

const isRefused = S.is(QueryRefused)

// The key a quick filter's "Not set" entry is ticked by: no value a column holds is written this way.
const notSetKey = "\u0000not-set"

// The longest search the query holds (`SearchText`).
const maxSearch = 200

// The menus, the slider and the calendar, and the View list load after the table, as today's toolbar loads its menus:
// until they arrive, disabled stand-ins of the same size and label hold their places.
const menus = () => import("./DataTableMenus.component.tsx")
const LazySortMenu = React.lazy(() => menus().then((module) => ({ default: module.SortMenu })))
const LazyFilterMenu = React.lazy(() => menus().then((module) => ({ default: module.FilterMenu })))
const LazyRangeStrip = React.lazy(() => menus().then((module) => ({ default: module.RangeStrip })))
const LazyGroupMenu = React.lazy(() => menus().then((module) => ({ default: module.GroupMenu })))
const LazyViewOptions = React.lazy(() =>
  import("@inventory/data-table/DataTableViewOptions.component").then((module) => ({ default: module.DataTableViewOptions }))
)

// A menu's place while its code loads: today's `FilterStandIn`, the button it will be, disabled.
const StandIn = (props: { readonly icon: React.ReactNode; readonly label: string; readonly className?: string }) => (
  <Button variant="outline" disabled {...(props.className === undefined ? {} : { className: props.className })}>
    {props.icon}
    {props.label}
  </Button>
)

const columnNamed = <Row,>(binding: TableBinding<Row>, name: string): O.Option<ResolvedColumn<Row>> =>
  A.findFirst(binding.columns, (column) => column.property.name === name)

const wordsFor = <Row,>(column: O.Option<ResolvedColumn<Row>>, value: unknown): string =>
  column.pipe(O.flatMap(found => found.words), O.flatMap(say => say(value)), O.getOrElse(() => String(value)))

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
  const facet = facets.pipe(AsyncResult.getOrElse(A.empty<Facet>), A.findFirst(found => found.property === props.property), O.filter(Facet.guards.Values))
  const values = O.match(facet, { onNone: () => [], onSome: (found) => found.values })
  const chosen = facetChosen(query, props.property)
  const listed = A.map(values, (entry) => ({
    label: wordsFor(column, entry.value),
    value: String(entry.value),
    count: entry.count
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
        count: facet.pipe(O.map(found => found.blank), O.getOrUndefined)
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
const cellContent = <Row,>(binding: TableBinding<Row>, column: ResolvedColumn<Row>, row: Row, reading: ReaderSettings): React.ReactNode => {
  const drawn = column.draw(row, reading)
  const inner = Drawn.$match(drawn, {
    Blank: () => <CellBlank />,
    Missing: () => <CellMissing />,
    Shown: ({ element }) => element,
    Mismatch: ({ expected }) => <CellMismatch expected={expected} />,
    Refused: ({ reason, text }) => <CellRefused reason={reason} text={text} />
  })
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

// A drawn value as a cell says it: what it shows, or why not.
const drawnContent = (drawn: Drawn): React.ReactNode =>
  Drawn.$match(drawn, {
    Blank: () => null,
    Missing: () => <CellMissing />,
    Shown: ({ element }) => element,
    Mismatch: ({ expected }) => <CellMismatch expected={expected} />,
    Refused: ({ reason, text }) => <CellRefused reason={reason} text={text} />
  })

// What a calculation gave, as its cell reads it: a count in plain figures (PT5, `formatCount`: "133 of 155" for Filled), a value in the
// column's format (the chosen one, else its own), or why there is no number, muted.
const totalContent = <Row,>(column: ResolvedColumn<Row>, result: TotalValue, reading: ReaderSettings): React.ReactNode =>
  TotalValue.match(result, {
    Counted: ({ count, of }) =>
      O.match(of, {
        onNone: () => formatCount(count, reading.formatters),
        onSome: (rows) => `${formatCount(count, reading.formatters)} ${totalsWords.of} ${formatCount(rows, reading.formatters)}`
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

// The row count as the totals row says it under the first column: "155 items", "1 item".
const rowCount = (count: number, noun: CountNoun, reading: ReaderSettings): string =>
  `${formatWhole(count, reading.formatters)} ${count === 1 ? noun.one : noun.many}`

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
type Slot<Row> =
  | {
      readonly kind: "Property"
      readonly id: string
      readonly width: number
      readonly pin: ColumnPin
      readonly column: ResolvedColumn<Row>
    }
  | {
      readonly kind: "Display"
      readonly id: string
      readonly width: number
      readonly pin: ColumnPin
      readonly display: DisplayColumn<Row>
    }

// What the body lists in order: a group's row (with the path the view names it by and how deep it is), or a row.
type Entry<Row> =
  | {
      readonly kind: "Group"
      readonly node: GroupNode
      readonly path: GroupPath
      readonly depth: number
      readonly open: boolean
    }
  | { readonly kind: "Row"; readonly row: Row }

// The shown columns in their places: the view's at their widths, then the display-only ones, each held where it says.
const useSlots = <Row,>(binding: TableBinding<Row>) => {
  const room = useAtomValue(contentWidth)
  const displayWidth = A.reduce(binding.display, 0, (sum, display) => sum + display.width)
  // The held columns this frame can keep: in a frame too narrow for them, the last ones a person held scroll with the
  // rest, then the definition's (`heldInRoom`, said by `HeldLetGo`).
  const view = heldInRoom(useAtomValue(binding.view), useAtomValue(binding.opened), room - binding.around - displayWidth).view
  // A column being sized is drawn at its width now; the view takes it when the gesture ends.
  const draft = useAtomValue(resizeDraftOf(binding.id))
  const properties = A.filterMap(
    A.zip(shownWidths(view, room - displayWidth, binding.around), shownColumns(view)),
    ([[property, width], shown]) =>
      columnNamed(binding, property).pipe(O.map((column): Slot<Row> => ({
    kind: "Property",
    id: property,
    width: draft.pipe(O.filter(sizing => sizing.column === property), O.map(sizing => sizing.width), O.getOrElse(() => width)),
    pin: shown.pin,
    column: withFormat(column, shown.format)
})), Result.fromOption(() => undefined))
  )
  return placeHeld(
    A.appendAll(
      properties,
      A.map(binding.display, (display): Slot<Row> => ({
        kind: "Display",
        id: display.id,
        width: display.width,
        pin: display.pin,
        display
      }))
    )
  )
}

// The skeleton while the rows load, in the columns and widths the table will show (`firstFits` reads them first).
const BoundSkeleton = <Row,>(props: { readonly binding: TableBinding<Row> }) => {
  const slots = useSlots(props.binding)
  return (
    // The skeleton frame has the page's gutters of its own.
    <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
      <TableSkeleton
        caption={props.binding.label}
        columns={A.map(slots, (slot) =>
          slot.kind === "Property" && alignsRight(slot.column.property.definition.dataType)
            ? { label: O.some(slot.column.label), width: slot.width, align: "right" as const }
            : { label: O.some(slot.kind === "Property" ? slot.column.label : slot.display.label), width: slot.width }
        )}
      />
    </div>
  )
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
  const query = useAtomValue(binding.query)
  const setQuery = useAtomSet(binding.query)
  const hold = useAtomValue(binding.hold)
  const setHold = useAtomSet(binding.hold)
  const all = AsyncResult.getOrElse(useAtomValue(binding.all), (): ReadonlyArray<Row> => [])
  const view = useAtomValue(binding.view)
  const setView = useAtomSet(binding.view)
  const opened = useAtomValue(binding.opened)
  const narrow = useAtomValue(isNarrow)
  const slots = useSlots(binding)
  // The room the view's columns have in the frame: what a held column must leave for the others (`leavesRoom`).
  const frameRoom =
    useAtomValue(contentWidth) - binding.around - A.reduce(binding.display, 0, (sum, display) => sum + display.width)
  // The columns in the view's order, so the Sort, Filter and Group menus list them as the table draws them.
  const ordered = inViewOrder(binding.columns, view, (column) => column.property.name)
  // What says a column's values outside its cells (the quick filters, the filter menu) reads them in the format the
  // view chose, as the cells, the cards and a group's heading do.
  const said: TableBinding<Row> = { ...binding, columns: withFormats(ordered, view) }
  // A heading's Move left, Move right, Pin to start and Unpin, each where its column can take it.
  const act = (next: O.Option<TableView>) => O.map(next, (found) => () => setView(found))
  // A heading's resize handle: a drag sets the width that puts the column's drawn edge under the pointer, an arrow
  // key a step; both are drawn as they go and written once, when they end, unless the width came back to where it was.
  const draft = useAtomValue(resizeDraftOf(binding.id))
  const setDraft = useAtomSet(resizeDraftOf(binding.id))
  const resizeOf = (slot: Slot<Row> & { readonly offset: number }, label: string): ColumnResize => {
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
        if (Math.round(sizing.width) !== Math.round(sizing.from)) setView(resizeColumn(view, name, sizing.width - added, frameRoom))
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
      onStep: (steps) => {
        const now = O.getOrElse(mine, () => ({ column: slot.id, width: slot.width, from: slot.width, drag: O.none<DragStart>() }))
        setDraft(O.some({ ...now, width: clampWidth(now.width + steps * widthStep, range) }))
      },
      onEnd: write,
      onReset: () => {
        setDraft(O.none())
        setView(resetWidth(view, opened, name))
      }
    }
  }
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
        onSome: (key) => O.getOrElse(key.direction, () => "Asc" as const)
      }
    )
  const filtered = O.isSome(query.where) || Str.isNonEmpty(query.search) || A.isReadonlyArrayNonEmpty(query.within)
  const place = (slot: Slot<Row> & { readonly offset: number }) => ({
    id: slot.id,
    width: slot.width,
    pin: slot.pin,
    offset: slot.offset
  })
  const head = A.map(slots, (slot) => {
    if (slot.kind === "Display")
      return (
        <DataTableHead
          key={slot.id}
          column={place(slot)}
          sort={undefined}
          {...(resizable({ ofTheView: false, facts: O.none() }) ? { resize: resizeOf(slot, slot.display.label) } : {})}
        >
          {slot.display.label}
        </DataTableHead>
      )
    const column = slot.column
    const name = column.property.name
    const kind = binding.headings[name] ?? HeadingMode.Enum.Label
    // The Format submenu: each choice beside the column's first value of the shown rows drawn in it, worked out here
    // so that no row reaches the heading.
    const own = O.getOrElse(columnNamed(binding, name), () => column)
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
        return drawn._tag === "Shown" ? O.some(drawn.element) : O.none()
      }),
      onChoose: (id) => setView(chooseFormat(view, PropertyApiName.make(name), O.map(id, FormatChoiceId.make)))
    })
    const ariaSort = first.pipe(O.filter(key => key.property === name), O.map(key => (O.getOrElse(key.direction, () => "Asc") === "Desc" ? "descending" : "ascending")), O.getOrUndefined)
    const header: DataTableColumnHeaderProps = {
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
      formats: formats(),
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
    return (
      <DataTableHead
        key={name}
        column={place(slot)}
        sort={ariaSort}
        {...(resizable({ ofTheView: true, facts: O.some(headingFactsOf(header)) })
          ? { resize: resizeOf(slot, column.label) }
          : {})}
      >
        <DataTableColumnHeader {...header} />
      </DataTableHead>
    )
  })
  // A list that holds no rows has nothing to search, filter or sort: no toolbar, as today's held list.
  const toolbar =
    props.held === 0 ? null : (
      <DataTableToolbar
        search={
          <BoundSearch query={binding.query} placeholder={binding.words.search} />
        }
        filtered={filtered}
        onReset={() => setQuery(clearAll(query))}
        viewOptions={
          <React.Suspense
            fallback={
              <StandIn icon={<Settings2 className="text-muted-foreground" />} label="View" className="ms-auto" />
            }
          >
            <LazyViewOptions
              columns={A.filterMap(view.columns, (entry) =>
                A.contains(binding.alwaysShown, entry.property)
                  ? Result.failVoid
                  : columnNamed(binding, entry.property).pipe(O.map(column => ({
    id: entry.property,
    label: column.label,
    shown: !entry.hidden,
    run: runOf(view, opened, entry.property)
})), Result.fromOption(() => undefined))
              )}
              onToggle={(id) =>
                O.match(
                  A.findFirst(view.columns, (entry) => entry.property === id),
                  { onNone: () => undefined, onSome: (entry) => setView(toggleColumn(view, entry.property)) }
                )
              }
              onReorder={(listed) =>
                O.map(reorderColumns(view, opened, A.map(listed, (id) => PropertyApiName.make(id))), (next) => setView(next))
              }
              coverage={{ label: totalsWords.coverage, on: view.coverage, onSwitch: () => setView(switchCoverage(view)) }}
              typeIcons={{
                label: columnWords.typeIcons,
                on: view.typeIcons,
                onSwitch: () => setView(switchTypeIcons(view))
              }}
              {...(laidOutApart(view, opened) ? { onReset: () => setView(resetColumns(view, opened)) } : {})}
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
            columnNamed(binding, name).pipe(O.map(column => (<StandIn key={name} icon={<CirclePlus className="text-muted-foreground"/>} label={column.label}/>)), Result.fromOption(() => undefined))
          )}
        >
          <LazyRangeStrip table={binding} />
        </React.Suspense>
        {/* Cards have no headings to sort by: on a phone the Sort menu orders them, as on Items. */}
        <React.Suspense fallback={<StandIn icon={<ArrowDownUp className="text-muted-foreground" />} label="Sort" />}>
          <LazySortMenu table={{ ...binding, columns: ordered }} />
        </React.Suspense>
        <React.Suspense fallback={<StandIn icon={<ListFilter className="text-muted-foreground" />} label="Filter" />}>
          <LazyFilterMenu table={said} />
        </React.Suspense>
        {/* An addition after today's Sort and Filter: the Group menu (View stays last, as today's). */}
        <React.Suspense
          fallback={
            // Drawn as the menu draws it: its icon alone while nothing is grouped (`groupIconAlone`).
            groupIconAlone(view.groupBy) ? (
              <Button variant="outline" size="icon" disabled aria-label={groupWords.group}>
                <ListTree className="text-muted-foreground" />
              </Button>
            ) : (
              <StandIn icon={<ListTree className="text-muted-foreground" />} label={groupWords.group} />
            )
          }
        >
          <LazyGroupMenu columns={ordered} view={binding.view} />
        </React.Suspense>
      </DataTableToolbar>
    )
  // The line under the toolbar: what the last save or undo did. Nothing, and no room, until the first.
  const lineBar = O.match(props.edit, { onNone: () => null, onSome: ({ kit }) => <EditLineBar kit={kit} /> })
  const empty =
    props.held === 0 ? (
      binding.words.none
    ) : (
      <NoMatch
        noneMatch={binding.words.noneMatch}
        search={query.search}
        filtered={O.isSome(query.where) || A.isReadonlyArrayNonEmpty(query.within)}
        onClear={() => setQuery(setSearch(query, ""))}
      />
    )
  const drawn = (slot: Slot<Row>, row: Row): React.ReactNode =>
    slot.kind === "Display" ? slot.display.cell(row) : cellContent(binding, slot.column, row, reading)
  const isBlank = (slot: Slot<Row>, row: Row): boolean =>
    slot.kind === "Display" ? slot.display.blank(row) : Drawn.$is("Blank")(slot.column.draw(row, reading))
  // The calculation chosen under a column, when the column offers it (an address's other choice is refused there).
  const chosenOf = (column: ResolvedColumn<Row>): O.Option<Calculation> =>
    A.findFirst(view.columns, entry => entry.property === column.property.name).pipe(O.flatMap(entry => entry.total), O.filter(total => offers(column, total)))
  const resultOf = (column: ResolvedColumn<Row>): O.Option<TotalValue> =>
    O.flatMap(summary, (found) =>
      O.map(
        A.findFirst(found.totals, (total) => total.property === column.property.name),
        (total) => total.result
      )
    )
  const count = rowCount(props.rows.length, binding.words.noun, reading)
  // Where the title column is drawn: a card's heading, a group's button and the totals' row count follow it, wherever
  // it was moved or pinned (decided: a group's name and the row count sit under the Name column).
  const titleIndex = titleAt(
    A.map(slots, (slot) => (slot.kind === "Property" ? O.some(slot.column.property.name) : O.none())),
    binding.metadata.objectType.titleProperty
  )
  // The totals row: under each column of the row its calculation's menu and result; the row count under the title
  // column while nothing is chosen there (a calculation chosen under it takes its place, as it did under the first
  // column); nothing under a column the screen draws.
  // Two lines high once any column of the row has a calculation chosen: its name on the line above its result.
  const twoLines = A.some(slots, (slot) => slot.kind === "Property" && O.isSome(chosenOf(slot.column)))
  const foot = A.map(slots, (slot, index) => (
    <DataTableFootCell key={slot.id} column={place(slot)}>
      {slot.kind === "Display" ? (
        isTitleColumn(titleIndex, index) ? count : null
      ) : (
        <DataTableTotal
          label={slot.column.label}
          offered={calculationsOf(slot.column.metrics)}
          chosen={chosenOf(slot.column)}
          result={O.match(chosenOf(slot.column), {
            onNone: () => (isTitleColumn(titleIndex, index) ? O.some<React.ReactNode>(count) : O.none()),
            onSome: () => O.map(resultOf(slot.column), (result): React.ReactNode => totalContent(slot.column, result, reading))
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
  // The coverage line, when it is on: under each column of the row, how many of the rows hold a value in it.
  const subhead = view.coverage
    ? A.map(slots, (slot) => (
        <DataTableSubhead
          key={slot.id}
          column={place(slot)}
          end={slot.kind === "Property" && alignsRight(slot.column.property.definition.dataType)}
        >
          {slot.kind === "Display"
            ? null
            : summary.pipe(O.flatMap(found => O.map(A.findFirst(found.coverage, entry => entry.property === slot.column.property.name), entry => `${formatWhole(entry.filled, reading.formatters)} ${totalsWords.of} ${formatWhole(found.rows, reading.formatters)}`)), O.getOrNull)}
        </DataTableSubhead>
      ))
    : undefined
  // On a phone the totals read as one block after the cards: the row count, then each calculation chosen, in the
  // column's format, each at the end of its line. The block reads them; the menus that choose them are under the
  // table's columns.
  const phoneTotals = A.getSomes(
    A.map(slots, (slot) =>
      slot.kind === "Display"
        ? O.none()
        : O.map(
            O.all({ calculation: chosenOf(slot.column), result: resultOf(slot.column) }),
            ({ calculation, result }) => ({
              id: slot.id,
              label: `${slot.column.label} · ${totalsWords.calculations[calculation]}`,
              // A total is a figure, or the words for why there is none: at the line's end, as the cards' numbers are.
              content: <div className="text-end tabular-nums">{totalContent(slot.column, result, reading)}</div>
            })
          )
    )
  )
  // The rows grouped, when the view groups them and the summary has its groups: each group's row, then (when open) its
  // inner groups or its rows, in the query's order; else every row in that order.
  const placed = HashMap.fromIterable(A.map(props.rows, (row, at) => [binding.rowKey(row), { row, at }] as const))
  const queryOrder = Order.mapInput(N.Order, (found: { readonly at: number }) => found.at)
  const rowsOf = (node: GroupNode): ReadonlyArray<Row> =>
    A.map(
      A.sort(
        A.filterMap(node.rows, (key) => placed.pipe(HashMap.get(key), Result.fromOption(() => undefined))),
        queryOrder
      ),
      (found) => found.row
    )
  const entriesOf = (nodes: ReadonlyArray<GroupNode>, above: ReadonlyArray<string>, depth: number): ReadonlyArray<Entry<Row>> =>
    A.flatMap(nodes, (node) => {
      const path = pathOf(above, node.key)
      const open = !isClosed(view, path)
      const inner: ReadonlyArray<Entry<Row>> = !open
        ? []
        : A.isReadonlyArrayNonEmpty(node.groups)
          ? entriesOf(node.groups, path, depth + 1)
          : A.map(rowsOf(node), (row): Entry<Row> => ({ kind: "Row", row }))
      return A.prepend(inner, { kind: "Group", node, path, depth, open })
    })
  const grouping = A.isReadonlyArrayNonEmpty(view.groupBy)
    ? summary.pipe(O.map(found => found.groups), O.filter(A.isReadonlyArrayNonEmpty))
    : O.none()
  const queried: ReadonlyArray<Entry<Row>> = O.match(grouping, {
    onNone: () => A.map(props.rows, (row): Entry<Row> => ({ kind: "Row", row })),
    onSome: (nodes) => entriesOf(nodes, [], 0)
  })
  // The edited row held where it was while focus is in it (decided), drawn as the table holds it now: as the query
  // has it, or as the table holds it outside the query, or as it was when it is no longer held at all.
  const entryKey = (entry: Entry<Row>): O.Option<string> =>
    entry.kind === "Row" ? O.some(binding.rowKey(entry.row)) : O.none()
  const isKey = (key: string) => (row: Row) => binding.rowKey(row) === key
  const holding = O.map(hold, (held) => ({
    held,
    row: A.findFirst(props.rows, isKey(held.key)).pipe(
      O.orElse(() => A.findFirst(all, isKey(held.key))),
      O.getOrElse(() => held.item)
    )
  }))
  const entries: ReadonlyArray<Entry<Row>> = O.match(holding, {
    onNone: () => queried,
    onSome: ({ held, row }) =>
      holdInPlace({ items: queried, held: { key: held.key, index: held.index, item: { kind: "Row", row } }, keyOf: entryKey })
  })
  // The group a line is in: the nearest group heading above it.
  const groupAbove = (list: ReadonlyArray<Entry<Row>>, index: number) =>
    A.findLast(A.take(list, index), (entry) => entry.kind === "Group").pipe(
      O.flatMap((entry) => (entry.kind === "Group" ? O.some(entry) : O.none()))
    )
  // A group's value in its column's words, as its heading says it ("components"), else as the group holds it.
  const groupSaid = (group: Extract<Entry<Row>, { readonly kind: "Group" }>): string => {
    const text = A.lastNonEmpty(group.path)
    return Str.isEmpty(text)
      ? queryWords.notSet
      : columnNamed(binding, group.node.property).pipe(
          O.flatMap((column) => column.words),
          O.flatMap((say) => say(text)),
          O.getOrElse(() => text)
        )
  }
  // What the quiet line under the held row says it will do when focus leaves it.
  const heldNote = O.flatMap(holding, ({ held }) => {
    const indexNow = A.findFirstIndex(queried, (entry) => O.exists(entryKey(entry), (key) => key === held.key))
    return O.map(
      heldMove({
        inTable: A.some(all, isKey(held.key)),
        inQuery: A.some(props.rows, isKey(held.key)),
        groupThen: A.findFirstIndex(entries, (entry) => O.exists(entryKey(entry), (key) => key === held.key)).pipe(
          O.flatMap((index) => groupAbove(entries, index)),
          O.map((group) => groupLine(group.path))
        ),
        groupNow: indexNow.pipe(
          O.flatMap((index) => groupAbove(queried, index)),
          O.map((group) => ({ line: groupLine(group.path), words: groupSaid(group) }))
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
                if (entry.kind === "Row") setHold(O.some({ key, index, item: entry.row }))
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
  const toggleOf = (entry: Extract<Entry<Row>, { readonly kind: "Group" }>) => {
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
        count={rowCount(entry.node.count, binding.words.noun, reading)}
        open={entry.open}
        onToggle={() => setView(toggleGroup(view, entry.path))}
      />
    )
  }
  // Under each column of a group's row, the totals row's calculation over the group's rows.
  const subtotalOf = (node: GroupNode, slot: Slot<Row>): React.ReactNode =>
    slot.kind === "Display"
      ? null
      : chosenOf(slot.column).pipe(O.flatMap(() => O.map(A.findFirst(node.subtotals, total => total.property === slot.column.property.name), total => totalContent(slot.column, total.result, reading))), O.getOrNull)
  // A card's heading is the table's title column where it is shown, else the first column drawn (`titleAt`); its lines
  // are the other columns in the table's order, so a moved or pinned column moves its line and never becomes the
  // heading (decided: a card's heading stays the name and its lines follow the order).
  const headingSlot = titleColumnIn(slots, titleIndex)
  const card = (row: Row): CardRow => ({
    key: binding.rowKey(row),
    heading: O.match(headingSlot, { onNone: () => null, onSome: (slot) => drawn(slot, row) }),
    lines: A.filterMap(A.filter(slots, (slot) => !O.exists(headingSlot, (heading) => heading.id === slot.id)), (slot) =>
      isBlank(slot, row)
        ? Result.failVoid
        : Result.succeed({
            id: slot.id,
            label: slot.kind === "Display" ? slot.display.label : slot.column.label,
            content: drawn(slot, row)
          })
    )
  })
  // The body's lines for the frame, which draws them all or, for a long list, those near the view.
  const lineOf = (entry: Entry<Row>): string =>
    entry.kind === "Group" ? groupLine(entry.path) : itemLine(binding.rowKey(entry.row))
  const drawEntry = (entry: Entry<Row>, rowIndex: number | undefined): React.ReactNode =>
    entry.kind === "Group" ? (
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
        end={A.map(slots, (slot) => slot.kind === "Property" && alignsRight(slot.column.property.definition.dataType))}
      />
    ) : (
      <React.Fragment key={binding.rowKey(entry.row)}>
      <DataTableRow line={lineOf(entry)} rowIndex={rowIndex}>
        {A.map(slots, (slot) => {
          const row = entry.row
          const refused =
            slot.kind === "Property" &&
            (Drawn.$is("Mismatch")(slot.column.draw(row, reading)) ||
              Drawn.$is("Missing")(slot.column.draw(row, reading)) ||
              Drawn.$is("Refused")(slot.column.draw(row, reading)))
          return (
            <DataTableCell key={slot.id} column={place(slot)} refused={refused}>
              {slot.kind === "Property" && ColumnAccess.is.Edits(slot.column.access)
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
  // Each line's kind and key worked out once a draw, and each line drawn once: a long body drawn again as it scrolls
  // gets the same element for a line it already drew, which React does not draw again.
  const kinds = A.map(entries, (entry) => (entry.kind === "Group" ? ("Group" as const) : ("Item" as const)))
  const keys = A.map(entries, lineOf)
  const drawnLines = MutableHashMap.empty<number, React.ReactNode>()
  const lines: DataTableLines = {
    count: entries.length,
    kindOf: (index) => kinds[index] ?? "Item",
    keyOf: (index) => keys[index] ?? "",
    openOf: (index) => O.exists(A.get(entries, index), (entry) => entry.kind === "Group" && entry.open),
    draw: dual(2, (index: number, rowIndex: number | undefined): React.ReactNode =>
      drawnLines.pipe(MutableHashMap.get(index), O.getOrElse(() => {
    const element = O.match(A.get(entries, index), {
        onNone: () => null,
        onSome: entry => drawEntry(entry, rowIndex)
    });
    MutableHashMap.set(drawnLines, index, element);
    return element;
})))
  }
  if (narrow)
    return (
      // As narrow as a phone: the rows as cards, the toolbar above them; the cards span the page's gutters.
      <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
        {toolbar === null ? null : (
          <div className="px-3 pb-2">
            {toolbar}
            {lineBar}
          </div>
        )}
        <DataTableCards
          label={binding.label}
          empty={empty}
          after={{ heading: count, lines: phoneTotals }}
          // Decided (a phone's cards are not windowed, and the cost is recorded): the cards draw every line, never a
          // window of them, so a long list (15,035 cards on Long) is drawn whole; its cost is in the experiment's note.
          rows={A.map(
            entries,
            (entry): CardRow | CardGroup =>
              entry.kind === "Row"
                ? card(entry.row)
                : { key: groupLine(entry.path), depth: entry.depth, heading: toggleOf(entry) }
          )}
        />
      </div>
    )
  return (
    <DataTable
      label={binding.label}
      toolbar={
        toolbar === null ? null : (
          <>
            {toolbar}
            {lineBar}
          </>
        )
      }
      {...O.match(edit, { onNone: () => ({}), onSome: (found) => ({ edit: found }) })}
      grid={marksAnEdit(binding.columns)}
      columns={A.map(slots, place)}
      head={head}
      foot={foot}
      {...(subhead === undefined ? {} : { subhead })}
      {...(A.isReadonlyArrayEmpty(props.rows) ? {} : { lines })}
      className="min-h-0 flex-1"
    >
      {A.isReadonlyArrayEmpty(props.rows) ? <DataTableEmpty columns={slots.length}>{empty}</DataTableEmpty> : null}
    </DataTable>
  )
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
          columnNamed(binding, property).pipe(O.map(column => column.label), Result.fromOption(() => undefined))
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
  return <DerivedTable binding={props.binding} rows={props.rows} held={props.held} edit={O.some({ kit, access })} reading={props.reading} />
}

// The table drawn at the clock's moment, in the reader's language: until the clock first answers, the skeleton the table shows while its rows
// load, never a cell drawn at a made-up time.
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
          onSome: (kit) => <EditingTable binding={props.binding} rows={props.rows} held={props.held} kit={kit} reading={reading} />
        })
    })
  )
}

const BoundTable = <Row,>(props: {
  readonly binding: TableBinding<Row>
  readonly failed: React.ReactNode
  readonly after?: React.ReactNode
}) => {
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
const CountLine = <Row,>(props: { readonly binding: TableBinding<Row>; readonly failed: string }) =>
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
                <BoundTable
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
                <BoundTable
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
