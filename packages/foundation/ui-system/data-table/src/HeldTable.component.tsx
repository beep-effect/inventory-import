/**
 * The table for a held list: the search, Reset, the quick filters with their counts, the slider and calendar filters,
 * the Sort, Filter and Group menus and View in its toolbar; a menu on each heading; a totals row held at the foot and a
 * coverage line under the headings; the rows grouped from the Group menu or a heading; editing in the cells where the
 * binding offers it; and on a phone, cards. Each list of the app (People, a review's rows) draws its binding with it.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { ColumnAccess } from "@beep/table-schema/Edit"
import { Facet } from "@beep/table-schema/Facet"
import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import type { GroupPath } from "@beep/table-schema/Group"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { QueryRefused } from "@beep/table-schema/QueryRefused"
import type { TableQuery } from "@beep/table-schema/TableQuery"
import type { TableView } from "@beep/table-schema/TableView"
import type { Calculation, GroupNode, TableSummary } from "@beep/table-schema/Totals"
import { TotalValue } from "@beep/table-schema/Totals"

import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Button } from "@inventory/ui/components/button"
import { useDirection } from "@inventory/ui/components/direction"
import { TableCell, TableRow } from "@inventory/ui/components/table"

import { CellBlank, CellMismatch, CellMissing, CellRefused } from "./Cell.component.tsx"
import type { CellEditKit } from "./CellEdit.atoms.ts"
import { alignsRight, formatCount, formatWhole } from "./CellFormat.rules.ts"
import { clock } from "./Clock.atoms.ts"
import type { ResizeDraft } from "./ColumnResize.atoms.ts"
import { resizeDraftOf } from "./ColumnResize.atoms.ts"
import { columnWords } from "./ColumnWords.data.ts"
import { heldLetGoSentence } from "./ColumnWords.rules.ts"
import type { ColumnResize, DataTableLines, DataTableProps, FrameColumn } from "./DataTable.component.tsx"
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
} from "./DataTable.component.tsx"
import type { CardGroup, CardLine, CardRow } from "./DataTableCards.component.tsx"
import { DataTableCards } from "./DataTableCards.component.tsx"
import type { DataTableColumnHeaderProps, HeadingFormats } from "./DataTableColumnHeader.component.tsx"
import { DataTableColumnHeader } from "./DataTableColumnHeader.component.tsx"
import { headingFactsOf } from "./DataTableColumnHeader.rules.ts"
import type { FacetOption } from "./DataTableFacetedFilter.component.tsx"
import { DataTableFacetedFilter } from "./DataTableFacetedFilter.component.tsx"
import { searchTextOf } from "./DataTableSearch.atoms.ts"
import { DataTableSearch } from "./DataTableSearch.component.tsx"
import { DataTableToolbar } from "./DataTableToolbar.component.tsx"
import { DataTableTotal } from "./DataTableTotal.component.tsx"
import { DataTableViewOptions } from "./DataTableViewOptions.component.tsx"
import { marksAnEdit } from "./Definition.rules.ts"
import { EditLineBar } from "./EditLineBar.component.tsx"
import { EditableCell } from "./EditableCell.component.tsx"
import { withFormat, withFormats } from "./FormatChoice.rules.ts"
import type { ReaderSettings } from "./Formatted.rules.ts"
import { readerSettings } from "./Formatted.rules.ts"
import { groupLine, itemLine, rowKeyOfLine } from "./GridMove.rules.ts"
import { groups, pathOf } from "./Group.rules.ts"
import { drawKey } from "./GroupHeading.rules.ts"
import { resizable } from "./HeadingMenu.rules.ts"
import { HeldEntry, HeldSlot } from "./HeldLine.rules.ts"
import type { HeldTableBinding, HeldTableWords } from "./HeldTable.rules.ts"
import {
  HeldTableMenusFilter,
  HeldTableMenusGroup,
  HeldTableMenusRangeStrip,
  HeldTableMenusSort
} from "./HeldTableMenus.component.tsx"
import type { Held } from "./HoldInPlace.rules.ts"
import { heldMove, heldMoveSentence, holdInPlace } from "./HoldInPlace.rules.ts"
import { Drawn } from "./Kit.rules.ts"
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
} from "./QueryEdit.rules.ts"
import { queryWords } from "./QueryWords.data.ts"
import type { CountNoun } from "./QueryWords.rules.ts"
import { countSentence } from "./QueryWords.rules.ts"
import { RefusalNote } from "./RefusalNote.component.tsx"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { saidOf } from "./Said.rules.ts"
import { widthStep } from "./TableView.data.ts"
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
  resizeInRoom,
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
} from "./TableView.rules.ts"
import { isTitleColumn, titleAt, titleColumnIn } from "./TitleColumn.rules.ts"
import { calculationsOf, offers } from "./TotalChoice.rules.ts"
import { totalsWords } from "./TotalsWords.data.ts"
import { typeIcon } from "./TypeIcon.rules.ts"
import type { EditAccess, EditIntent } from "./values/EditorKey.value.ts"
import { EditIntent as Intent } from "./values/EditorKey.value.ts"
import { Level } from "./values/Level.value.ts"

// The key a quick filter's "Not set" entry is ticked by: no value a column holds is written this way.
const notSetKey = "\u0000not-set"

// The longest search the query holds (`SearchText`).
const maxSearch = 200

// A shown column in its place, with its offset from the edge it is held at.
type Placed<Row> = HeldSlot<Row> & { readonly offset: number }

// The column of the table by its property's name.
const columnNamed: {
  (name: string): <Row>(binding: HeldTableBinding<Row>) => O.Option<ResolvedColumn<Row>>
  <Row>(binding: HeldTableBinding<Row>, name: string): O.Option<ResolvedColumn<Row>>
} = dual(2, <Row,>(binding: HeldTableBinding<Row>, name: string): O.Option<ResolvedColumn<Row>> =>
  A.findFirst(binding.columns, (column) => column.property.name === name)
)

// What the room beside the view's columns leaves: the page's width, less what the table cannot use and the display
// columns.
const roomOf: {
  (width: number): <Row>(binding: HeldTableBinding<Row>) => number
  <Row>(binding: HeldTableBinding<Row>, width: number): number
} = dual(
  2,
  <Row,>(binding: HeldTableBinding<Row>, width: number): number =>
    width - binding.around - A.reduce(binding.display, 0, (sum, display) => sum + display.width)
)

// The search box, over the query's search.
const BoundSearch = (props: {
  readonly query: Atom.Writable<TableQuery>
  readonly placeholder: string
  readonly working: Atom.Atom<boolean>
}) => {
  const narrow = useAtomValue(isNarrow)
  return (
    <DataTableSearch
      text={searchTextOf(props.query)}
      placeholder={props.placeholder}
      working={useAtomValue(props.working)}
      maxLength={maxSearch}
      shortcutHint={!narrow}
      className={narrow ? "w-auto min-w-0 flex-1" : "w-80"}
    />
  )
}

// One quick filter: the column's values with the rows each would show, and "Not set" where a held row is blank.
const QuickFacet = <Row,>(props: { readonly binding: HeldTableBinding<Row>; readonly property: PropertyApiName }) => {
  const query = useAtomValue(props.binding.query)
  const setQuery = useAtomSet(props.binding.query)
  const facets = useAtomValue(props.binding.facets)
  const column = columnNamed(props.binding, props.property)
  const facet = facets.pipe(
    AsyncResult.value,
    O.flatMap((counted) => A.findFirst(counted, (found) => found.property === props.property)),
    O.filter(Facet.guards.Values)
  )
  const values = O.match(facet, { onNone: () => [], onSome: (found) => found.values })
  const chosen = facetChosen(query, props.property)
  // In the facet's order, the one the filter menu lists too (`facetValues`: a code by the words shown, a yes or no
  // Yes first).
  const listed: ReadonlyArray<FacetOption> = A.map(values, (entry) => ({
    label: O.match(column, { onNone: () => String(entry.value), onSome: (found) => saidOf(found, entry.value).text }),
    value: String(entry.value),
    count: O.some(entry.count)
  }))
  // The rows with none ("Not set") first, and only where a held row is blank (or it is ticked, so it can be unticked).
  const notSetShown = chosen.blank || O.exists(facet, (found) => found.held > 0)
  const options: ReadonlyArray<FacetOption> = notSetShown
    ? A.prepend(listed, {
        label: queryWords.notSet,
        value: notSetKey,
        count: O.map(facet, (found) => found.blank)
      })
    : listed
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

// A drawn value as a cell says it: what it shows, or why not.
const drawnContent: {
  (blank: React.ReactNode): (drawn: Drawn) => React.ReactNode
  (drawn: Drawn, blank: React.ReactNode): React.ReactNode
} = dual(2, (drawn: Drawn, blank: React.ReactNode): React.ReactNode =>
  Drawn.$match(drawn, {
    Blank: () => blank,
    Missing: () => <CellMissing />,
    Shown: ({ element }) => element,
    Mismatch: ({ expected }) => <CellMismatch expected={expected} />,
    Refused: ({ reason, text }) => <CellRefused reason={reason} text={text} />
  })
)

// What a cell holds at the clock's moment: numbers at the end in figures that line up, the title in semibold with the
// whole title on hover. A title drawn by its value type is said as plain text, since its own cell would say it on hover
// a second time; one drawn by a named cell or format is that cell's own element (a name with "(you)" after it).
const cellContent = <Row,>(input: {
  readonly binding: HeldTableBinding<Row>
  readonly column: ResolvedColumn<Row>
  readonly row: Row
  readonly reading: ReaderSettings
}): React.ReactNode => {
  const { binding, column, row, reading } = input
  const drawn = column.draw(row, reading)
  const inner = drawnContent(drawn, <CellBlank />)
  return alignsRight(column.property.definition.dataType) ? (
    <div className="text-end tabular-nums">{inner}</div>
  ) : column.property.name === binding.metadata.objectType.titleProperty ? (
    <span className="block truncate font-semibold" title={binding.titleOf(row)}>
      {Drawn.$is("Shown")(drawn) && !Level.is.Property(column.from.cell) ? binding.titleOf(row) : inner}
    </span>
  ) : (
    inner
  )
}

// What a calculation gave, as its cell reads it: a count in plain figures ("133 of 155" for Filled), a value in the
// column's format (the chosen one, else its own), or why there is no number, muted.
const totalContent = <Row,>(input: {
  readonly column: ResolvedColumn<Row>
  readonly result: TotalValue
  readonly reading: ReaderSettings
}): React.ReactNode => {
  const { column, reading } = input
  return TotalValue.match(input.result, {
    Counted: ({ count, of }) =>
      O.match(of, {
        onNone: () => formatCount(count, reading.formatters),
        onSome: (rows) =>
          `${formatCount(count, reading.formatters)} ${totalsWords.of} ${formatCount(rows, reading.formatters)}`
      }),
    Value: ({ value, as, unit }) => drawnContent(column.drawTotal(value, as, O.none(), unit, reading), null),
    NotSet: () => <span className="text-muted-foreground">{totalsWords.notSet}</span>,
    MixedUnits: ({ units }) => (
      <span className="text-muted-foreground" title={A.join(units, ", ")}>
        {totalsWords.mixedUnits}
      </span>
    ),
    OutOfRange: () => <span className="text-muted-foreground">{totalsWords.outOfRange}</span>,
    NotNumbers: () => <span className="text-muted-foreground">{totalsWords.notNumbers}</span>
  })
}

// The row count as the totals row says it under the title column: "155 items", "1 item".
const rowCount = (input: {
  readonly count: number
  readonly noun: CountNoun
  readonly reading: ReaderSettings
}): string => countSentence({ matching: input.count, held: input.count }, input.noun)

// The empty row's words when the table holds rows and the query leaves none: the filters', or the search's with a
// button that clears it.
const NoMatch = (props: {
  readonly words: HeldTableWords
  readonly search: string
  readonly filtered: boolean
  readonly onClear: () => void
  readonly onReset: () => void
}) =>
  Str.isEmpty(props.search) ? (
    props.filtered ? (
      <span>
        {props.words.noneMatch}{" "}
        <Button variant="link" size="sm" onClick={props.onReset}>
          {props.words.showAll}
        </Button>
      </span>
    ) : (
      props.words.noneMatch
    )
  ) : (
    <span>
      {props.words.noneMatchSearch.before}
      {props.search}
      {props.words.noneMatchSearch.after}
      {props.filtered ? props.words.noneMatchSearch.withFilters : ""}
      {props.words.noneMatchSearch.end}{" "}
      <Button variant="link" size="sm" onClick={props.filtered ? props.onReset : props.onClear}>
        {props.filtered ? props.words.showAll : props.words.clearSearch}
      </Button>
    </span>
  )

// A shown column's place in the frame.
const place = <Row,>(slot: Placed<Row>): FrameColumn => ({
  id: slot.id,
  width: slot.width,
  pin: slot.pin,
  offset: slot.offset
})

// The label a shown column's heading says.
const slotLabel = <Row,>(slot: HeldSlot<Row>): string =>
  HeldSlot.$match(slot, { Property: ({ column }) => column.label, Display: ({ display }) => display.label })

// Whether a shown column is a column of numbers, drawn at the end.
const slotEnd = <Row,>(slot: HeldSlot<Row>): boolean =>
  HeldSlot.$match(slot, {
    Property: ({ column }) => alignsRight(column.property.definition.dataType),
    Display: () => false
  })

// The shown columns in their places: the view's at their widths, then the display-only ones, each held where it says.
const useSlots = <Row,>(binding: HeldTableBinding<Row>): ReadonlyArray<Placed<Row>> => {
  const room = useAtomValue(contentWidth)
  const displayWidth = A.reduce(binding.display, 0, (sum, display) => sum + display.width)
  // The held columns this frame can keep: in a frame too narrow for them, the last ones a person held scroll with the
  // rest, then the definition's (`heldInRoom`, said by `HeldLetGo`).
  const view = heldInRoom(useAtomValue(binding.view), useAtomValue(binding.opened), roomOf(binding, room)).view
  // A column being sized is drawn at its width now; the view takes it when the gesture ends.
  const draft = useAtomValue(resizeDraftOf(binding.id))
  const properties = A.filterMap(
    A.zip(shownWidths(view, room - displayWidth, binding.around), shownColumns(view)),
    ([[property, width], shown]) =>
      columnNamed(binding, property).pipe(
        O.map((own): HeldSlot<Row> =>
          HeldSlot.Property({
            id: property,
            width: draft.pipe(
              O.filter((sizing) => sizing.column === property),
              O.match({ onNone: () => width, onSome: (sizing) => sizing.width })
            ),
            pin: shown.pin,
            own,
            column: withFormat(own, shown.format)
          })
        ),
        Result.fromOption(() => undefined)
      )
  )
  return placeHeld(
    A.appendAll(
      properties,
      A.map(binding.display, (display): HeldSlot<Row> =>
        HeldSlot.Display({ id: display.id, width: display.width, pin: display.pin, display })
      )
    )
  )
}

// The skeleton while the rows load, in the columns and widths the table will show.
const BoundSkeleton = <Row,>(props: { readonly binding: HeldTableBinding<Row> }) => {
  const slots = useSlots(props.binding)
  return (
    // The skeleton frame has the page's gutters of its own.
    <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
      <TableSkeleton
        caption={props.binding.label}
        columns={A.map(slots, (slot) =>
          slotEnd(slot)
            ? { label: O.some(slotLabel(slot)), width: slot.width, align: "right" as const }
            : { label: O.some(slotLabel(slot)), width: slot.width }
        )}
      />
    </div>
  )
}

// A heading's resize handle: a drag sets the width that puts the column's drawn edge under the pointer, an arrow key
// a step; both are drawn as they go and written once, when they end, unless the width came back to where it was.
const useResizeOf = <Row,>(input: {
  readonly id: string
  readonly view: TableView
  readonly setView: (next: TableView) => void
  readonly opened: TableView
  readonly slots: ReadonlyArray<Placed<Row>>
  readonly frameRoom: number
}) => {
  const { id, view, setView, opened, slots, frameRoom } = input
  const [draft, setDraft] = useAtom(resizeDraftOf(id))
  const sign = useDirection() === "rtl" ? -1 : 1
  const drawn = heldInRoom(view, opened, frameRoom).view
  return (slot: Placed<Row>): ColumnResize => {
    const name = PropertyApiName.make(slot.id)
    const added = iconRoom(view)
    const [least, most] = widthRange(drawn, name, frameRoom)
    const range = [least + added, most + added] as const
    const at = A.findFirstIndex(slots, (other) => other.id === slot.id)
    const total = (some: ReadonlyArray<Placed<Row>>) => A.reduce(some, 0, (sum, other) => sum + other.width)
    const widthsBefore = O.match(at, { onNone: () => 0, onSome: (index) => total(A.take(slots, index)) })
    const widthsAfter = O.match(at, { onNone: () => 0, onSome: (index) => total(A.drop(slots, index + 1)) })
    const mine = O.filter(draft, (sizing) => sizing.column === slot.id)
    const stepped =
      (steps: number) =>
      (sizing: ResizeDraft): ResizeDraft => ({
        ...sizing,
        width: clampWidth(sizing.width + steps * widthStep, range)
      })
    return {
      label: slotLabel(slot),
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
            setDraft(O.some({ ...sizing, width: widthForEdge(start.edge + (x - start.x) * sign, start.frame, range) }))
          )
        ),
      onStep: (steps) =>
        mine.pipe(
          O.match({
            onNone: () => stepped(steps)({ column: slot.id, width: slot.width, from: slot.width, drag: O.none() }),
            onSome: stepped(steps)
          }),
          O.some,
          setDraft
        ),
      onEnd: () =>
        O.map(mine, (sizing) => {
          setDraft(O.none())
          if (Math.round(sizing.width) !== Math.round(sizing.from))
            setView(resizeInRoom(view, opened, name, sizing.width - added, frameRoom))
        }),
      onReset: () => {
        setDraft(O.none())
        setView(resetWidth(view, opened, name))
      }
    }
  }
}

// Whether a query has any active filter, search, or range window.
const isQueryFiltered = (query: TableQuery): boolean =>
  O.isSome(query.where) || Str.isNonEmpty(query.search) || A.isReadonlyArrayNonEmpty(query.within)

// The table's toolbar (search, quick facets, range strip, Sort/Filter/Group menus, View options).
const DerivedToolbar = <Row,>(props: {
  readonly binding: HeldTableBinding<Row>
  readonly said: HeldTableBinding<Row>
  readonly ordered: ReadonlyArray<ResolvedColumn<Row>>
  readonly view: TableView
  readonly opened: TableView
  readonly filtered: boolean
  readonly onResetQuery: () => void
  readonly setView: (next: TableView) => void
}) => {
  const { binding, said, ordered, view, opened, filtered, onResetQuery, setView } = props
  return (
    <DataTableToolbar
      search={<BoundSearch query={binding.query} placeholder={binding.words.search} working={binding.working} />}
      filtered={filtered}
      onReset={onResetQuery}
      viewOptions={
        <DataTableViewOptions
          columns={A.filterMap(view.columns, (entry) =>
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
          )}
          onToggle={(id) =>
            O.map(
              A.findFirst(view.columns, (entry) => entry.property === id),
              (entry) => setView(toggleColumn(view, entry.property))
            )
          }
          onReorder={O.some((listed) =>
            O.map(
              reorderColumns(
                view,
                opened,
                A.map(listed, (id) => PropertyApiName.make(id))
              ),
              (next) => setView(next)
            )
          )}
          coverage={O.some({
            label: totalsWords.coverage,
            on: view.coverage,
            onSwitch: () => setView(switchCoverage(view))
          })}
          typeIcons={O.some({
            label: columnWords.typeIcons,
            on: view.typeIcons,
            onSwitch: () => setView(switchTypeIcons(view))
          })}
          onReset={laidOutApart(view, opened) ? O.some(() => setView(resetColumns(view, opened))) : O.none()}
        />
      }
    >
      {A.map(binding.quickFacets, (property) => (
        <QuickFacet key={property} binding={said} property={property} />
      ))}
      <HeldTableMenusRangeStrip table={binding} />
      {/* Cards have no headings to sort by: on a phone the Sort menu orders them. */}
      <HeldTableMenusSort table={{ ...binding, columns: ordered }} />
      <HeldTableMenusFilter table={said} />
      <HeldTableMenusGroup columns={ordered} view={binding.view} />
    </DataTableToolbar>
  )
}

