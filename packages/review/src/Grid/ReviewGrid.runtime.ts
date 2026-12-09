/**
 * One grid's runtime: the lines it draws, the headings each row sits under, the widths for the room it has and
 * what is in view, made in the atom that holds the grid. Moved from `ReviewGrid.atoms.ts`, which holds that atom.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import type { VirtualItem } from "@tanstack/react-virtual"
import { Virtualizer, elementScroll, observeElementOffset, observeElementRect } from "@tanstack/react-virtual"

import { query } from "@beep/browser/Dom"

import { choicesOf } from "../Draft/DraftWords.rules.ts"
import { Entry } from "../Draft/values/Entry.value.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import { RowView } from "../Draft/values/RowView.value.ts"
import { AtomContext } from "../Region/AtomContext.rules.ts"
import { ownedFrames } from "../Region/Frames.browser.ts"
import { regionLayout } from "../Region/RegionLayout.atoms.ts"
import type { RegionTable } from "../Region/RegionTable.runtime.ts"
import type { Region } from "../Region/ReviewRegion.runtime.ts"
import { ColumnSize } from "../Region/values/ColumnSize.value.ts"
import { FilterId } from "../Region/values/FilterId.value.ts"
import { Layout } from "../Region/values/Layout.value.ts"
import { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { $I } from "../internal/identity.ts"
import { planColumns, priorityOf, sameColumnPlan } from "./ColumnPlan.rules.ts"
import { density as keptDensity } from "./Density.atoms.ts"
import { expander, fillLeast } from "./GridWidths.data.ts"
import { actionsFit, measureNeeds, statusFit } from "./GridWidths.rules.ts"
import { reasonColumn } from "./ReviewGrid.data.ts"
import type { Line } from "./ReviewGrid.rules.ts"
import { Opened, lineMatch } from "./ReviewGrid.rules.ts"
import { TanStackVirtual } from "./TanStackVirtual.rules.ts"

// Each enum's own guard, made once: these run for every row and every cell.
const isEntryGroup = Entry.guards.Group
const isEntryRow = Entry.guards.Row

// The product's own tables run 36px rows. A row with a value under the name needs 44; a group heading has two lines.
const rowHeight = 36
const tallRowHeight = 44
/** A group heading: its change, and its reason under it (measured once drawn: a long reason takes more lines). */
const groupHeight = 56
/** A band of one line: a kind's heading, the line after a kind's groups, a row's detail (measured once drawn). */
const bandHeight = 36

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
  }).pipe($I.annotate("Sign", { description: "The grid's line identity and measurement revision" }))
) {
  /** Keeps an unchanged signature and advances the revisions for changed lines. */
  static readonly observe: {
    (before: O.Option<Sign>, next: Pick<Sign, "hash" | "firstKey" | "length">): Sign
    (next: Pick<Sign, "hash" | "firstKey" | "length">): (before: O.Option<Sign>) => Sign
  } = dual(2, (before: O.Option<Sign>, next: Pick<Sign, "hash" | "firstKey" | "length">): Sign => {
    if (O.isNone(before)) return Sign.make(next)
    const previous = before.value
    if (previous.hash === next.hash && previous.firstKey === next.firstKey && previous.length === next.length)
      return previous
    const resetsTop = previous.firstKey !== next.firstKey && Math.abs(previous.length - next.length) > 1
    return Sign.make({ ...next, measure: previous.measure + 1, top: previous.top + (resetsTop ? 1 : 0) })
  })
}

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

/**
 * What one grid works out for the room it has, and the rows the person opened in it.
 *
 * @category models
 */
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
const sameList: {
  <T>(next: ReadonlyArray<T>): (before: ReadonlyArray<T>) => boolean
  <T>(before: ReadonlyArray<T>, next: ReadonlyArray<T>): boolean
} = dual(
  2,
  <T>(before: ReadonlyArray<T>, next: ReadonlyArray<T>): boolean =>
    before.length === next.length && A.every(before, (item, index) => Object.is(item, next[index]))
)

const sameParts: {
  (next: Parts): (before: Parts) => boolean
  (before: Parts, next: Parts): boolean
} = dual(
  2,
  (before: Parts, next: Parts): boolean =>
    sameList(before.columns, next.columns) && sameList(before.under, next.under) && sameList(before.folded, next.folded)
)

