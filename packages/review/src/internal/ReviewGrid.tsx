<<<<<<< HEAD
import { AtomContext } from "./atomContext.adapter.ts"
import { TanStackTable } from "./tanstackTable.adapter.ts"
import { TanStackVirtual } from "./tanstackVirtual.adapter.ts"
import * as S from "effect/Schema"
import * as Effect from "effect/Effect"
import { $ReviewId } from "./identity.ts"
import { query } from "./browser.ts"
import { dual, identity } from "effect/Function"
import { Entry } from "@inventory/review/ReviewTypes"
import {
  elementScroll,
  observeElementOffset,
  observeElementRect,
  type VirtualItem,
  Virtualizer
} from "@tanstack/react-virtual"
import type { Table as TanstackTable } from "@tanstack/react-table"
import { Fragment, type ReactNode } from "react"
import { useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"
import {
  type Density,
  density as keptDensity,
  type GroupActions,
  type Region,
  RegionScope,
  type RegionTable,
  type RowActions,
  TableScope
} from "../ReviewRegion.atoms.ts"
=======
import { TanStackTable } from "./tanstackTable.adapter.ts"
import { TanStackVirtual } from "./tanstackVirtual.adapter.ts"
import { ColumnMatch } from "@inventory/review/ReviewTypes"
import type { Table as TanstackTable } from "@tanstack/react-table"
import { Fragment, type ReactNode } from "react"
import { useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import { density as keptDensity, RegionScope, TableScope } from "../ReviewRegion.atoms.ts"
>>>>>>> ad5c055998838497a07bd1d991eda2586dc60ee6
import { cn } from "cn"
import * as HashSet from "effect/HashSet"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
<<<<<<< HEAD
import { stringify } from "@inventory/ui/Json"
=======
>>>>>>> ad5c055998838497a07bd1d991eda2586dc60ee6
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { DataTableColumnHeader } from "@inventory/ui/components/data-table/data-table-column-header"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import {
  StickyTable,
  StickyTableBand,
  StickyTableBody,
  StickyTableCell,
  StickyTableColumn,
  StickyTableFill,
  StickyTableFrame,
  StickyTableHeader,
  StickyTableRow
} from "@inventory/ui/components/sticky-table"
import { choicesOf, rowsWord } from "@inventory/review/ReviewDraft"
<<<<<<< HEAD
import { planColumns, priorityOf } from "./sizing.ts"
import { regionLayout } from "./parts.tsx"
import { ReviewColumn } from "@inventory/review/ReviewTypes"
import type { FixGroup, ReviewRegionProps, RowView } from "@inventory/review/ReviewTypes"
import { isColumnMatchUnmatched, isEntryGroup, isEntryRow } from "./grid/guards.ts"
import {
  actionsFit,
  bandHeight,
  expander,
  fillLeast,
  groupHeight,
  measureNeeds,
  rowHeight,
  statusFit,
  tallRowHeight
} from "./grid/measure.ts"
import { Row } from "./grid/Row.tsx"
import { Detail } from "./grid/Detail.tsx"
import { GroupRow, KindRow } from "./grid/GroupRow.tsx"

/**
 * The region's own Reason column: the sentence behind each row that needs the person or cannot be fixed here, with or
 * without a fix. A `fill` column, cut to one line with the whole sentence one hover, focus or tap away.
 */
export const reasonColumn: ReviewColumn = ReviewColumn.make({
  display: identity,
  id: "review:reason",
  label: "Reason",
  size: "fill",
  width: O.some(240)
})

export type { Density, GroupActions, RowActions }
=======
import { ReviewColumn } from "@inventory/review/ReviewTypes"
import type { ReviewRegionProps, RowView } from "@inventory/review/ReviewTypes"
import { GridScope, lineMatch, reasonColumn } from "./ReviewGrid.atoms.ts"
import { Row } from "./GridRow.tsx"
import { Detail, GroupRow, KindRow } from "./GridBands.tsx"

// Each enum's own guard, made once: these run for every row and every cell.
const isColumnMatchUnmatched = ColumnMatch.guards.unmatched

export { gridAtom, reasonColumn } from "./ReviewGrid.atoms.ts"
export type { Grid } from "./ReviewGrid.atoms.ts"
export type { Density, GroupActions, RowActions } from "../ReviewRegion.atoms.ts"
>>>>>>> ad5c055998838497a07bd1d991eda2586dc60ee6

/** A column that could not be found in the file: the choice sits in its own header, where the values will appear. */
function MatchSelect(props: {
  readonly column: ReviewColumn
  readonly onMatch: (columnId: string, source: string) => void
}) {
  return O.match(O.filter(props.column.match, isColumnMatchUnmatched), {
    onNone: () => null,
    onSome: (match) => (
      <NativeSelect
        size="sm"
        id={`review-match-${props.column.id}`}
        aria-label={`File column for ${props.column.label}`}
        defaultValue=""
        className="w-full"
        onChange={(event) => {
          if (event.target.value !== "") props.onMatch(props.column.id, event.target.value)
        }}
      >
        <NativeSelectOption value="" disabled>
          Match {props.column.label}
        </NativeSelectOption>
        {match.candidates.map((candidate) => (
          <NativeSelectOption key={candidate.source} value={candidate.source}>
            {candidate.source} ({candidate.samples.join(", ")})
          </NativeSelectOption>
        ))}
      </NativeSelect>
    )
  })
}

<<<<<<< HEAD
/** A line of the table: one of the region's entries, or the detail opened under a row. */
/** A row's detail, drawn under it when the row is opened. */
type Opened = Data.TaggedEnum<{ readonly Detail: { readonly view: RowView } }>
const Opened = Data.taggedEnum<Opened>()
const isOpenedDetail = Opened.$is("Detail")

type Line = Entry | Opened

/** Every kind of line the grid draws, named: a new kind cannot be drawn without each pass saying what it does with it. */
const lineMatch = <R,>(
  line: Line,
  cases: {
    readonly Row: (line: Extract<Entry, { readonly type: "row" }>) => R
    readonly Group: (line: Extract<Entry, { readonly type: "group" }>) => R
    readonly Kind: (line: Extract<Entry, { readonly type: "kind" }>) => R
    readonly Rest: (line: Extract<Entry, { readonly type: "rest" }>) => R
    readonly Detail: (line: Extract<Opened, { readonly _tag: "Detail" }>) => R
  }
) =>
  isOpenedDetail(line)
    ? Opened.$match(line, { Detail: cases.Detail })
    : Entry.match(line, { row: cases.Row, group: cases.Group, kind: cases.Kind, rest: cases.Rest })

/** The headings a row sits under: the group whose heading is above it, and whether a kind's heading is. */
type Heading = { readonly group: O.Option<FixGroup>; readonly sectioned: boolean }

/** What the grid notes of the lines it was last given: when to measure again, and when to go back to the top. */
class Sign extends S.Opaque<Sign, { readonly brand: unique symbol }>()(
  S.Struct({
    hash: S.Int,
    firstKey: S.String.pipe(
      S.withConstructorDefault(Effect.succeed("")),
      S.withDecodingDefaultTypeKey(Effect.succeed(""))
    ),
    length: S.Natural,
    measure: S.Natural.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.withDecodingDefaultTypeKey(Effect.succeed(0))
    ),
    top: S.Natural.pipe(S.withConstructorDefault(Effect.succeed(0)), S.withDecodingDefaultTypeKey(Effect.succeed(0)))
  }).pipe(
    $ReviewId
      .create("ReviewGrid")
      .annoteSchema("Sign", { description: "The grid's line identity and measurement revision" })
  )
) {}

/**
 * The virtual list of one grid: TanStack's, which keeps the scroll position and the lines' measured sizes. The grid
 * makes it and owns it; no draw writes its options.
 */
type Lines = Virtualizer<HTMLDivElement, Element>

/** The first and last line in view. */
type Seen = { readonly startIndex: number; readonly endIndex: number }

/** The lines drawn and where (each one's place and height), and the height of all of them. */
type Drawn = { readonly items: ReadonlyArray<VirtualItem>; readonly total: number }

const nothingDrawn: Drawn = { items: [], total: 0 }

/** What one grid works out for the room it has, and the rows the person opened in it. */
export interface Grid {
  /** False while every row on screen has the same status and a group heading says it. */
  readonly showStatus: Atom.Atom<boolean>
  readonly statusWidth: Atom.Atom<number>
  /** As wide as the widest answers showing (a long pick, "Other answers"), so no button runs under the next. */
  readonly actionsWidth: Atom.Atom<number>
  /** Which columns are drawn at which width, and which move into the row's detail, for the room there is. */
  readonly plan: Atom.Atom<ReturnType<typeof planColumns>>
  /**
   * The plan's columns in three parts: drawn, under the name, and in the row's detail. The same object while the
   * parts hold the same columns, so a decision that changes no width draws no row again.
   */
  readonly parts: Atom.Atom<Parts>
  /** True where no row has an answer of the caller's own: a row under a group's heading is then ticked into it. */
  readonly banding: Atom.Atom<boolean>
  /** The rows opened to show their detail. */
  readonly expanded: Atom.Atom<HashSet.HashSet<string>>
  /** The region's lines, with each opened row's detail under it. */
  readonly entries: Atom.Atom<ReadonlyArray<Line>>
  /** For each line that is a row, the headings it sits under. */
  readonly headings: Atom.Atom<ReadonlyArray<O.Option<Heading>>>
  /** Every column's label by id. */
  readonly labels: Atom.Atom<HashMap.HashMap<string, string>>
  /** A row's height: 44 px with more air, or when a value sits under the name; else 36 px. */
  readonly rowSize: Atom.Atom<number>
  /** A new value when the lines' sizes may have changed (a heading came or went, a detail opened). */
  readonly measured: Atom.Atom<number>
  /** A new value when the list is another list: a new view starts at its first line. */
  readonly top: Atom.Atom<number>
  /**
   * The lines in view, of the lines as they are now: none before the list has a frame, or with nothing to show.
   * What the virtual list says of a scroll, a new size of its frame or a line measured anew reaches it as it says it.
   */
  readonly seen: Atom.Atom<O.Option<Seen>>
  /** The lines to draw and where, with the height of all of them: what the grid's draw reads of the virtual list. */
  readonly drawn: Atom.Atom<Drawn>
  /**
   * The rule group whose accept is the screen's one filled button: the first in view that the person can take in
   * one press, while they can decide here and the confirm step is not open. Scrolled away, it hands the role back.
   */
  readonly lead: Atom.Atom<O.Option<string>>
  /** True while a rule group's accept leads: Import then waits. */
  readonly leadInView: Atom.Atom<boolean>
  /** Opens or closes one row's detail. */
  readonly toggle: (rowId: string) => void
  /** Where a row is among the lines drawn, or -1. */
  readonly indexOf: (rowId: string) => O.Option<number>
  readonly toTop: () => void
  /** The virtual list itself, made with the grid and owned by it. */
  readonly list: Lines
  /**
   * The frame's ref: the element the list scrolls. The list follows it as TanStack's React adapter has it follow one
   * after a draw: a new frame is watched (its size, its scroll), a frame gone is let go of.
   */
  readonly frame: (element: HTMLDivElement | null) => void
  /** A drawn line's ref: the list measures it, and measures it again whenever its size changes. */
  readonly measureLine: (element: Element | null) => void
  /** Measures every line again, for when the lines changed shape. */
  readonly remeasure: () => void
  /** For the region's ask to have a row in view: scrolls the list to it. */
  readonly bring: (asked: O.Option<{ readonly rowId: string }>) => void
}

/** The plan's columns in three parts. */
type Parts = {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly under: ReadonlyArray<ReviewColumn>
  readonly folded: ReadonlyArray<ReviewColumn>
}

/** True when two lists hold the very same things in the same order. */
const sameList = <T,>(before: ReadonlyArray<T>, next: ReadonlyArray<T>): boolean =>
  before.length === next.length && A.every(before, (item, index) => Object.is(item, next[index]))

const sameParts = (before: Parts, next: Parts): boolean =>
  sameList(before.columns, next.columns) && sameList(before.under, next.under) && sameList(before.folded, next.folded)

const sameSeen = (before: O.Option<Seen>, next: O.Option<Seen>): boolean =>
  O.isSome(before) && O.isSome(next)
    ? before.value.startIndex === next.value.startIndex && before.value.endIndex === next.value.endIndex
    : O.isNone(before) && O.isNone(next)

/** A group heading whose accept can lead: a rule's fix waiting, taken in one press (no choice to make). */
const canLeadLine = (line: Line): line is Extract<Line, { readonly type: "group" }> =>
  isEntryGroup(line) && !line.applied && O.isNone(choicesOf(line.group))

/**
 * Makes one grid's atoms and its virtual list, in the atom that holds the grid (`ctx`): the list is given the number
 * of lines by a subscription that lives as long as that atom.
 */
const makeGrid: {
  (ctx: Atom.AtomContext): (input: { readonly region: Region; readonly table: RegionTable }) => Grid
  (input: { readonly region: Region; readonly table: RegionTable }, ctx: Atom.AtomContext): Grid
} = dual(2, (input: { readonly region: Region; readonly table: RegionTable }, ctx: Atom.AtomContext): Grid => {
  const { region, table } = input
  const registry = ctx.registry
  const readOnly = region.input.readOnly
  const rowAction = region.input.rowAction
  const banding = Atom.map(rowAction, O.isNone)
  // In the grouped views the headings say the status, so the column would be empty: its width goes to the name.
  // Nor when every row showing would say the same word ("Ready", before anything was decided).
  const showStatus = Atom.readable((get) => {
    const filter = get(region.filter)
    return (
      filter !== "auto" &&
      filter !== "needs" &&
      A.some(get(table.ordered), (view) => view.status !== "ready" || O.isSome(view.decided))
    )
  })
  const statusWidth = Atom.readable((get) =>
    get(showStatus) ? statusFit({ views: get(region.list), kinds: get(region.kinds), words: get(region.words) }) : 0
  )
  const actionsWidth = Atom.readable((get) =>
    get(regionLayout) === "narrow"
      ? 0
      : actionsFit({
          entries: get(table.lines),
          columns: get(region.input.columns),
          readOnly: get(readOnly),
          rowAction: get(rowAction)
        })
  )
  // -- Widths: each `fit` column as wide as its widest value, the `fill` columns share the rest; short of room the
  // lowest priority moves into the row's detail (an `under` column under the name), never cut. -----------------
  // The table is worked out from the columns the person is showing. A column they turned on themselves (`true`: off
  // is `false`, untouched is absent) never moves into the row's detail: they asked to see it, so the table scrolls
  // sideways before it goes. Nor do the columns the problems on screen are about: the person is deciding on them.
  // Each of these is kept while it says the same: a decision makes the list anew, and the widths rarely with it.
  const keep = Atom.withEquality(
    Atom.readable((get) => {
      const visibility = get(table.visibility)
      return HashSet.union(
        HashSet.fromIterable(Object.keys(visibility).filter((id) => visibility[id] === true)),
        get(region.subjects)
      )
    }),
    Eq.equals
  )
  // Every row that needs the person or cannot be fixed here says why, in its own column after the name and status.
  // So does every row left out: the Left out view says why as All does.
  const reasons = Atom.readable((get) =>
    A.some(get(region.list), (view) => view.status === "needs" || view.status === "cannot" || view.status === "out")
  )
  const shownColumns = Atom.readable((get): ReadonlyArray<ReviewColumn> => {
    const visibility = get(table.visibility)
    const columns = A.filter(get(region.input.columns), (column) => visibility[column.id] !== false)
    return get(reasons) && columns.length > 0 ? [...columns.slice(0, 1), reasonColumn, ...columns.slice(1)] : columns
  })
  // Group headings are drawn in this view: a row under one has no "Why?" of its own.
  const bands = Atom.readable((get) => get(banding) && A.some(get(table.lines), isEntryGroup))
  const needs = Atom.withEquality(
    Atom.readable((get) =>
      measureNeeds({ columns: get(shownColumns), views: get(region.list), banding: get(bands), expandable: false })
    ),
    sameList
  )
  const plan = Atom.withEquality(
    Atom.readable((get) => {
      const columns = get(shownColumns)
      const measured = get(needs)
      const kept = get(keep)
      const fixed = get(statusWidth) + get(actionsWidth)
      const room = get(region.gridRoom)
      const sized = columns.map((column, index) => ({
        id: column.id,
        size: column.size,
        need: O.match(A.get(measured, index), {
          onNone: () => O.match(column.width, { onNone: () => fillLeast, onSome: identity }),
          onSome: identity
        }),
        priority: priorityOf(column),
        keep: index === 0 || column.id === reasonColumn.id || HashSet.has(kept, column.id)
      }))
      const first = planColumns({ columns: sized, fixed, room })
      const detailed = first.folded.some((id) => columns.find((column) => column.id === id)?.under !== true)
      // Rows with a detail carry a button before their number: a first column sized to its values makes room for it.
      return O.match(
        O.filter(A.head(sized), (head) => detailed && head.size === "fit"),
        {
          onNone: () => first,
          onSome: (head) =>
            planColumns({ columns: [{ ...head, need: head.need + expander }, ...sized.slice(1)], fixed, room })
        }
      )
    }),
    // A plan is ids and widths: two that read the same are the same plan.
    (before, next) => stringify(before) === stringify(next)
  )
  const parts = Atom.withEquality(
    Atom.readable((get): Parts => {
      const now = get(plan)
      const columns = get(shownColumns)
      return {
        columns: A.filter(columns, (column) => A.some(now.shown, (shown) => shown.id === column.id)),
        under: A.filter(columns, (column) => A.contains(now.folded, column.id) && column.under === true),
        folded: A.filter(columns, (column) => A.contains(now.folded, column.id) && column.under !== true)
      }
    }),
    sameParts
  )
  const expanded = Atom.make(HashSet.empty<string>())
  const entries = Atom.readable((get): ReadonlyArray<Line> => {
    const lines = get(table.lines)
    const open = get(expanded)
    return get(parts).folded.length === 0 || HashSet.size(open) === 0
      ? lines
      : lines.flatMap((entry): ReadonlyArray<Line> =>
          isEntryRow(entry) && HashSet.has(open, entry.view.row.id)
            ? [entry, Opened.Detail({ view: entry.view })]
            : [entry]
        )
  })
  const labels = Atom.map(region.input.columns, (columns) =>
    HashMap.fromIterable(A.map(columns, (column) => [column.id, column.label] as const))
  )
  // What each row sits under, in one pass down the lines: the nearest group heading above it with no kind's heading
  // between, and whether any kind's heading is above it. Rows under the same headings share one answer.
  const headings = Atom.map(entries, (lines): ReadonlyArray<O.Option<Heading>> => {
    const found: Array<O.Option<Heading>> = []
    let under: Heading = { group: O.none(), sectioned: false }
    let current = O.some(under)
    for (const line of lines) {
      const next = lineMatch(line, {
        Kind: (): Heading => ({ group: O.none(), sectioned: true }),
        Group: ({ group }): Heading => ({ group: O.some(group), sectioned: under.sectioned }),
        Row: () => under,
        Rest: () => under,
        Detail: () => under
      })
      if (next !== under) {
        under = next
        current = O.some(under)
      }
      found.push(isEntryRow(line) ? current : O.none())
    }
    return found
  })
  // Group headings change the sizes, and a new filter starts at its first line.
  const sign = Atom.readable((get): Sign => {
    const now = get(entries)
    let hash = 0
    for (const entry of now) {
      // A row, a row's detail, or a heading: each of another height.
      const shape = lineMatch(entry, { Row: () => 1, Detail: () => 2, Group: () => 3, Kind: () => 3, Rest: () => 3 })
      hash = (Math.imul(hash, 31) + shape) | 0
    }
    const stamp = Sign.make({
      hash,
      length: now.length,
      ...R.getSomes({
        firstKey: O.map(A.head(now), (head) =>
          lineMatch(head, {
            Row: (line) => line.view.row.id,
            Detail: () => "detail",
            Group: () => "group",
            Kind: () => "kind",
            Rest: () => "rest"
          })
        )
      })
    })
    const firstKey = stamp.firstKey
    return O.match(get.self<Sign>(), {
      onNone: () => stamp,
      onSome: (before) =>
        before.hash === hash && before.firstKey === firstKey && before.length === now.length
          ? before
          : Sign.make({
              hash,
              firstKey,
              length: now.length,
              measure: before.measure + 1,
              top:
                before.firstKey !== firstKey && Math.abs(before.length - now.length) > 1 ? before.top + 1 : before.top
            })
    })
  })
  // A value under the name takes a second line: such rows are 44 px whatever the density, so the virtual list's
  // estimate matches what is drawn.
  const rowSize = Atom.readable((get) =>
    get(keptDensity) === "comfortable" || get(parts).under.length > 0 ? tallRowHeight : rowHeight
  )

  const sizeOf = (index: number): number => {
    const line = TanStackVirtual.entry(registry.get(entries), index)
    return O.match(line, {
      onNone: () => bandHeight,
      onSome: (line) =>
        lineMatch(line, {
          Row: () => registry.get(rowSize),
          Group: () => groupHeight,
          Kind: () => bandHeight,
          Rest: () => bandHeight,
          Detail: () => bandHeight
        })
    })
  }

  // -- The virtual list is TanStack's: where the frame is scrolled to and how tall each line was measured are its
  // own. The grid makes it and owns it, and listens to it as an atom listens to anything outside: `heard` goes up
  // whenever it says what is in view may have changed, `given` whenever it is given another number of lines, and
  // `scroller` is the frame it scrolls. Each lives as long as the grid.
  const heard = Atom.make(0)
  const given = Atom.make(0)
  const scroller = Atom.make<O.Option<HTMLDivElement>>(O.none())
  ctx.mount(heard)
  ctx.mount(given)
  ctx.mount(scroller)
  // What TanStack's React adapter does after each draw, once the screen shows what the list last said: a correction
  // the browser clamped because the space below had not grown yet is written again, a held one is written.
  const afterDraw = () => list._willUpdate()
  const told = () => {
    registry.update(heard, (n) => n + 1)
    requestAnimationFrame(afterDraw)
  }
  const list: Lines = new Virtualizer<HTMLDivElement, Element>({
    count: registry.get(entries).length,
    getScrollElement: () => TanStackVirtual.scroller(registry.get(scroller)),
    estimateSize: sizeOf,
    overscan: 12,
    // A new size of the frame is told even when the range stays: the lines in view are read again all the same.
    observeElementRect: (instance, onRect) =>
      observeElementRect(instance, (rect) => {
        onRect(rect)
        told()
      }),
    observeElementOffset,
    scrollToFn: elementScroll,
    onChange: told
  })
  // The list is given the number of lines where the lines are worked out: whenever they change, in the change that
  // changed them, before anything reads what is in view. No read of an atom and no draw writes the list's options.
  ctx.subscribe(entries, (lines) => {
    if (list.options.count === lines.length) return
    list.setOptions({ ...list.options, count: lines.length })
    registry.update(given, (n) => n + 1)
    requestAnimationFrame(afterDraw)
  })
  // The lines' number and the list's agree, but for the moment between the lines being worked out and the list being
  // given their number (the same change): a read then keeps what it had, and `given` reads it again a moment later.
  const inStep = (lines: ReadonlyArray<Line>): boolean => list.options.count === lines.length
  const seen = Atom.withEquality(
    Atom.readable((get): O.Option<Seen> => {
      const lines = get(entries)
      get(given)
      get(heard)
      get(rowSize)
      if (O.isNone(get(scroller))) return O.none()
      if (!inStep(lines)) return O.flatten(get.self<O.Option<Seen>>())
      return O.map(O.fromNullOr(list.calculateRange()), ({ endIndex, startIndex }) => ({
        startIndex,
        endIndex
      }))
    }),
    sameSeen
  )
  const drawn = Atom.withEquality(
    Atom.readable((get): Drawn => {
      const lines = get(entries)
      get(given)
      get(heard)
      get(rowSize)
      get(scroller)
      if (!inStep(lines)) return AtomContext.previous(get, () => nothingDrawn)
      return { items: list.getVirtualItems(), total: list.getTotalSize() }
    }),
    (before, next) => before.items === next.items && before.total === next.total
  )
  const canLead = Atom.readable(
    (get) => !get(readOnly) && get(region.filter) === "needs" && !get(region.ui).confirmOpen
  )
  const lead = Atom.readable((get): O.Option<string> => {
    if (!get(canLead)) return O.none()
    return O.flatMap(get(seen), ({ startIndex, endIndex }) =>
      O.map(
        A.findFirst(A.take(A.drop(get(entries), startIndex), endIndex + 1 - startIndex), canLeadLine),
        (line) => line.group.id
      )
    )
  })
  const indexOf = (rowId: string) =>
    A.findFirstIndex(registry.get(entries), (entry) => isEntryRow(entry) && entry.view.row.id === rowId)

  return {
    showStatus,
    statusWidth,
    actionsWidth,
    plan,
    parts,
    banding,
    expanded,
    entries,
    headings,
    labels,
    rowSize,
    measured: Atom.map(sign, (now) => now.measure),
    top: Atom.map(sign, (now) => now.top),
    seen,
    drawn,
    lead,
    leadInView: Atom.map(lead, O.isSome),
    toggle: (rowId) =>
      registry.update(expanded, (before) =>
        HashSet.has(before, rowId) ? HashSet.remove(before, rowId) : HashSet.add(before, rowId)
      ),
    indexOf,
    toTop: () =>
      O.map(
        query({ selector: `[data-review-region="${region.id}"] [data-slot="sticky-table-frame"]`, root: document }),
        (frame) => frame.scrollTo({ top: 0 })
      ),
    list,
    frame: (element) => {
      registry.set(scroller, O.fromNullOr(element))
      list._willUpdate()
    },
    measureLine: list.measureElement,
    remeasure: list.measure,
    bring: (asked) => {
      if (O.isNone(asked) || O.isNone(registry.get(scroller))) return
      const index = indexOf(asked.value.rowId)
      if (O.isSome(index)) list.scrollToIndex(index.value, { align: "auto" })
    }
  }
})

/** One grid's atoms and its virtual list, as an atom made in the registry that first reads it. */
export const gridAtom = (input: { readonly region: Region; readonly table: RegionTable }) =>
  Atom.readable((get) => makeGrid(input, get))

/** One grid's atoms, made once from the region it is in: its parts and the region's footer read them from here. */
export const GridScope = ScopedAtom.make(gridAtom)

=======
>>>>>>> ad5c055998838497a07bd1d991eda2586dc60ee6
type GridProps = {
  /** The one table instance: its column headers carry the sort and hide menu. */
  readonly table: TanstackTable<DataTableFeatures, RowView>
  readonly loading: boolean
  readonly caption: string
  /** One row across the table when the filter has nothing to show. */
  readonly empty: ReactNode
  readonly onMatch: ((columnId: string, source: string) => void) | undefined
  /** The caller's own form for a value the person has to give: read when a row is drawn. */
  readonly cellEditor: O.Option<NonNullable<ReviewRegionProps["cellEditor"]>>
  /** Inside a card: the card's edge is the gutter, and the frame draws no rules of its own above and below. */
  readonly framed?: boolean
}

/**
 * The rows as a native table that scrolls inside its own frame: sticky header, the name column frozen on the left
 * and the row's actions on the right. Only the lines near the viewport are in the document. It reads the region it
 * is in (`RegionScope`, `TableScope`, `GridScope`): the lines, the rows, the actions.
 */
export function ReviewGrid(props: GridProps) {
  const region = useAtomValue(RegionScope.use())
  const regionTable = useAtomValue(TableScope.use())
  const grid = useAtomValue(GridScope.use())
  const allColumns = useAtomValue(region.input.columns)
  const excluded = useAtomValue(region.ui).excluded
  const density = useAtomValue(keptDensity)
  const readOnly = useAtomValue(region.input.readOnly)
  const ownAnswer = useAtomValue(region.input.rowAction)
  const rowAction = ownAnswer
  const showStatus = useAtomValue(grid.showStatus)
  const statusWidth = useAtomValue(grid.statusWidth)
  const actionsWidth = useAtomValue(grid.actionsWidth)
  const plan = useAtomValue(grid.plan)
  const { columns, under, folded } = useAtomValue(grid.parts)
  const expanded = useAtomValue(grid.expanded)
  const entries = useAtomValue(grid.entries)
  const headings = useAtomValue(grid.headings)
  const labels = useAtomValue(grid.labels)
  const banding = useAtomValue(grid.banding)
  const height = useAtomValue(grid.rowSize)
  const lead = useAtomValue(grid.lead)
  const words = useAtomValue(region.words)
  const kinds = useAtomValue(region.kinds)
  const actions = useAtomValue(region.rejects) ? regionTable.actions : regionTable.plainActions
  const groupActions = regionTable.groupActions

  // The virtual list is the grid's, given its lines' number where the lines are worked out: the draw only reads it.
  const { items, total } = useAtomValue(grid.drawn)
  // When the lines change shape the sizes are measured again, and another list starts at its first line.
  useAtomSubscribe(grid.measured, grid.remeasure)
  useAtomSubscribe(grid.top, grid.toTop)
  // The region asks for a row to be in view before it puts the focus there.
  useAtomSubscribe(region.reveal, grid.bring)

  const { top: padTop, bottom: padBottom } = TanStackVirtual.padding(items, total)
  const span = columns.length + (showStatus ? 2 : 1)
  // The flex column is drawn without a width and takes what the others leave, so rounding never opens a gap.
  const widthOf = (id: string): number | undefined =>
    O.contains(plan.flex, id) ? undefined : plan.shown.find((shown) => shown.id === id)?.width
  const widths = [
    O.match(A.head(columns), { onNone: () => widthOf(""), onSome: (column) => widthOf(column.id) }),
    ...(showStatus ? [statusWidth] : []),
    ...columns.slice(1).map((column) => widthOf(column.id)),
    actionsWidth
  ]
  return (
    <StickyTableFrame ref={grid.frame} label={props.caption} framed={props.framed === true}>
      <StickyTable
        caption={props.caption}
        widths={widths}
        minWidth={plan.minWidth}
        rowHeight={height}
        rowCount={entries.length + 1}
      >
        <StickyTableHeader>
          <StickyTableRow aria-rowindex={1}>
            {columns.map((column, index) => {
              const sortable = column.id === reasonColumn.id ? O.none() : TanStackTable.column(props.table, column.id)
              return (
                <Fragment key={column.id}>
                  <StickyTableColumn
                    pin={index === 0 ? "start" : undefined}
                    {...R.getSomes({ align: column.align })}
                    // A sortable heading is one control as large as its cell, so the cell keeps no padding of its own.
                    flush={
                      O.isSome(sortable) &&
                      !(O.exists(column.match, isColumnMatchUnmatched) && props.onMatch !== undefined)
                    }
                  >
                    {O.exists(column.match, isColumnMatchUnmatched) && props.onMatch !== undefined ? (
                      <MatchSelect column={column} onMatch={props.onMatch} />
                    ) : (
                      <span
                        className={cn("flex min-w-0 items-center", O.contains(column.align, "right") && "justify-end")}
                      >
                        {index === 0 && folded.length > 0 ? <span aria-hidden className="w-6 flex-none" /> : null}
                        {index === 0 ? <span className="mr-0.5 w-7 flex-none text-right text-xs">Row</span> : null}
                        {O.isNone(sortable) ? (
                          column.label
                        ) : (
                          <DataTableColumnHeader
                            column={sortable.value}
                            label={column.label}
                            {...R.getSomes({ unit: column.unit })}
                            // The sort mark sits beside its own label, never at the cell's far edge, where it read
                            // as the next column's.
                            {...(O.contains(column.align, "right")
                              ? { className: "justify-end", alignEnd: true }
                              : { className: "justify-start" })}
                          />
                        )}
                      </span>
                    )}
                  </StickyTableColumn>
                  {index === 0 && showStatus ? <StickyTableColumn>Status</StickyTableColumn> : null}
                </Fragment>
              )
            })}
            <StickyTableColumn pin="end">Resolve</StickyTableColumn>
          </StickyTableRow>
        </StickyTableHeader>
        <StickyTableBody>
          {props.loading ? (
            Array.from({ length: 14 }, (_, index) => (
              <StickyTableRow key={index}>
                {Array.from({ length: span }, (_, at) => (
                  <StickyTableCell key={at}>
                    {at === span - 1 ? null : (
                      <Skeleton
                        className={
                          (index + at) % 3 === 0
                            ? "h-3.5 w-2/3"
                            : (index + at) % 3 === 1
                              ? "h-3.5 w-1/2"
                              : "h-3.5 w-4/5"
                        }
                      />
                    )}
                  </StickyTableCell>
                ))}
              </StickyTableRow>
            ))
          ) : entries.length === 0 ? (
            <StickyTableFill span={span}>{props.empty}</StickyTableFill>
          ) : (
            <>
              {padTop > 0 ? <StickyTableFill span={span} height={padTop} /> : null}
              {items.map((item) => {
                const entry = TanStackVirtual.entry(entries, item.index)
                if (O.isNone(entry)) return null
                return lineMatch<ReactNode>(entry.value, {
                  Detail: ({ view }) => (
                    <StickyTableBand
                      key={`detail:${view.row.id}`}
                      span={span}
                      quiet
                      ref={grid.measureLine}
                      data-index={item.index}
                      aria-rowindex={item.index + 2}
                    >
                      <Detail view={view} columns={folded} />
                    </StickyTableBand>
                  ),
                  Kind: (kind) => (
                    <KindRow
                      key={`kind:${kind.kind.id}`}
                      entry={kind}
                      span={span}
                      index={item.index}
                      actions={groupActions}
                      readOnly={readOnly}
                    />
                  ),
                  Rest: ({ count }) => (
                    <StickyTableBand key={`rest:${item.index}`} span={span} aria-rowindex={item.index + 2}>
                      <span className="pl-6 text-sm text-muted-foreground">
                        {rowsWord(count)} to settle one at a time
                      </span>
                    </StickyTableBand>
                  ),
                  Group: ({ applied, group: heading }) => (
                    <GroupRow
                      key={`group:${heading.id}`}
                      group={heading}
                      display={allColumns.find((column) => column.id === heading.column)?.display}
                      applied={applied}
                      span={span}
                      index={item.index}
                      lead={O.contains(lead, heading.id)}
                      excluded={excluded}
                      ticks={banding}
                      labels={labels}
                      actions={groupActions}
                      readOnly={readOnly}
                      indent={folded.length > 0}
                      actionsWidth={actionsWidth}
                      measure={grid.measureLine}
                    />
                  ),
                  Row: ({ view }) => {
                    // The headings a row sits under: its kind's, and the nearest group above it when it lists the row.
                    const above = O.flatten(A.get(headings, item.index))
                    const group = O.filter(
                      O.flatMap(above, (above) => above.group),
                      (group) => A.contains(group.rowIds, view.row.id)
                    )
                    return (
                      <Row
                        key={view.row.id}
                        view={view}
                        index={item.index}
                        measure={grid.measureLine}
                        columns={columns}
                        allColumns={allColumns}
                        under={under}
                        dense={density === "compact"}
                        showStatus={showStatus}
                        folded={folded}
                        expanded={HashSet.has(expanded, view.row.id)}
                        onExpand={grid.toggle}
                        words={words}
                        group={group}
                        banded={
                          banding && O.exists(group, (group) => O.isNone(choicesOf(group))) && view.status === "needs"
                        }
                        rowAction={rowAction}
                        cellEditor={props.cellEditor}
                        included={!HashSet.has(excluded, view.row.id)}
                        sectioned={O.exists(above, (above) => above.sectioned)}
                        labels={labels}
                        kinds={kinds}
                        actions={actions}
                        groupActions={groupActions}
                        readOnly={readOnly}
                      />
                    )
                  }
                })
              })}
              {padBottom > 0 ? <StickyTableFill span={span} height={padBottom} /> : null}
            </>
          )}
        </StickyTableBody>
      </StickyTable>
    </StickyTableFrame>
  )
}