// The empty row's content: either the table holds no rows at all, or the query matched none.
const EmptyContent = (props: {
  readonly held: number
  readonly words: HeldTableWords
  readonly query: TableQuery
  readonly onClearSearch: () => void
  readonly onReset: () => void
}) =>
  props.held === 0 ? (
    props.words.none
  ) : (
    <NoMatch
      words={props.words}
      search={props.query.search}
      filtered={O.isSome(props.query.where) || A.isReadonlyArrayNonEmpty(props.query.within)}
      onClear={props.onClearSearch}
      onReset={props.onReset}
    />
  )

// One property column's heading cell: its sort/hide/format/group/move menu and resize handle.
const PropertyHead = <Row,>(props: {
  readonly binding: HeldTableBinding<Row>
  readonly rows: ReadonlyArray<Row>
  readonly reading: ReaderSettings
  readonly query: TableQuery
  readonly setQuery: (next: TableQuery) => void
  readonly view: TableView
  readonly setView: (next: TableView) => void
  readonly shownOrder: TableQuery["orderBy"]
  readonly first: O.Option<TableQuery["orderBy"][number]>
  readonly movesOf: (name: PropertyApiName) => NonNullable<DataTableColumnHeaderProps["moves"]>
  readonly resizeOf: (slot: Placed<Row>) => ColumnResize
  readonly slot: Placed<Row>
  readonly column: ResolvedColumn<Row>
  readonly own: ResolvedColumn<Row>
}) => {
  const {
    binding,
    rows,
    reading,
    query,
    setQuery,
    view,
    setView,
    shownOrder,
    first,
    movesOf,
    resizeOf,
    slot,
    column,
    own
  } = props
  const name = column.property.name
  const kind = R.get(binding.headings, name)
  const firstShown = A.findFirst(rows, (row) => Drawn.$is("Shown")(own.draw(row, reading)))
  const formats: HeadingFormats = {
    options: A.map(own.formats, (choice) => ({
      id: choice.id,
      words: choice.words,
      preview: O.flatMap(firstShown, (row) => own.previewAs(row, choice.rule, reading))
    })),
    chosen: O.flatMap(
      A.findFirst(view.columns, (entry) => entry.property === name),
      (entry) => entry.format
    ),
    defaultPreview: O.flatMap(firstShown, (row) =>
      O.some(own.draw(row, reading)).pipe(
        O.filter(Drawn.$is("Shown")),
        O.map((shown) => shown.element)
      )
    ),
    onChoose: (id) => setView(chooseFormat(view, PropertyApiName.make(name), O.map(id, FormatChoiceId.make)))
  }
  const ariaSort = first.pipe(
    O.filter((key) => key.property === name),
    O.match({
      onNone: () => undefined,
      onSome: (key) => (O.contains(key.direction, "Desc") ? ("descending" as const) : ("ascending" as const))
    })
  )
  const sorted = O.match(
    A.findFirst(shownOrder, (key) => key.property === name),
    {
      onNone: () => "None" as const,
      onSome: (key) => (O.contains(key.direction, "Desc") ? ("Desc" as const) : ("Asc" as const))
    }
  )
  const header: DataTableColumnHeaderProps = {
    label: column.label,
    plain: O.match(kind, { onNone: () => true, onSome: (mode) => mode === "Label" }),
    sorted,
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
    ...(O.exists(kind, (mode) => mode === "MenuEnd") ? { className: "justify-end" } : {})
  }
  return (
    <DataTableHead
      key={name}
      column={place(slot)}
      sort={ariaSort}
      {...(resizable({ ofTheView: true, facts: O.some(headingFactsOf(header)) }) ? { resize: resizeOf(slot) } : {})}
    >
      <DataTableColumnHeader {...header} />
    </DataTableHead>
  )
}

