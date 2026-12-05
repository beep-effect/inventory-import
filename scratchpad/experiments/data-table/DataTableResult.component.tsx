/**
 * The derived table and its controls, drawn from the active binding.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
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

import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { PageHeaderLine } from "@inventory/ui/PageHeader.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"

import type { DisplayColumn, TableBinding } from "./DerivedTable.binding.ts"
import { HeadingMode } from "./DerivedTable.binding.ts"
import { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "./core/Ordering/Ordering.model.ts"
import * as Cell from "./primitives/Cell.component.tsx"
import { alignsRight, formatCount, formatWhole } from "./primitives/CellFormat.rules.ts"
import type { DragStart } from "./primitives/ColumnResize.atoms.ts"
import { resizeDraftOf } from "./primitives/ColumnResize.atoms.ts"
import { columnWords } from "./primitives/ColumnWords.data.ts"
import { heldLetGoSentence } from "./primitives/ColumnWords.rules.ts"
import type { ColumnResize, DataTableLines } from "./primitives/DataTable.component.tsx"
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
} from "./primitives/DataTable.component.tsx"
import type { CardGroup, CardRow } from "./primitives/DataTableCards.component.tsx"
import { DataTableCards } from "./primitives/DataTableCards.component.tsx"
import type { DataTableColumnHeaderProps, HeadingFormats } from "./primitives/DataTableColumnHeader.component.tsx"
import { DataTableColumnHeader } from "./primitives/DataTableColumnHeader.component.tsx"
import type { FacetOption } from "./primitives/DataTableFacetedFilter.component.tsx"
import { DataTableFacetedFilter } from "./primitives/DataTableFacetedFilter.component.tsx"
import { DataTableToolbar } from "./primitives/DataTableToolbar.component.tsx"
import { DataTableTotal } from "./primitives/DataTableTotal.component.tsx"
import { groupLine, itemLine } from "./primitives/GridMove.rules.ts"
import { GridLine } from "./primitives/GridMove.ts"
import { groupIconAlone } from "./primitives/GroupMenu.rules.ts"
import { groupWords } from "./primitives/GroupWords.data.ts"
import { headingFactsOf, resizable } from "./primitives/HeadingMenu.rules.ts"
import { queryWords } from "./primitives/QueryWords.data.ts"
import type { CountNoun } from "./primitives/QueryWords.rules.ts"
import { countSentence } from "./primitives/QueryWords.rules.ts"
import { RefusalNote } from "./primitives/RefusalNote.component.tsx"
import { SearchScope } from "./primitives/Search.atoms.ts"
import { TableSearch } from "./primitives/TableSearch.component.tsx"
import { totalsWords } from "./primitives/TotalsWords.data.ts"
import { typeIcon } from "./primitives/TypeIcon.rules.ts"
import { Facet } from "./table/Facet.ts"
import { withFormat, withFormats } from "./table/FormatChoice.rules.ts"
import { FormatChoiceId } from "./table/FormatChoice.ts"
import { groups, pathOf } from "./table/Group.rules.ts"
import type { GroupPath } from "./table/Group.ts"
import { drawKey } from "./table/GroupHeading.rules.ts"
import { Drawn } from "./table/Kit.ts"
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
} from "./table/QueryEdit.rules.ts"
import { QueryRefused } from "./table/QueryRefused.ts"
import type { ResolvedColumn } from "./table/Resolve.ts"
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
  widthRange,
  widthStep
} from "./table/TableView.rules.ts"
import type { ColumnPin, TableView } from "./table/TableView.ts"
import { titleAt } from "./table/TitleColumn.rules.ts"
import { calculationsOf, offers } from "./table/TotalChoice.rules.ts"
import type { Calculation, GroupNode, TableSummary } from "./table/Totals.ts"
import { TotalValue } from "./table/Totals.ts"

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
const viewOptions = loadChunk(() => import("./primitives/DataTableViewOptions.component.tsx")).pipe(
  Effect.map((module) => module.DataTableViewOptions)
)

// A menu's place while its code loads: today's `FilterStandIn`, the button it will be, disabled.
const StandIn = (props: { readonly icon: React.ReactNode; readonly label: string; readonly className?: string }) => (
  <Button variant="outline" disabled {...(props.className === undefined ? {} : { className: props.className })}>
    {props.icon}
    {props.label}
  </Button>
)

const columnNamed: {
  (name: string): <Row>(binding: TableBinding<Row>) => O.Option<ResolvedColumn<Row>>
  <Row>(binding: TableBinding<Row>, name: string): O.Option<ResolvedColumn<Row>>
} = dual(2, <Row,>(binding: TableBinding<Row>, name: string): O.Option<ResolvedColumn<Row>> =>
  A.findFirst(binding.columns, (column) => column.property.name === name)
)

const wordsFor: {
  (value: unknown): <Row>(column: O.Option<ResolvedColumn<Row>>) => string
  <Row>(column: O.Option<ResolvedColumn<Row>>, value: unknown): string
} = dual(2, <Row,>(column: O.Option<ResolvedColumn<Row>>, value: unknown): string => {
  const words = O.flatMap(
    O.flatMap(column, (found) => found.words),
    (say) => say(value)
  )
  return O.isSome(words) ? words.value : String(value)
})

// The search box, over the query's search.
const BoundSearch = (props: { readonly placeholder: string }) => {
  const searched = useAtomValue(SearchScope.use())
  const narrow = useAtomValue(isNarrow)
  return (
    <TableSearch
      table={searched}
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
  const facet = O.filter(
    O.flatMap(
      AsyncResult.value(facets),
      A.findFirst((found) => found.property === props.property)
    ),
    Facet.guards.Values
  )
  const values = A.flatMap(O.toArray(facet), (found) => found.values)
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
        count: O.isSome(facet) ? facet.value.blank : undefined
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

// What a cell holds, set as today's Items cells set it: numbers at the end in figures that line up, the title in
// semibold with the whole title on hover.
const cellContent: {
  <Row>(column: ResolvedColumn<Row>, row: Row): (binding: TableBinding<Row>) => React.ReactNode
  <Row>(binding: TableBinding<Row>, column: ResolvedColumn<Row>, row: Row): React.ReactNode
} = dual(3, <Row,>(binding: TableBinding<Row>, column: ResolvedColumn<Row>, row: Row): React.ReactNode => {
  const drawn = column.draw(row)
  const inner = Drawn.$match(drawn, {
    Blank: () => <Cell.CellBlank />,
    Missing: () => <Cell.CellMissing />,
    Shown: ({ element }) => element,
    Mismatch: ({ expected }) => <Cell.CellMismatch expected={expected} />,
    Refused: ({ reason, text }) => <Cell.CellRefused reason={reason} text={text} />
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
})

// A drawn value as a cell says it: what it shows, or why not.
const drawnContent = (drawn: Drawn): React.ReactNode =>
  Drawn.$match(drawn, {
    Blank: () => null,
    Missing: () => <Cell.CellMissing />,
    Shown: ({ element }) => element,
    Mismatch: ({ expected }) => <Cell.CellMismatch expected={expected} />,
    Refused: ({ reason, text }) => <Cell.CellRefused reason={reason} text={text} />
  })

// What a calculation gave, as its cell reads it: a count in plain figures (PT5, `formatCount`: "133 of 155" for Filled), a value in the
// column's format (the chosen one, else its own), or why there is no number, muted.
const totalContent: {
  (result: TotalValue): <Row>(column: ResolvedColumn<Row>) => React.ReactNode
  <Row>(column: ResolvedColumn<Row>, result: TotalValue): React.ReactNode
} = dual(2, <Row,>(column: ResolvedColumn<Row>, result: TotalValue): React.ReactNode =>
  TotalValue.match(result, {
    Counted: ({ count, of }) =>
      O.match(of, {
        onNone: () => formatCount(count),
        onSome: (rows) => `${formatCount(count)} ${totalsWords.of} ${formatCount(rows)}`
      }),
    Value: ({ value, as, unit }) => drawnContent(column.drawTotal(value, as, O.none(), unit)),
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
    readonly column: ResolvedColumn<Row>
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

// The shown columns in their places: the view's at their widths, then the display-only ones, each held where it says.
const useSlots = <Row,>(binding: TableBinding<Row>) => {
  const room = useAtomValue(contentWidth)
  const displayWidth = A.reduce(binding.display, 0, (sum, display) => sum + display.width)
  // The held columns this frame can keep: in a frame too narrow for them, the last ones a person held scroll with the
  // rest, then the definition's (`heldInRoom`, said by `HeldLetGo`).
  const view = heldInRoom(
    useAtomValue(binding.view),
    useAtomValue(binding.opened),
    room - binding.around - displayWidth
  ).view
  // A column being sized is drawn at its width now; the view takes it when the gesture ends.
  const draft = useAtomValue(resizeDraftOf(binding.id))
  const properties = A.filterMap(
    A.zip(shownWidths(view, room - displayWidth, binding.around), shownColumns(view)),
    ([[property, width], shown]) =>
      Result.fromOption(
        O.map(columnNamed(binding, property), (column): Slot<Row> =>
          Slot.Property<Row>({
            id: property,
            width: O.match(
              O.filter(draft, (sizing) => sizing.column === property),
              {
                onSome: (sizing) => sizing.width,
                onNone: () => width
              }
            ),
            pin: shown.pin,
            column: withFormat(column, shown.format)
          })
        ),
        () => undefined
      )
  )
  return placeHeld(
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
          Slot.$is("Property")(slot) && alignsRight(slot.column.property.definition.dataType)
            ? { label: O.some(slot.column.label), width: slot.width, align: "right" as const }
            : { label: O.some(Slot.$is("Property")(slot) ? slot.column.label : slot.display.label), width: slot.width }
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
}) => {
  const binding = props.binding
  const query = useAtomValue(binding.query)
  const setQuery = useAtomSet(binding.query)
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
      onStart: ({ x, frame }) => {
        const shape = { before: widthsBefore, after: widthsAfter, frame }
        setDraft(
          O.some({
            column: slot.id,
            width: slot.width,
            from: slot.width,
            drag: O.some({ x, edge: drawnEdge({ ...shape, own: slot.width }), frame: shape })
          })
        )
      },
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
  const filtered = O.isSome(query.where) || Str.isNonEmpty(query.search) || A.isReadonlyArrayNonEmpty(query.within)
  const place = (slot: Slot<Row> & { readonly offset: number }) => ({
    id: slot.id,
    width: slot.width,
    pin: slot.pin,
    offset: slot.offset
  })
  const head = A.map(slots, (slot) => {
    if (Slot.$is("Display")(slot))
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
    const mode = R.get(binding.headings, name)
    const kind = O.isSome(mode) ? mode.value : HeadingMode.Enum.Label
    // The Format submenu: each choice beside the column's first value of the shown rows drawn in it, worked out here
    // so that no row reaches the heading.
    const original = columnNamed(binding, name)
    const own = O.isSome(original) ? original.value : column
    const firstShown = A.findFirst(props.rows, (row) => Drawn.$is("Shown")(own.draw(row)))
    const formats = (): HeadingFormats => ({
      options: A.map(own.formats, (choice) => ({
        id: choice.id,
        words: choice.words,
        preview: O.flatMap(firstShown, (row) => own.previewAs(row, choice.rule))
      })),
      chosen: O.flatMap(
        A.findFirst(view.columns, (entry) => entry.property === name),
        (entry) => entry.format
      ),
      defaultPreview: O.flatMap(firstShown, (row) => {
        const drawn = own.draw(row)
        return Drawn.$is("Shown")(drawn) ? O.some(drawn.element) : O.none()
      }),
      onChoose: (id) => setView(chooseFormat(view, PropertyApiName.make(name), O.map(id, FormatChoiceId.make)))
    })
    const sorted = O.filter(first, (key) => key.property === name)
    const ariaSort = O.isSome(sorted)
      ? O.contains(sorted.value.direction, "Desc")
        ? "descending"
        : "ascending"
      : undefined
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
          <SearchScope.Provider value={binding.query}>
            <BoundSearch placeholder={binding.words.search} />
          </SearchScope.Provider>
        }
        filtered={filtered}
        onReset={() => setQuery(clearAll(query))}
        viewOptions={
          <React.Suspense
            fallback={
              <StandIn icon={<Settings2 className="text-muted-foreground" />} label="View" className="ms-auto" />
            }
          >
            <LazyScreen
              screen={viewOptions}
              props={{
                columns: A.filterMap(view.columns, (entry) =>
                  A.contains(binding.alwaysShown, entry.property)
                    ? Result.failVoid
                    : Result.fromOption(
                        O.map(columnNamed(binding, entry.property), (column) => ({
                          id: entry.property,
                          label: column.label,
                          shown: !entry.hidden,
                          run: runOf(view, opened, entry.property)
                        })),
                        () => undefined
                      )
                ),
                onToggle: (id) =>
                  O.match(
                    A.findFirst(view.columns, (entry) => entry.property === id),
                    { onNone: () => undefined, onSome: (entry) => setView(toggleColumn(view, entry.property)) }
                  ),
                onReorder: (listed) =>
                  O.map(
                    reorderColumns(
                      view,
                      opened,
                      A.map(listed, (id) => PropertyApiName.make(id))
                    ),
                    (next) => setView(next)
                  ),
                coverage: {
                  label: totalsWords.coverage,
                  on: view.coverage,
                  onSwitch: () => setView(switchCoverage(view))
                },
                typeIcons: {
                  label: columnWords.typeIcons,
                  on: view.typeIcons,
                  onSwitch: () => setView(switchTypeIcons(view))
                },
                ...(laidOutApart(view, opened) ? { onReset: () => setView(resetColumns(view, opened)) } : {})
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
            Result.fromOption(
              O.map(columnNamed(binding, name), (column) => (
                <StandIn key={name} icon={<CirclePlus className="text-muted-foreground" />} label={column.label} />
              )),
              () => undefined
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
          <LazyScreen screen={groupMenu} props={{ columns: ordered, view: binding.view }} />
        </React.Suspense>
      </DataTableToolbar>
    )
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
  const drawn: {
    (row: Row): (slot: Slot<Row>) => React.ReactNode
    (slot: Slot<Row>, row: Row): React.ReactNode
  } = dual(2, (slot: Slot<Row>, row: Row): React.ReactNode =>
    Slot.$is("Display")(slot) ? slot.display.cell(row) : cellContent(binding, slot.column, row)
  )
  const isBlank: {
    (row: Row): (slot: Slot<Row>) => boolean
    (slot: Slot<Row>, row: Row): boolean
  } = dual(2, (slot: Slot<Row>, row: Row): boolean =>
    Slot.$is("Display")(slot) ? slot.display.blank(row) : Drawn.$is("Blank")(slot.column.draw(row))
  )
  // The calculation chosen under a column, when the column offers it (an address's other choice is refused there).
  const chosenOf = (column: ResolvedColumn<Row>): O.Option<Calculation> =>
    O.filter(
      O.flatMap(
        A.findFirst(view.columns, (entry) => entry.property === column.property.name),
        (entry) => entry.total
      ),
      (total) => offers(column, total)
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
  const titleIndex = titleAt(
    A.map(slots, (slot) => (Slot.$is("Property")(slot) ? O.some(slot.column.property.name) : O.none())),
    binding.metadata.objectType.titleProperty
  )
  // The totals row: under each column of the row its calculation's menu and result; the row count under the title
  // column while nothing is chosen there (a calculation chosen under it takes its place, as it did under the first
  // column); nothing under a column the screen draws.
  // Two lines high once any column of the row has a calculation chosen: its name on the line above its result.
  const twoLines = A.some(slots, (slot) => Slot.$is("Property")(slot) && O.isSome(chosenOf(slot.column)))
  const foot = A.map(slots, (slot, index) => (
    <DataTableFootCell key={slot.id} column={place(slot)}>
      {Slot.$is("Display")(slot) ? (
        index === titleIndex ? (
          count
        ) : null
      ) : (
        <DataTableTotal
          label={slot.column.label}
          offered={calculationsOf(slot.column.metrics)}
          chosen={chosenOf(slot.column)}
          result={O.match(chosenOf(slot.column), {
            onNone: () => (index === titleIndex ? count : null),
            onSome: () =>
              O.match(resultOf(slot.column), {
                onNone: () => null,
                onSome: (result) => totalContent(slot.column, result)
              })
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
          end={Slot.$is("Property")(slot) && alignsRight(slot.column.property.definition.dataType)}
        >
          {Slot.$is("Display")(slot)
            ? null
            : O.toArray(
                O.flatMap(summary, (found) =>
                  O.map(
                    A.findFirst(found.coverage, (entry) => entry.property === slot.column.property.name),
                    (entry) => `${formatWhole(entry.filled)} ${totalsWords.of} ${formatWhole(found.rows)}`
                  )
                )
              )}
        </DataTableSubhead>
      ))
    : undefined
  // On a phone the totals read as one block after the cards: the row count, then each calculation chosen, in the
  // column's format, each at the end of its line. The block reads them; the menus that choose them are under the
  // table's columns.
  const phoneTotals = A.getSomes(
    A.map(slots, (slot) =>
      Slot.$is("Display")(slot)
        ? O.none()
        : O.map(
            O.all({ calculation: chosenOf(slot.column), result: resultOf(slot.column) }),
            ({ calculation, result }) => ({
              id: slot.id,
              label: `${slot.column.label} · ${totalsWords.calculations[calculation]}`,
              // A total is a figure, or the words for why there is none: at the line's end, as the cards' numbers are.
              content: <div className="text-end tabular-nums">{totalContent(slot.column, result)}</div>
            })
          )
    )
  )
  // The rows grouped, when the view groups them and the summary has its groups: each group's row, then (when open) its
  // inner groups or its rows, in the query's order; else every row in that order.
  const placed = HashMap.fromIterable(A.map(props.rows, (row, at) => [binding.rowKey(row), { row, at }] as const))
  const queryOrder = Order.mapInput(Num.Order, (found: { readonly at: number }) => found.at)
  const rowsOf = (node: GroupNode): ReadonlyArray<Row> =>
    A.map(
      A.sort(
        A.filterMap(node.rows, (key) => Result.fromOption(HashMap.get(placed, key), () => undefined)),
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
  const grouping = A.isReadonlyArrayNonEmpty(view.groupBy)
    ? O.filter(
        O.map(summary, (found) => found.groups),
        A.isReadonlyArrayNonEmpty
      )
    : O.none()
  const entries: ReadonlyArray<Entry<Row>> = O.match(grouping, {
    onNone: () => A.map(props.rows, (row): Entry<Row> => Entry.Row({ row })),
    onSome: (nodes) => entriesOf(nodes, [], 0)
  })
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
        const drawnKey = drawKey(found, entry.node.key)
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
    const content = O.flatMap(chosenOf(slot.column), () =>
      O.map(
        A.findFirst(node.subtotals, (total) => total.property === slot.column.property.name),
        (total) => totalContent(slot.column, total.result)
      )
    )
    return O.isSome(content) ? content.value : null
  })
  // A card's heading is the table's title column where it is shown, else the first column drawn (`titleAt`); its lines
  // are the other columns in the table's order, so a moved or pinned column moves its line and never becomes the
  // heading (decided: a card's heading stays the name and its lines follow the order).
  const headingSlot = A.get(slots, titleIndex)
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
      <DataTableRow key={binding.rowKey(entry.row)} line={lineOf(entry)} rowIndex={rowIndex}>
        {A.map(slots, (slot) => {
          const row = entry.row
          const refused =
            Slot.$is("Property")(slot) &&
            (Drawn.$is("Mismatch")(slot.column.draw(row)) ||
              Drawn.$is("Missing")(slot.column.draw(row)) ||
              Drawn.$is("Refused")(slot.column.draw(row)))
          return (
            <DataTableCell key={slot.id} column={place(slot)} refused={refused}>
              {drawn(slot, row)}
            </DataTableCell>
          )
        })}
      </DataTableRow>
    )
  )
  // Each line's kind and key worked out once a draw, and each line drawn once: a long body drawn again as it scrolls
  // gets the same element for a line it already drew, which React does not draw again.
  const drawnLines = MutableHashMap.empty<number, React.ReactNode>()
  const lines: DataTableLines = {
    outline: A.map(entries, (entry) =>
      Entry.$is("Group")(entry)
        ? GridLine.cases.Group.make({ key: lineOf(entry), open: entry.open })
        : GridLine.cases.Item.make({ key: lineOf(entry) })
    ),
    draw: ({ index, rowIndex }) => {
      const cached = MutableHashMap.get(drawnLines, index)
      if (O.isSome(cached)) return cached.value
      const element = O.match(A.get(entries, index), {
        onNone: () => null,
        onSome: (entry) => drawEntry(entry, rowIndex)
      })
      MutableHashMap.set(drawnLines, index, element)
      return element
    }
  }
  if (narrow)
    return (
      // As narrow as a phone: the rows as cards, the toolbar above them; the cards span the page's gutters.
      <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
        {props.held > 0 && <div className="px-3 pb-2">{toolbar}</div>}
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
  return (
    <DataTable
      label={binding.label}
      toolbar={toolbar}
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
          Result.fromOption(
            O.map(columnNamed(binding, property), (column) => column.label),
            () => undefined
          )
        )
      )}
    </p>
  )
}

// A derived table with its rows: the skeleton while they load, a refused query's note over every row, then the table.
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
                onSuccess: ({ value }) => <DerivedTable binding={binding} rows={value} held={value.length} />
              })}
            </>
          ) : (
            props.failed
          ),
        onDefect: () => props.failed,
        onSuccess: ({ value }) => (
          <>
            <DerivedTable binding={binding} rows={value.rows} held={value.held} />
            {props.after}
          </>
        )
      })}
    </div>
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