const sameSeen: {
  (next: O.Option<Seen>): (before: O.Option<Seen>) => boolean
  (before: O.Option<Seen>, next: O.Option<Seen>): boolean
} = dual(2, (before: O.Option<Seen>, next: O.Option<Seen>): boolean =>
  O.isSome(before) && O.isSome(next)
    ? before.value.startIndex === next.value.startIndex && before.value.endIndex === next.value.endIndex
    : O.isNone(before) && O.isNone(next)
)

/** A group heading whose accept can lead: a rule's fix waiting, taken in one press (no choice to make). */
const canLeadLine = (line: Line): line is Extract<Line, { readonly type: "Group" }> =>
  isEntryGroup(line) && !line.applied && O.isNone(choicesOf(line.group))

/**
 * Makes one grid's atoms and its virtual list, in the atom that holds the grid (`ctx`): the list is given the number
 * of lines by a subscription that lives as long as that atom.
 *
 * @category constructors
 */
export const makeGrid: {
  /**
   * Data-last. Looking up the position of a row in the review grid.
   *
   * **Example** (Looking up the position of a row in the review grid)
   *
   * ```ts
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import * as O from "effect/Option"
   * import { onTestFinished, vi } from "vitest"
   * import { makeGrid } from "./ReviewGrid.runtime.ts"
   * import { regionTable } from "@inventory/review/Region/RegionTable.atoms"
   * import { reviewTableInput } from "../../test/support/ReviewTable.ts"
   *
   * vi.mock("@inventory/ui/components/toast", () => ({ toast: vi.fn(() => "1"), Toaster: () => null }))
   * vi.hoisted(() => {
   *   vi.stubGlobal("document", { cookie: "", createElement: () => ({ getContext: () => null }) })
   *   vi.stubGlobal("window", { innerWidth: 1280, addEventListener() {}, removeEventListener() {} })
   * })
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * const registry = AtomRegistry.make()
   * const input = reviewTableInput({ registry, ids: ["brass", "steel"] })
   * const table = registry.get(regionTable(input))
   * const grid = registry.get(Atom.readable((ctx) => makeGrid(ctx)({ region: input.region, table })))
   * O.getOrNull(grid.indexOf("steel")) // => 1
   * registry.dispose()
   * ```
   */
  (ctx: Atom.AtomContext): (input: { readonly region: Region; readonly table: RegionTable }) => Grid
  /**
   * Data-first. Leaving an empty review grid with no indexed rows.
   *
   * **Example** (Leaving an empty review grid with no indexed rows)
   *
   * ```ts
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import * as O from "effect/Option"
   * import { onTestFinished, vi } from "vitest"
   * import { makeGrid } from "./ReviewGrid.runtime.ts"
   * import { regionTable } from "@inventory/review/Region/RegionTable.atoms"
   * import { reviewTableInput } from "../../test/support/ReviewTable.ts"
   *
   * vi.mock("@inventory/ui/components/toast", () => ({ toast: vi.fn(() => "1"), Toaster: () => null }))
   * vi.hoisted(() => {
   *   vi.stubGlobal("document", { cookie: "", createElement: () => ({ getContext: () => null }) })
   *   vi.stubGlobal("window", { innerWidth: 1280, addEventListener() {}, removeEventListener() {} })
   * })
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * const registry = AtomRegistry.make()
   * const input = reviewTableInput({ registry, ids: [] })
   * const table = registry.get(regionTable(input))
   * const grid = registry.get(Atom.readable((ctx) => makeGrid({ region: input.region, table }, ctx)))
   * O.isNone(grid.indexOf("steel")) // => true
   * grid.list.options.count // => 0
   * registry.dispose()
   * ```
   */
  (input: { readonly region: Region; readonly table: RegionTable }, ctx: Atom.AtomContext): Grid
} = dual(2, (input: { readonly region: Region; readonly table: RegionTable }, ctx: Atom.AtomContext): Grid => {
  const { region, table } = input
  const registry = ctx.registry
  // The redraws queued after the list moves are cancelled with the grid: none runs on a registry already let go.
  const frame = ownedFrames(ctx)
  const readOnly = region.input.readOnly
  const rowAction = region.input.rowAction
  const banding = Atom.map(rowAction, O.isNone)
  // In the grouped views the headings say the status, so the column would be empty: its width goes to the name.
  // Nor when every row showing would say the same word ("Ready", before anything was decided).
  const showStatus = Atom.readable((get) => {
    const filter = get(region.filter)
    return (
      !FilterId.is.Auto(filter) &&
      !FilterId.is.Needs(filter) &&
      A.some(get(table.ordered), (view) => !RowView.guards.Ready(view) || O.isSome(view.decided))
    )
  })
  const statusWidth = Atom.readable((get) =>
    get(showStatus) ? statusFit({ views: get(region.list), kinds: get(region.kinds), words: get(region.words) }) : 0
  )
  const actionsWidth = Atom.readable((get) =>
    Layout.is.Narrow(get(regionLayout))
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
        HashSet.fromIterable(A.filter(R.keys(visibility), (id) => visibility[id] === true)),
        get(region.subjects)
      )
    }),
    Eq.equals
  )
  // Every row that needs the person or cannot be fixed here says why, in its own column after the name and status.
  // So does every row left out: the Left out view says why as All does.
  const reasons = Atom.readable((get) =>
    A.some(
      get(region.list),
      (view) => RowView.guards.Needs(view) || RowView.guards.Cannot(view) || RowView.guards.Out(view)
    )
  )
  const shownColumns = Atom.readable((get): ReadonlyArray<ReviewColumn> => {
    const visibility = get(table.visibility)
    const columns = A.filter(get(region.input.columns), (column) => visibility[column.id] !== false)
    return get(reasons) && A.isReadonlyArrayNonEmpty(columns)
      ? [A.headNonEmpty(columns), reasonColumn, ...A.drop(columns, 1)]
      : columns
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
      const sized = A.map(columns, (column, index) => ({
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
      const detailed = A.some(
        first.folded,
        (id) =>
          !O.exists(
            A.findFirst(columns, (column) => column.id === id),
            (column) => column.under === true
          )
      )
      // Rows with a detail carry a button before their number: a first column sized to its values makes room for it.
      return A.head(sized).pipe(
        O.filter((head) => detailed && ColumnSize.is.Fit(head.size)),
        O.match({
          onNone: () => first,
          onSome: (head) =>
            planColumns({ columns: [{ ...head, need: head.need + expander }, ...A.drop(sized, 1)], fixed, room })
        })
      )
    }),
    // A plan is ids and widths: two that read the same are the same plan.
    sameColumnPlan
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
    return A.isReadonlyArrayEmpty(get(parts).folded) || HashSet.size(open) === 0
      ? lines
      : A.flatMap(lines, (entry): ReadonlyArray<Line> =>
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
    const initial: O.Option<Heading> = O.some({ group: O.none(), sectioned: false })
    const [, found] = A.mapAccum(lines, initial, (current, line) =>
      lineMatch<readonly [O.Option<Heading>, O.Option<Heading>]>(line, {
        Kind: () => [O.some({ group: O.none(), sectioned: true }), O.none()],
        Group: ({ group }) => [O.map(current, ({ sectioned }) => ({ group: O.some(group), sectioned })), O.none()],
        Row: () => [current, current],
        Rest: () => [current, O.none()],
        Detail: () => [current, O.none()]
      })
    )
    return found
  })
  // Group headings change the sizes, and a new filter starts at its first line.
  const sign = Atom.readable((get): Sign => {
    const now = get(entries)
    const hash = A.reduce(now, 0, (hash, entry) => {
      const shape = lineMatch(entry, { Row: () => 1, Detail: () => 2, Group: () => 3, Kind: () => 3, Rest: () => 3 })
      return (Math.imul(hash, 31) + shape) | 0
    })
    const firstKey = O.match(A.head(now), {
      onNone: () => "",
      onSome: (head) =>
        lineMatch(head, {
          Row: (line) => line.view.row.id,
          Detail: () => "detail",
          Group: () => "group",
          Kind: () => "kind",
          Rest: () => "rest"
        })
    })
    return Sign.observe(get.self<Sign>(), { hash, firstKey, length: now.length })
  })
  // A value under the name takes a second line: such rows are 44 px whatever the density, so the virtual list's
  // estimate matches what is drawn.
  const rowSize = Atom.readable((get) =>
    get(keptDensity) === "Comfortable" || A.isReadonlyArrayNonEmpty(get(parts).under) ? tallRowHeight : rowHeight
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
    frame(afterDraw)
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
    frame(afterDraw)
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
    (get) => !get(readOnly) && FilterId.is.Needs(get(region.filter)) && !get(region.ui).confirmOpen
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