// Builds the windowed `DataTableLines` adapter over `entries`, memoizing each drawn line per render pass.
const linesOf = <Row,>(input: {
  readonly entries: ReadonlyArray<HeldEntry<Row>>
  readonly lineOf: (entry: HeldEntry<Row>) => string
  readonly drawEntry: (at: { readonly entry: HeldEntry<Row>; readonly rowIndex: number | undefined }) => React.ReactNode
}): DataTableLines => {
  const { entries, lineOf, drawEntry } = input
  const drawnLines: Record<number, React.ReactNode> = {}
  return {
    count: entries.length,
    kindOf: (index) =>
      O.exists(A.get(entries, index), HeldEntry.$is("Group")) ? ("Group" as const) : ("Item" as const),
    keyOf: (index) => O.match(A.get(entries, index), { onNone: () => "", onSome: lineOf }),
    openOf: (index) => O.exists(A.get(entries, index), (entry) => HeldEntry.$is("Group")(entry) && entry.open),
    draw: dual(2, (index: number, rowIndex: number | undefined): React.ReactNode => {
      if (!(index in drawnLines))
        drawnLines[index] = O.match(A.get(entries, index), {
          onNone: () => null,
          onSome: (entry) => drawEntry({ entry, rowIndex })
        })
      return drawnLines[index]
    })
  }
}

// The table's desktop frame or phone cards view.
const DerivedFrame = <Row,>(props: {
  readonly narrow: boolean
  readonly binding: HeldTableBinding<Row>
  readonly rows: ReadonlyArray<Row>
  readonly slots: ReadonlyArray<Placed<Row>>
  readonly entries: ReadonlyArray<HeldEntry<Row>>
  readonly toolbar: O.Option<React.ReactNode>
  readonly lineBar: React.ReactNode
  readonly empty: React.ReactNode
  readonly count: string
  readonly phoneTotals: ReadonlyArray<CardLine>
  readonly card: (row: Row) => CardRow
  readonly toggleOf: (group: Extract<HeldEntry<Row>, { readonly _tag: "Group" }>) => CardGroup["heading"]
  readonly edit: O.Option<NonNullable<DataTableProps["edit"]>>
  readonly head: ReadonlyArray<React.ReactNode>
  readonly foot: ReadonlyArray<React.ReactNode>
  readonly subhead: O.Option<ReadonlyArray<React.ReactNode>>
  readonly lines: DataTableLines
}) => {
  const {
    narrow,
    binding,
    rows,
    slots,
    entries,
    toolbar,
    lineBar,
    empty,
    count,
    phoneTotals,
    card,
    toggleOf,
    edit,
    head,
    foot,
    subhead,
    lines
  } = props
  if (narrow)
    return (
      // As narrow as a phone: the rows as cards, the toolbar above them; the cards span the page's gutters.
      <div className="-mx-4 flex min-h-0 flex-1 flex-col sm:-mx-9">
        {O.match(toolbar, {
          onNone: () => null,
          onSome: (bar) => (
            <div className="px-3 pb-2">
              {bar}
              {lineBar}
            </div>
          )
        })}
        <DataTableCards
          label={binding.label}
          empty={empty}
          after={{ heading: count, lines: phoneTotals }}
          // A phone's cards are not windowed: they draw every line, never a window of them.
          rows={A.map(entries, (entry) =>
            HeldEntry.$match(entry, {
              Row: ({ row }): CardRow | CardGroup => card(row),
              Group: (group): CardRow | CardGroup => ({
                key: groupLine(group.path),
                depth: group.depth,
                heading: toggleOf(group)
              })
            })
          )}
        />
      </div>
    )
  return (
    <DataTable
      label={binding.label}
      toolbar={O.match(toolbar, {
        onNone: () => null,
        onSome: (bar) => (
          <>
            {bar}
            {lineBar}
          </>
        )
      })}
      {...O.match(edit, { onNone: () => ({}), onSome: (found) => ({ edit: found }) })}
      grid={marksAnEdit(binding.columns)}
      columns={A.map(slots, place)}
      head={head}
      foot={foot}
      {...O.match(subhead, { onNone: () => ({}), onSome: (found) => ({ subhead: found }) })}
      {...(A.isReadonlyArrayEmpty(rows) ? {} : { lines })}
      className="min-h-0 flex-1"
    >
      {A.isReadonlyArrayEmpty(rows) ? <DataTableEmpty columns={slots.length}>{empty}</DataTableEmpty> : null}
    </DataTable>
  )
}

// A group's button: its column's label, its value drawn as the column's cell draws it (in the chosen format), its
// count in the table's noun.
const groupToggleOf = <Row,>(input: {
  readonly binding: HeldTableBinding<Row>
  readonly view: TableView
  readonly setView: (next: TableView) => void
  readonly reading: ReaderSettings
  readonly group: { readonly node: GroupNode; readonly path: GroupPath; readonly open: boolean }
  readonly tabbable?: boolean
}) => {
  const { binding, view, setView, reading, group, tabbable } = input
  const column = O.map(columnNamed(binding, group.node.property), (found) =>
    withFormat(
      found,
      O.flatMap(
        A.findFirst(view.columns, (viewed) => viewed.property === group.node.property),
        (viewed) => viewed.format
      )
    )
  )
  const value = O.match(column, {
    onNone: () => null,
    onSome: (found) => {
      const drawnKey = drawKey(found, group.node.key, reading)
      return Drawn.$is("Blank")(drawnKey) ? queryWords.notSet : drawnContent(drawnKey, null)
    }
  })
  return (
    <DataTableGroupToggle
      label={O.match(column, { onNone: () => group.node.property, onSome: (found) => found.label })}
      value={value}
      count={rowCount({ count: group.node.count, noun: binding.words.noun, reading })}
      open={group.open}
      onToggle={() => setView(toggleGroup(view, group.path))}
      {...(tabbable === true ? { tabbable: true } : {})}
    />
  )
}

// Wraps an editable cell in `EditableCell` when the column edits and editing is enabled.
const editableCellOf = <Row,>(input: {
  readonly binding: HeldTableBinding<Row>
  readonly edit: O.Option<{ readonly kit: CellEditKit<Row>; readonly access: EditAccess }>
  readonly slot: Placed<Row>
  readonly row: Row
  readonly drawn: React.ReactNode
}): React.ReactNode => {
  const { binding, edit, slot, row, drawn } = input
  return HeldSlot.$match(slot, {
    Display: () => drawn,
    Property: ({ column }) =>
      ColumnAccess.is.Edits(column.access)
        ? O.match(edit, {
            onNone: () => drawn,
            onSome: ({ kit }) => (
              <EditableCell kit={kit} column={column} row={binding.rowKey(row)}>
                {drawn}
              </EditableCell>
            )
          })
        : drawn
  })
}

// An editor opened on a row holds it where it is; focus leaving the row lets it go.
const editControllerOf = <Row,>(input: {
  readonly edit: O.Option<{ readonly kit: CellEditKit<Row>; readonly access: EditAccess }>
  readonly entries: ReadonlyArray<HeldEntry<Row>>
  readonly hold: O.Option<Held<Row>>
  readonly setHold: (next: O.Option<Held<Row>>) => void
  readonly entryKey: (entry: HeldEntry<Row>) => O.Option<string>
}) => {
  const { edit, entries, hold, setHold, entryKey } = input
  return O.map(edit, ({ kit, access }) => ({
    access,
    act: (intent: EditIntent) => {
      if (Intent.guards.Edit(intent))
        rowKeyOfLine(intent.cell.line).pipe(
          O.filter((key) => !O.exists(hold, (held) => held.key === key)),
          O.map((key) =>
            O.map(
              A.findFirst(
                A.map(entries, (entry, index) => ({ entry, index })),
                ({ entry }) => O.exists(entryKey(entry), (found) => found === key)
              ),
              ({ entry, index }) =>
                HeldEntry.$match(entry, {
                  Row: ({ row }) => setHold(O.some({ key, index, item: row })),
                  Group: () => undefined
                })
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
}

// A card's heading and non-blank lines for phone view.
const cardOf = <Row,>(input: {
  readonly binding: HeldTableBinding<Row>
  readonly slots: ReadonlyArray<Placed<Row>>
  readonly headingSlot: O.Option<Placed<Row>>
  readonly drawnOf: (at: { readonly slot: HeldSlot<Row>; readonly row: Row }) => React.ReactNode
  readonly isBlank: (at: { readonly slot: HeldSlot<Row>; readonly row: Row }) => boolean
  readonly row: Row
}): CardRow => {
  const { binding, slots, headingSlot, drawnOf, isBlank, row } = input
  return {
    key: binding.rowKey(row),
    heading: O.match(headingSlot, { onNone: () => null, onSome: (slot) => drawnOf({ slot, row }) }),
    lines: A.filterMap(
      A.filter(slots, (slot) => !O.exists(headingSlot, (heading) => heading.id === slot.id)),
      (slot) =>
        isBlank({ slot, row })
          ? Result.failVoid
          : Result.succeed({ id: slot.id, label: slotLabel(slot), content: drawnOf({ slot, row }) })
    )
  }
}

// Reads the atoms and layout measurements shared across `DerivedTable`.
const useDerivedState = <Row,>(binding: HeldTableBinding<Row>) => {
  const [query, setQuery] = useAtom(binding.query)
  const [hold, setHold] = useAtom(binding.hold)
  const all = AsyncResult.value(useAtomValue(binding.all))
  const [view, setView] = useAtom(binding.view)
  const opened = useAtomValue(binding.opened)
  const narrow = useAtomValue(isNarrow)
  const slots = useSlots(binding)
  const frameRoom = roomOf(binding, useAtomValue(contentWidth))
  const resizeOf = useResizeOf({ id: binding.id, view, setView, opened, slots, frameRoom })
  const summary: O.Option<TableSummary> = AsyncResult.value(useAtomValue(binding.summary))
  return { query, setQuery, hold, setHold, all, view, setView, opened, narrow, slots, frameRoom, resizeOf, summary }
}

// Builds the totals footer cells, coverage subhead line, and phone-view totals summary.
const footAndSubheadOf = <Row,>(input: {
  readonly slots: ReadonlyArray<Placed<Row>>
  readonly view: TableView
  readonly setView: (next: TableView) => void
  readonly summary: O.Option<TableSummary>
  readonly reading: ReaderSettings
  readonly count: string
  readonly titleIndex: ReturnType<typeof titleAt>
  readonly chosenOf: (column: ResolvedColumn<Row>) => O.Option<Calculation>
  readonly resultOf: (column: ResolvedColumn<Row>) => O.Option<TotalValue>
}) => {
  const { slots, view, setView, summary, reading, count, titleIndex, chosenOf, resultOf } = input
  const twoLines = A.some(slots, (slot) =>
    HeldSlot.$match(slot, { Property: ({ column }) => O.isSome(chosenOf(column)), Display: () => false })
  )
  const foot = A.map(slots, (slot, index) => (
    <DataTableFootCell key={slot.id} column={place(slot)}>
      {HeldSlot.$match(slot, {
        Display: () => (isTitleColumn(titleIndex, index) ? count : null),
        Property: ({ column }) => (
          <DataTableTotal
            label={column.label}
            offered={calculationsOf(column.metrics)}
            chosen={chosenOf(column)}
            result={O.match(chosenOf(column), {
              onNone: () => (isTitleColumn(titleIndex, index) ? O.some<React.ReactNode>(count) : O.none()),
              onSome: () =>
                O.map(resultOf(column), (result): React.ReactNode => totalContent({ column, result, reading }))
            })}
            end={alignsRight(column.property.definition.dataType)}
            twoLines={twoLines}
            onChoose={(calculation) =>
              setView(chooseTotal(view, PropertyApiName.make(column.property.name), calculation))
            }
          />
        )
      })}
    </DataTableFootCell>
  ))
  const subhead: O.Option<ReadonlyArray<React.ReactNode>> = view.coverage
    ? O.some(
        A.map(slots, (slot) => (
          <DataTableSubhead key={slot.id} column={place(slot)} end={slotEnd(slot)}>
            {HeldSlot.$match(slot, {
              Display: () => null,
              Property: ({ column }) =>
                summary.pipe(
                  O.flatMap((found) =>
                    O.map(
                      A.findFirst(found.coverage, (entry) => entry.property === column.property.name),
                      (entry) => ({ filled: entry.filled, rows: found.rows })
                    )
                  ),
                  O.match({
                    onNone: () => null,
                    onSome: ({ filled, rows }) =>
                      `${formatWhole(filled, reading.formatters)} ${totalsWords.of} ${formatWhole(rows, reading.formatters)}`
                  })
                )
            })}
          </DataTableSubhead>
        ))
      )
    : O.none()
  const phoneTotals = A.getSomes(
    A.map(slots, (slot) =>
      HeldSlot.$match(slot, {
        Display: () => O.none(),
        Property: ({ column }) =>
          O.map(O.all({ calculation: chosenOf(column), result: resultOf(column) }), ({ calculation, result }) => ({
            id: slot.id,
            label: `${column.label} · ${totalsWords.calculations[calculation]}`,
            content: <div className="text-end tabular-nums">{totalContent({ column, result, reading })}</div>
          }))
      })
    )
  )
  return { foot, subhead, phoneTotals }
}

// Flattens grouped rows (when grouped and summarized) or maps flat rows in query order.
const queriedEntriesOf = <Row,>(input: {
  readonly rows: ReadonlyArray<Row>
  readonly rowKey: (row: Row) => string
  readonly view: TableView
  readonly summary: O.Option<TableSummary>
}): ReadonlyArray<HeldEntry<Row>> => {
  const { rows, rowKey, view, summary } = input
  const placed = HashMap.fromIterable(A.map(rows, (row, at) => [rowKey(row), { row, at }] as const))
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
  const entriesOf = (at: {
    readonly nodes: ReadonlyArray<GroupNode>
    readonly above: ReadonlyArray<string>
    readonly depth: number
  }): ReadonlyArray<HeldEntry<Row>> =>
    A.flatMap(at.nodes, (node) => {
      const path = pathOf(at.above, node.key)
      const open = !isClosed(view, path)
      const inner: ReadonlyArray<HeldEntry<Row>> = !open
        ? []
        : A.isReadonlyArrayNonEmpty(node.groups)
          ? entriesOf({ nodes: node.groups, above: path, depth: at.depth + 1 })
          : A.map(rowsOf(node), (row): HeldEntry<Row> => HeldEntry.Row({ row }))
      return A.prepend(inner, HeldEntry.Group({ node, path, depth: at.depth, open }))
    })
  const grouping = A.isReadonlyArrayNonEmpty(view.groupBy)
    ? summary.pipe(
        O.map((found) => found.groups),
        O.filter(A.isReadonlyArrayNonEmpty)
      )
    : O.none()
  return O.match(grouping, {
    onNone: () => A.map(rows, (row): HeldEntry<Row> => HeldEntry.Row({ row })),
    onSome: (nodes) => entriesOf({ nodes, above: [], depth: 0 })
  })
}

// The table over its rows, or on a phone its cards.
const DerivedTable = <Row,>(props: {
  readonly binding: HeldTableBinding<Row>
  readonly rows: ReadonlyArray<Row>
  readonly held: number
  /** Editing in the cells, and who may: none draws every cell as it reads. */
  readonly edit: O.Option<{ readonly kit: CellEditKit<Row>; readonly access: EditAccess }>
  /** The reader's settings every cell is drawn in: their language, and the clock's moment. */
  readonly reading: ReaderSettings
}) => {
  const binding = props.binding
  const reading = props.reading
  const { query, setQuery, hold, setHold, all, view, setView, opened, narrow, slots, frameRoom, resizeOf, summary } =
    useDerivedState(binding)
  // The columns in the view's order, so the Sort, Filter and Group menus list them as the table draws them.
  const ordered = inViewOrder(binding.columns, view, (column) => column.property.name)
  // What says a column's values outside its cells (the quick filters, the filter menu) reads them in the format the
  // view chose, as the cells, the cards and a group's heading do.
  const said: HeldTableBinding<Row> = { ...binding, columns: withFormats(ordered, view) }
  // A heading's Move left, Move right, Pin to start and Unpin, each where its column can take it.
  const act = (next: O.Option<TableView>) => O.map(next, (found) => () => setView(found))
  const movesOf = (name: PropertyApiName) => ({
    left: act(moveColumn(view, opened, name, "Left")),
    right: act(moveColumn(view, opened, name, "Right")),
    pin: act(pinColumn(view, opened, name, frameRoom)),
    unpin: act(unpinColumn(view, opened, name))
  })
  // The order shown: the one chosen, else the table's own, which its heading says.
  const shownOrder = orderShown(query, binding.defaultOrder)
  const first = A.head(shownOrder)
  const filtered = isQueryFiltered(query)
  const head = A.map(slots, (slot) =>
    HeldSlot.$match(slot, {
      Display: ({ display }) => (
        <DataTableHead
          key={slot.id}
          column={place(slot)}
          sort={undefined}
          {...(resizable({ ofTheView: false, facts: O.none() }) ? { resize: resizeOf(slot) } : {})}
        >
          {display.label}
        </DataTableHead>
      ),
      Property: ({ column, own }) => (
        <PropertyHead
          key={column.property.name}
          binding={binding}
          rows={props.rows}
          reading={reading}
          query={query}
          setQuery={setQuery}
          view={view}
          setView={setView}
          shownOrder={shownOrder}
          first={first}
          movesOf={movesOf}
          resizeOf={resizeOf}
          slot={slot}
          column={column}
          own={own}
        />
      )
    })
  )
  // A list that holds no rows has nothing to search, filter or sort: no toolbar.
  const toolbar: O.Option<React.ReactNode> =
    props.held === 0
      ? O.none()
      : O.some(
          <DerivedToolbar
            binding={binding}
            said={said}
            ordered={ordered}
            view={view}
            opened={opened}
            filtered={filtered}
            onResetQuery={() => setQuery(clearAll(query))}
            setView={setView}
          />
        )
  // The line under the toolbar: what the last save or undo did. Nothing, and no room, until the first.
  const lineBar = O.match(props.edit, { onNone: () => null, onSome: ({ kit }) => <EditLineBar kit={kit} /> })
  const empty = (
    <EmptyContent
      held={props.held}
      words={binding.words}
      query={query}
      onClearSearch={() => setQuery(setSearch(query, ""))}
      onReset={() => setQuery(clearAll(query))}
    />
  )
  const drawnOf = (at: { readonly slot: HeldSlot<Row>; readonly row: Row }): React.ReactNode =>
    HeldSlot.$match(at.slot, {
      Display: ({ display }) => display.cell(at.row),
      Property: ({ column }) => cellContent({ binding, column, row: at.row, reading })
    })
  const isBlank = (at: { readonly slot: HeldSlot<Row>; readonly row: Row }): boolean =>
    HeldSlot.$match(at.slot, {
      Display: ({ display }) => display.blank(at.row),
      Property: ({ column }) => Drawn.$is("Blank")(column.draw(at.row, reading))
    })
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
  const count = rowCount({ count: props.rows.length, noun: binding.words.noun, reading })
  // Where the title column is drawn: a card's heading, a group's button and the totals' row count follow it, wherever
  // it was moved or pinned.
  const titleIndex = titleAt(
    A.map(slots, (slot) =>
      HeldSlot.$match(slot, { Property: ({ column }) => O.some(column.property.name), Display: () => O.none() })
    ),
    binding.metadata.objectType.titleProperty
  )
  const { foot, subhead, phoneTotals } = footAndSubheadOf({
    slots,
    view,
    setView,
    summary,
    reading,
    count,
    titleIndex,
    chosenOf,
    resultOf
  })
  const queried = queriedEntriesOf({ rows: props.rows, rowKey: binding.rowKey, view, summary })
  // The edited row held where it was while focus is in it, drawn as the table holds it now: as the query has it, or as
  // the table holds it outside the query, or as it was when it is no longer held at all.
  const entryKey = (entry: HeldEntry<Row>): O.Option<string> =>
    HeldEntry.$match(entry, { Row: ({ row }) => O.some(binding.rowKey(row)), Group: () => O.none() })
  const isKey = (key: string) => (row: Row) => binding.rowKey(row) === key
  const holding = O.flatMap(hold, (held) =>
    A.findFirst(props.rows, isKey(held.key)).pipe(
      O.orElse(() => O.flatMap(all, (rows) => A.findFirst(rows, isKey(held.key)))),
      O.orElseSome(() => held.item),
      O.map((row) => ({ held, row }))
    )
  )
  const entries: ReadonlyArray<HeldEntry<Row>> = O.match(holding, {
    onNone: () => queried,
    onSome: ({ held, row }) =>
      holdInPlace({
        items: queried,
        held: { key: held.key, index: held.index, item: HeldEntry.Row({ row }) },
        keyOf: entryKey
      })
  })
  // The group a line is in: the nearest group heading above it.
  const groupAbove = (before: ReadonlyArray<HeldEntry<Row>>) => A.findLast(before, HeldEntry.$is("Group"))
  // A group's value in its column's words, as its heading says it ("components"), else as the group holds it.
  const groupSaid = (group: { readonly path: GroupPath; readonly node: GroupNode }): string => {
    const text = A.lastNonEmpty(group.path)
    const property = group.node.property
    return Str.isEmpty(text)
      ? queryWords.notSet
      : O.match(columnNamed(binding, property), { onNone: () => text, onSome: (column) => saidOf(column, text).text })
  }
  // What the quiet line under the held row says it will do when focus leaves it.
  const heldNote = O.flatMap(holding, ({ held }) => {
    const indexNow = A.findFirstIndex(queried, (entry) => O.exists(entryKey(entry), (key) => key === held.key))
    return O.map(
      heldMove({
        inTable: O.exists(all, A.some(isKey(held.key))),
        inQuery: A.some(props.rows, isKey(held.key)),
        groupThen: A.findFirstIndex(entries, (entry) => O.exists(entryKey(entry), (key) => key === held.key)).pipe(
          O.flatMap((index) => groupAbove(A.take(entries, index))),
          O.map((group) => groupLine(group.path))
        ),
        groupNow: indexNow.pipe(
          O.flatMap((index) => groupAbove(A.take(queried, index))),
          O.map((group) => ({ line: groupLine(group.path), words: groupSaid(group) }))
        ),
        indexThen: held.index,
        indexNow
      }),
      (move) => ({ key: held.key, words: heldMoveSentence(move) })
    )
  })
  const edit = editControllerOf({ edit: props.edit, entries, hold, setHold, entryKey })
  const toggleOf = (group: { readonly node: GroupNode; readonly path: GroupPath; readonly open: boolean }) =>
    groupToggleOf({ binding, view, setView, reading, group, tabbable: narrow })
  // Under each column of a group's row, the totals row's calculation over the group's rows.
  const subtotalOf = (at: { readonly node: GroupNode; readonly slot: HeldSlot<Row> }): React.ReactNode =>
    HeldSlot.$match(at.slot, {
      Display: () => null,
      Property: ({ column }) =>
        O.match(
          chosenOf(column).pipe(
            O.flatMap(() => A.findFirst(at.node.subtotals, (total) => total.property === column.property.name))
          ),
          { onNone: () => null, onSome: (total) => totalContent({ column, result: total.result, reading }) }
        )
    })
  // A card's heading is the table's title column where it is shown, else the first column drawn (`titleAt`); its lines
  // are the other columns in the table's order, so a moved or pinned column moves its line and never becomes the
  // heading.
  const headingSlot = titleColumnIn(slots, titleIndex)
  const card = (row: Row): CardRow => cardOf({ binding, slots, headingSlot, drawnOf, isBlank, row })
  // The body's lines for the frame, which draws them all or, for a long list, those near the view.
  const lineOf = (entry: HeldEntry<Row>): string =>
    HeldEntry.$match(entry, { Group: ({ path }) => groupLine(path), Row: ({ row }) => itemLine(binding.rowKey(row)) })
  // Whether a cell's value could not be drawn as it is: refused, missing or of another type.
  const refusedIn = (at: { readonly slot: HeldSlot<Row>; readonly row: Row }): boolean =>
    HeldSlot.$match(at.slot, {
      Display: () => false,
      Property: ({ column }) =>
        Drawn.$match(column.draw(at.row, reading), {
          Blank: () => false,
          Shown: () => false,
          Missing: () => true,
          Mismatch: () => true,
          Refused: () => true
        })
    })
  const cellOf = (at: { readonly slot: Placed<Row>; readonly row: Row }): React.ReactNode =>
    editableCellOf({ binding, edit: props.edit, slot: at.slot, row: at.row, drawn: drawnOf(at) })
  const drawEntry = (at: { readonly entry: HeldEntry<Row>; readonly rowIndex: number | undefined }): React.ReactNode =>
    HeldEntry.$match(at.entry, {
      Group: (group) => (
        <DataTableGroupRow
          key={lineOf(at.entry)}
          line={lineOf(at.entry)}
          open={group.open}
          rowIndex={at.rowIndex}
          columns={A.map(slots, place)}
          depth={group.depth}
          titleAt={titleIndex}
          toggle={toggleOf(group)}
          cells={A.map(slots, (slot) => subtotalOf({ node: group.node, slot }))}
          end={A.map(slots, slotEnd)}
        />
      ),
      Row: ({ row }) => (
        <React.Fragment key={binding.rowKey(row)}>
          <DataTableRow line={lineOf(at.entry)} rowIndex={at.rowIndex}>
            {A.map(slots, (slot) => (
              <DataTableCell key={slot.id} column={place(slot)} refused={refusedIn({ slot, row })}>
                {cellOf({ slot, row })}
              </DataTableCell>
            ))}
          </DataTableRow>
          {heldNote.pipe(
            O.filter((note) => note.key === binding.rowKey(row)),
            O.match({
              onNone: () => null,
              onSome: (note) => (
                <TableRow variant="still">
                  <TableCell colSpan={slots.length} role="status" size="group">
                    <span className="text-xs text-muted-foreground">{note.words}</span>
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </React.Fragment>
      )
    })
  const lines = linesOf({ entries, lineOf, drawEntry })
  return (
    <DerivedFrame
      narrow={narrow}
      binding={binding}
      rows={props.rows}
      slots={slots}
      entries={entries}
      toolbar={toolbar}
      lineBar={lineBar}
      empty={empty}
      count={count}
      phoneTotals={phoneTotals}
      card={card}
      toggleOf={toggleOf}
      edit={edit}
      head={head}
      foot={foot}
      subhead={subhead}
      lines={lines}
    />
  )
}

// What the address held that the table could not read: said, never dropped without a word.
const AddressRefused = (props: { readonly refused: Atom.Atom<ReadonlyArray<string>> }) => {
  const refused = useAtomValue(props.refused)
  return A.isReadonlyArrayEmpty(refused) ? null : (
    <p role="status" className="text-sm text-muted-foreground">
      {queryWords.addressRefused.before}
      {A.join(refused, "; ")}
      {queryWords.addressRefused.after}
    </p>
  )
}

// The held columns this frame is too narrow to keep held, a person's or the definition's: said by name, so a link
// opened on a narrower screen, or a column sized wider than the frame, never hides a column without a word.
const HeldLetGo = <Row,>(props: { readonly binding: HeldTableBinding<Row> }) => {
  const binding = props.binding
  const room = roomOf(binding, useAtomValue(contentWidth))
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

// The table with its editing, where its binding offers it: who may edit read once for the whole table.
const EditingTable = <Row,>(props: {
  readonly binding: HeldTableBinding<Row>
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
  readonly binding: HeldTableBinding<Row>
  readonly rows: ReadonlyArray<Row>
  readonly held: number
}) => {
  const locale = useAtomValue(props.binding.locale)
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

/**
 * What {@link HeldTable} takes: the binding of the list, what it says when the rows cannot be read, and what follows
 * the table once its rows are drawn.
 *
 * @category models
 */
export interface HeldTableProps<Row> {
  readonly binding: HeldTableBinding<Row>
  /** Said in the table's place when the rows could not be read. */
  readonly failed: React.ReactNode
  /** Drawn after the table once its rows are drawn (a note on the fields left out). */
  readonly after?: React.ReactNode
}

/**
 * The table for a held list, with its toolbar, headings, totals, groups, editing and cards.
 *
 * **Details**
 *
 * The skeleton while the rows load; a refused query's note over every row the table holds, never the rows of a filter
 * that did not run; the failure said in the table's place; else the table. Above it, what the address held that could
 * not be read and the held columns the frame is too narrow to keep, each said by name. Key it by its binding's id, so
 * switching tables makes every menu's state again over that table's query.
 *
 * @category constructors
 */
export const HeldTable = <Row,>(props: HeldTableProps<Row>) => {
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
          QueryRefused.is(error) ? (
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
