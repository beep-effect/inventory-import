/**
 * Builds the review table’s row order, displayed entries, Next problem stops and actions for the person reviewing
 * it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"

import type { Table } from "@tanstack/react-table"
import { table_setOptions } from "@tanstack/react-table/static-functions"

import { closest, data, query } from "@beep/browser/Dom"

import { stringify } from "@inventory/ui/Json.rules"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { toast } from "@inventory/ui/components/toast"

import { Outcome, act, actsOf, focusOf, writtenOf } from "../Draft/Act.rules.ts"
import { putBackSentence } from "../Draft/DraftWords.rules.ts"
import { entries as entriesOf, nextKind, sections as sectionsOf } from "../Draft/Lines.rules.ts"
import { ReviewText } from "../Draft/ReviewText.rules.ts"
import { Action } from "../Draft/values/Action.value.ts"
import { Entry } from "../Draft/values/Entry.value.ts"
import type { HistoryBinding, ReviewHistory } from "../Draft/values/ReviewHistory.value.ts"
import { isLeftOut } from "../Draft/values/RowPlace.value.ts"
import { RowView } from "../Draft/values/RowView.value.ts"
import { Step } from "../Draft/values/Step.value.ts"
import { AtomContext } from "./AtomContext.rules.ts"
import { ownedFrames } from "./Frames.browser.ts"
import { Stop, Wanted, isStopRow } from "./Moves.rules.ts"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"
import { regionLayout } from "./RegionLayout.atoms.ts"
import type { RegionReader } from "./RegionReader.atoms.ts"
import type { Region } from "./ReviewRegion.runtime.ts"
import { TanStackTable } from "./TanStackTable.rules.ts"
import { FilterId } from "./values/FilterId.value.ts"
import { Layout } from "./values/Layout.value.ts"
import type { ProblemKind } from "./values/ProblemKind.value.ts"
import type { ReviewRow } from "./values/ReviewRow.value.ts"

/**
 * What a row can ask the region to do. The same functions for the life of the region, so rows keep their memo.
 *
 * @category models
 */
export type RowActions = {
  readonly accept: (rowId: string) => void
  readonly keep: (rowId: string) => void
  readonly leaveOut: (rowId: string) => void
  readonly putBack: (rowId: string) => void
  readonly edit: {
    (column: string, value: string): (rowId: string) => void
    (rowId: string, column: string, value: string): void
  }
  /** Takes a fix that is in force on one cell out again ("Undo this fix"). */
  readonly undoFix: {
    (column: string): (rowId: string) => void
    (rowId: string, column: string): void
  }
  /** Turns a proposal down: the file's value stands and the row waits. Absent where a turned-down fix is offered again. */
  readonly reject: O.Option<(rowId: string, column: string) => void>
  /** The row as it stands now, for comparing two rows that cannot both be imported. */
  readonly peek: (rowId: string) => O.Option<RowView>
}

/**
 * What a group heading can ask for. Each is one undo step.
 *
 * @category models
 */
export type GroupActions = {
  readonly accept: (groupId: string) => void
  readonly choose: {
    (value: string): (groupId: string) => void
    (groupId: string, value: string): void
  }
  /** Take a row out of its group's action, or put it back. */
  readonly toggle: (rowId: string) => void
  /** Take the rules' lossless fixes for these rows in one step. */
  readonly acceptRows: (rowIds: ReadonlyArray<string>) => void
  /** Show or hide the rows under a problem kind's heading. */
  readonly fold: (kindId: string) => void
  readonly leaveOut: (rowIds: ReadonlyArray<string>) => void
  readonly revert: (groupId: string) => void
}

/**
 * The region's table: what follows from the order it shows the rows in, and what the person can do there.
 *
 * @category models
 */
export interface RegionTable {
  /** The rows in the order the table shows them: sorted, searched and filtered by the table itself. */
  readonly ordered: Atom.Atom<ReadonlyArray<RowView>>
  /** The table's hidden and shown columns: `false` is off, `true` is one the person turned on, absent is untouched. */
  readonly visibility: Atom.Atom<R.ReadonlyRecord<string, boolean>>
  /**
   * The lines the table draws. "Needs you" shows the kind picked on the work list: its heading (what its rows need,
   * and its bulk answers), each group of identical fixes above its rows, then the rows settled one at a time.
   */
  readonly lines: Atom.Atom<ReadonlyArray<Entry>>
  /**
   * The rows that need the person in the order the table shows them, sections and all. A folded kind is one stop: its
   * rows are not drawn, and once it is opened they come in the table's order (groups first), which is not the order
   * the kind lists them in. So the stop carries the kind to unfold and its rows to choose among.
   */
  readonly stops: Atom.Atom<ReadonlyArray<Stop>>
  /** The rows on screen that are flagged (they need the person, or cannot be fixed here), for "Why flagged?". */
  readonly flagged: Atom.Atom<ReadonlyArray<ReviewRow>>
  /** A new value whenever a move may have to be settled: the lines changed, or a move was asked for. */
  readonly moves: Atom.Atom<number>
  /** For `moves`: settles the wanted move once the change is on screen. */
  readonly settleSoon: () => void
  /** Applies a review action while the region is on screen, using the originating row to restore focus. */
  readonly run: {
    /**
     * Data-last. Ignoring a late Undo after the region has left the page.
     *
     * **Example** (Ignoring a late Undo after the region has left the page)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { onTestFinished, vi } from "vitest"
     * import { Action } from "@inventory/review/Draft/values/Action.value"
     * import type { RegionTable } from "./RegionTable.runtime.ts"
     * import { tableWithUndo } from "../../test/support/ReviewTable.ts"
     *
     * vi.mock("@inventory/ui/components/toast", () => ({ toast: vi.fn(() => "1"), Toaster: () => null }))
     * vi.hoisted(() => {
     *   vi.stubGlobal("document", { cookie: "" })
     *   vi.stubGlobal("window", { innerWidth: 320, addEventListener() {}, removeEventListener() {} })
     * })
     * onTestFinished(() => { vi.unstubAllGlobals() })
     * const registry = AtomRegistry.make()
     * const fixture = tableWithUndo({ registry, present: false })
     * const table: RegionTable = fixture.table
     * table.run(O.none())(Action.cases.Undo.make({}))
     * fixture.presses.length // => 0
     * registry.dispose()
     * ```
     */
    (from: O.Option<string>): (action: Action) => void
    /**
     * Data-first. Sending the recorded step back to the owner on Undo.
     *
     * **Example** (Sending the recorded step back to the owner on Undo)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { onTestFinished, vi } from "vitest"
     * import { Action } from "@inventory/review/Draft/values/Action.value"
     * import type { RegionTable } from "./RegionTable.runtime.ts"
     * import { tableWithUndo } from "../../test/support/ReviewTable.ts"
     *
     * vi.mock("@inventory/ui/components/toast", () => ({ toast: vi.fn(() => "1"), Toaster: () => null }))
     * vi.hoisted(() => {
     *   vi.stubGlobal("document", { cookie: "" })
     *   vi.stubGlobal("window", { innerWidth: 320, addEventListener() {}, removeEventListener() {} })
     * })
     * onTestFinished(() => { vi.unstubAllGlobals() })
     * const registry = AtomRegistry.make()
     * const fixture = tableWithUndo({ registry, present: true })
     * const table: RegionTable = fixture.table
     * table.run(Action.cases.Undo.make({}), O.none())
     * A.map(fixture.presses, (press) => [press.direction, press.step.step]) // => [["Undo", "edit-price"]]
     * registry.dispose()
     * ```
     */
    (action: Action, from: O.Option<string>): void
  }
  readonly step: (back: boolean) => void
  readonly actions: RowActions
  /** Where the rules' fixes are proposals there is nothing in force to turn down: the rows offer no "Reject". */
  readonly plainActions: RowActions
  readonly groupActions: GroupActions
  /** The undo, redo and stepping keys, heard on the page while this is mounted. */
  readonly keys: Atom.Atom<void>
}

const isActionUndo = Action.guards.Undo
const isActionRedo = Action.guards.Redo
const isActionPutBack = Action.guards.PutBack

/**
 * What is said at the moment of a press. A "Put back" says nothing yet: a kept rival can still leave the row out, and
 * that is known only once the decision has arrived.
 */
const saidAtPress = (press: { readonly action: Action; readonly announcement: string }): string =>
  isActionPutBack(press.action) ? "" : press.announcement

/** The set with `id` taken out when it was in, put in when it was not: a tick or a fold pressed again. */
const flip: {
  (id: string): (set: HashSet.HashSet<string>) => HashSet.HashSet<string>
  (set: HashSet.HashSet<string>, id: string): HashSet.HashSet<string>
} = dual(2, (set: HashSet.HashSet<string>, id: string): HashSet.HashSet<string> =>
  HashSet.has(set, id) ? HashSet.remove(set, id) : HashSet.add(set, id)
)

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    A.contains(["INPUT", "TEXTAREA", "SELECT"], target.tagName) ||
    O.isSome(closest("[role=dialog], [role=alertdialog], [role=menu]")(target)))

/**
 * The table, its review region and the reader of that region.
 *
 * @category models
 */
export type RegionTableInput = {
  readonly region: Region
  readonly table: Table<DataTableFeatures, RowView>
  readonly reader: Atom.Atom<RegionReader>
}

/** Whether a key press is already handled, or lands in a text field, where the browser's own undo applies. */
const keyTaken = (event: KeyboardEvent): boolean => event.defaultPrevented || isTyping(event.target)

/** Ctrl or Cmd with Z, and no Alt: an undo, or a redo with Shift. */
const isUndoChord = (event: KeyboardEvent): boolean =>
  (event.ctrlKey || event.metaKey) && !event.altKey && ReviewText.word(event.key) === "z"

/** Ctrl with Y and no other modifier: a redo. */
const isRedoChord = (event: KeyboardEvent): boolean =>
  event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && ReviewText.word(event.key) === "y"

/** Whether Ctrl, Cmd or Alt is held. */
const hasModifier = (event: KeyboardEvent): boolean => event.ctrlKey || event.metaKey || event.altKey

/**
 * Makes what a region has once its table exists, in the atom that holds it (`ctx`): the table is given the region's
 * rows by a subscription that lives as long as that atom.
 *
 * @category constructors
 */
export const makeRegionTable: {
  /**
   * Data-last. Keeping the table row order for the review.
   *
   * **Example** (Keeping the table row order for the review)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { onTestFinished, vi } from "vitest"
   * import { makeRegionTable } from "./RegionTable.runtime.ts"
   * import { reviewTableInput } from "../../test/support/ReviewTable.ts"
   *
   * vi.mock("@inventory/ui/ContentWidth.browser", () => ({ sidebarWasOpen: () => true }))
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * const registry = AtomRegistry.make()
   * const input = reviewTableInput({ registry, ids: ["brass", "steel"] })
   * const table = registry.get(Atom.readable((ctx) => makeRegionTable(ctx)(input)))
   * A.map(registry.get(table.ordered), (view) => view.row.id) // => ["brass", "steel"]
   * registry.dispose()
   * ```
   */
  (ctx: Atom.AtomContext): (input: RegionTableInput) => RegionTable
  /**
   * Data-first. Leaving ready rows out of the flagged list.
   *
   * **Example** (Leaving ready rows out of the flagged list)
   *
   * ```ts
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { onTestFinished, vi } from "vitest"
   * import { makeRegionTable } from "./RegionTable.runtime.ts"
   * import { reviewTableInput } from "../../test/support/ReviewTable.ts"
   *
   * vi.mock("@inventory/ui/ContentWidth.browser", () => ({ sidebarWasOpen: () => true }))
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * const registry = AtomRegistry.make()
   * const input = reviewTableInput({ registry, ids: ["brass"] })
   * const table = registry.get(Atom.readable((ctx) => makeRegionTable(input, ctx)))
   * registry.get(table.flagged).length // => 0
   * registry.dispose()
   * ```
   */
  (input: RegionTableInput, ctx: Atom.AtomContext): RegionTable
} = dual(2, (input: RegionTableInput, ctx: Atom.AtomContext): RegionTable => {
  const { region, table } = input
  const registry = ctx.registry
  // A focus move or a settle queued before the region unmounts is cancelled with it.
  const frame = ownedFrames(ctx)
  const folded = Atom.map(region.ui, (now) => now.folded)

  // The table's sort and search are its own store's. This is what they say, as one text: the store tells its
  // listeners whenever the table is drawn, and the order is worked out again only when the text is another.
  const said = (): string => stringify([table.atoms.sorting.get(), table.atoms.globalFilter.get()])
  const sorted = Atom.readable((get) => {
    const again = () => get.setSelf(said())
    for (const slice of [table.atoms.sorting, table.atoms.globalFilter]) {
      const subscription = slice.subscribe(again)
      get.addFinalizer(() => subscription.unsubscribe())
    }
    return said()
  })
  // The hook hands the screen a copy of the table; the table itself is the one its columns belong to.
  const core = () => TanStackTable.core(table)
  // How many times the table was given rows here: the order is read again after each.
  const given = Atom.make(0)
  ctx.mount(given)
  // The table is given its rows where the region works them out, in the change that changed them, so the order read
  // next is of these rows and not of the ones it was last drawn with: given as the table's own hook gives them, the
  // options alone, with nothing published. No read of an atom writes the table's options. The vendored hook
  // (`useDataTable`, over TanStack's `useTable`) still sets the table's options, the rows among them, in every draw of
  // the region: that is TanStack's React binding, kept by decision A4, and not ours to change without changing the
  // vendored kit.
  ctx.subscribe(region.tableData, (data) => {
    const own = core()
    if (own.options.data !== data) {
      table_setOptions(own, (before) => ({ ...before, data }), { syncExternalState: false })
    }
    registry.update(given, (n) => n + 1)
  })
  const ordered = Atom.readable((get): ReadonlyArray<RowView> => {
    const data = get(region.tableData)
    get(given)
    get(sorted)
    // Between the region working the rows out and the table being given them (the same change), the table still
    // holds the rows before: the order already read is kept, and `given` reads it again a moment later.
    if (core().options.data !== data) return AtomContext.previous<ReadonlyArray<RowView>>(get, A.empty)
    return A.map(table.getPrePaginatedRowModel().rows, (row) => row.original)
  })
  const visibility = Atom.readable((get): R.ReadonlyRecord<string, boolean> => {
    const subscription = table.atoms.columnVisibility.subscribe((next) => get.setSelf(next))
    get.addFinalizer(() => subscription.unsubscribe())
    return table.atoms.columnVisibility.get()
  })
  const lines = Atom.readable((get): ReadonlyArray<Entry> => {
    const filter = get(region.filter)
    const active = get(region.activeKind)
    const closed = get(folded)
    return FilterId.is.Needs(filter)
      ? sectionsOf({
          list: get(ordered),
          groups: get(region.groups),
          problemKinds: A.filter(
            get(region.input.problemKinds),
            (entry) => O.isNone(active) || O.contains(active, entry.id)
          ),
          collapsed: dual(2, (entry: ProblemKind, _hasGroups: boolean): boolean => HashSet.has(closed, entry.id))
        })
      : entriesOf({ list: get(ordered), groups: get(region.groups), applied: FilterId.is.Auto(filter) })
  })
  const stops = Atom.map(lines, (now): ReadonlyArray<Stop> =>
    A.filterMap(
      now,
      Filter.fromPredicateOption((entry): O.Option<Stop> =>
        Entry.match(entry, {
          Row: ({ view }) => (RowView.guards.Needs(view) ? O.some(Stop.Row({ rowId: view.row.id })) : O.none()),
          Kind: ({ collapsed, kind, rowIds }) =>
            collapsed
              ? O.map(A.head(rowIds), (rowId) => Stop.Folded({ rowId, kindId: kind.id, among: rowIds }))
              : O.none(),
          Group: () => O.none<Stop>(),
          Rest: () => O.none<Stop>()
        })
      )
    )
  )
  const flagged = Atom.map(ordered, (rows) =>
    A.map(
      A.filter(rows, (view) => RowView.guards.Needs(view) || RowView.guards.Cannot(view)),
      (view) => view.row
    )
  )
  const moves = Atom.readable((get) => {
    get(lines)
    get(region.nav)
    // Held here so the region's presence and its toasts are kept for as long as its moves are followed.
    get(region.present)
    get(region.toasts)
    return AtomContext.previous(get, () => 0) + 1
  })

  const want = (wanted: O.Option<Wanted>) => registry.update(region.nav, (before) => ({ ...before, wanted }))
  const section = (): O.Option<HTMLElement> =>
    query({ selector: `[data-review-region="${region.id}"]`, root: document })

  // With nothing left to go to, focus goes to the one action that is left: the import button, or, where the region
  // has none (embedded, or only looking), the table itself. Never to the page's body, from where the person had to
  // press Shift+Tab ninety-nine times to get back.
  const focusLast = () => {
    const root = section()
    const button = O.flatMap(root, (root) => query({ selector: "[data-import-button]", root }))
    if (O.isSome(button) && button.value.checkVisibility()) button.value.focus()
    else
      root.pipe(
        O.flatMap((root) => query({ selector: '[data-slot="sticky-table-frame"]', root })),
        O.map((frame) => frame.focus())
      )
  }
  const focusRow: {
    (toGroup: boolean): (askedRow: O.Option<string>) => void
    (askedRow: O.Option<string>, toGroup: boolean): void
  } = dual(2, (askedRow: O.Option<string>, toGroup: boolean): void => {
    if (O.isNone(askedRow) || !A.some(registry.get(ordered), (view) => view.row.id === askedRow.value)) {
      focusLast()
      return
    }
    const rowId = askedRow.value
    registry.update(region.reveal, (before) =>
      O.some({ rowId, n: O.match(before, { onNone: () => 1, onSome: (asked) => asked.n + 1 }) })
    )
    frame(() => {
      const root = section()
      const row = O.flatMap(root, (root) => query({ selector: `[data-row-id="${CSS.escape(rowId)}"]`, root }))
      // A row under a group's heading is decided by the heading: its accept takes the focus, not the row's tick.
      const group = toGroup ? O.flatMap(row, (row) => data("group")(row)) : O.none<string>()
      const target = group.pipe(
        O.flatMap((group) =>
          O.flatMap(root, (root) =>
            query({ selector: `[data-group-id="${CSS.escape(group)}"] [data-group-accept]`, root })
          )
        ),
        O.orElse(() => O.flatMap(row, (row) => query({ selector: "[data-first-action]", root: row })))
      )
      O.match(target, { onNone: focusLast, onSome: (target) => target.focus() })
    })
  })

  const onPage = (): boolean => registry.get(region.present)

  /** The rows a stop stands for: its own, or every row of the kind it folds. */
  const rowsAt = Stop.$match({ Row: ({ rowId }) => [rowId], Folded: ({ among }) => among })

  /** An undo or a redo that the caller's recorded history takes: it is handed the step, and focus follows its row. */
  const travel = (press: { readonly action: Action; readonly recorded: HistoryBinding }): void => {
    const { action, recorded } = press
    const direction = isActionUndo(action) ? "Undo" : "Redo"
    const stacks = registry.get(recorded.stacks)
    const step = A.head(direction === "Undo" ? stacks.undo : stacks.redo)
    if (O.isSome(step)) {
      registry.set(recorded.onPress, { direction, step: step.value })
      if (registry.get(regionLayout) !== "Narrow") {
        want(O.some(Wanted.Row({ rowId: A.head(step.value.rows), toGroup: false, waited: 0 })))
      }
    }
  }

  /** Where focus goes after a press, and the folded kind it opens to get there. */
  type Moved = { readonly move: O.Option<Wanted>; readonly unfold: O.Option<string> }

  /**
   * The next place on screen that still needs a decision after this press, in the order the table shows them (a
   * folded kind is opened to reach its rows); failing that, the row itself when it still needs one.
   */
  const nextPlace = (press: { readonly changed: ReadonlyArray<string>; readonly from: O.Option<string> }): Moved => {
    const { from } = press
    const changed = MutableHashSet.fromIterable(press.changed)
    const left = (rowId: string): boolean => !MutableHashSet.has(changed, rowId)
    const origin = O.orElse(from, () => A.head(press.changed))
    const places = registry.get(stops)
    const at = A.findFirstIndex(places, (stop) => O.exists(origin, (origin) => A.contains(rowsAt(stop), origin)))
    const ahead = O.match(at, {
      onNone: () => places,
      onSome: (at) => [...A.drop(places, at + 1), ...A.take(places, Math.max(0, at))]
    })
    const next = A.findFirst(ahead, (stop) => A.some(rowsAt(stop), left))
    const stays = O.filter(from, left)
    // Read before the decision is written: advancing follows the kind the person was on.
    const onScreen = registry.get(region.activeKind)
    let unfold: O.Option<string> = O.none()
    const move = next.pipe(
      O.match({
        onNone: () =>
          O.match(stays, {
            onNone: () =>
              O.match(onScreen, {
                onNone: () => Wanted.Row({ rowId: O.none(), toGroup: true, waited: 0 }),
                onSome: (from) => Wanted.Advance({ from: O.some(from) })
              }),
            onSome: (rowId) => Wanted.Row({ rowId: O.some(rowId), toGroup: true, waited: 0 })
          }),
        onSome: (next) =>
          Stop.$match(next, {
            Row: ({ rowId }): Wanted => Wanted.Row({ rowId: O.some(rowId), toGroup: true, waited: 0 }),
            Folded: ({ among, kindId }): Wanted => {
              const ids = A.filter(among, left)
              unfold = O.some(kindId)
              return Wanted.Among({ rowId: A.head(ids), ids, last: false })
            }
          })
      }),
      O.some
    )
    return { move, unfold }
  }

  /** Where focus goes after a press: an undo or a redo returns to the row it names, any other press moves on. */
  const moveAfter = (press: {
    readonly outcome: Outcome
    readonly changed: ReadonlyArray<string>
    readonly from: O.Option<string>
    readonly history: boolean
    readonly narrow: boolean
  }): Moved => {
    // On a phone the queue moves focus to the card that takes the decided one's place.
    if (press.narrow) return { move: O.none(), unfold: O.none() }
    if (press.history) {
      return {
        move: O.some(Wanted.Row({ rowId: focusOf(press.outcome), toGroup: false, waited: 0 })),
        unfold: O.none()
      }
    }
    return nextPlace(press)
  }

  /**
   * A step that settled several rows at once can be taken back from where the eye is: a toast with Undo. It takes
   * back that step only, and only while it is still the last one. The same undo as the toolbar: a press before the
   * caller's history has recorded the step waits until that step is the last one, and a press once a newer step is
   * in force does nothing.
   */
  const offerUndo = (press: {
    readonly outcome: Outcome
    readonly changed: ReadonlyArray<string>
    readonly announcement: string
    readonly actStep: O.Option<Step>
    readonly history: boolean
    readonly narrow: boolean
  }): void => {
    const { announcement, actStep } = press
    if (press.history || press.changed.length <= 1 || press.narrow) return
    const recorded = region.input.history
    const lastStep = A.last(press.outcome.state.undo)
    if (O.isNone(recorded) ? O.isNone(lastStep) : O.isNone(actStep)) return
    const say = registry.get(input.reader).words.say(regionControls)
    const named = (step: { readonly step: string }): boolean => O.contains(actStep, step.step)
    const isHead = (undo: ReadonlyArray<{ readonly step: string }>): boolean => O.exists(A.head(undo), named)
    const onEitherStack = (stacks: ReviewHistory): boolean => A.some(stacks.undo, named) || A.some(stacks.redo, named)
    const undoNow = (): void => {
      run(Action.cases.Undo.make({}), O.none())
    }
    // No recorded history: this step is the last local one, or the press is dropped.
    const undoLocal = (): void => {
      const isLast = O.exists(A.last(registry.get(region.input.decisions).undo), (step) =>
        O.exists(lastStep, (last) => last === step)
      )
      if (isLast) undoNow()
    }
    let waiting = false
    // The step is still being saved. The toolbar's undo, once this step is the last one.
    const waitUntilHead = (binding: HistoryBinding): void => {
      waiting = true
      let stopStacks = (): void => undefined
      let stopPresent = (): void => undefined
      const stop = (): void => {
        const endStacks = stopStacks
        const endPresent = stopPresent
        stopStacks = () => undefined
        stopPresent = () => undefined
        endStacks()
        endPresent()
      }
      stopStacks = registry.subscribe(
        binding.stacks,
        (next) => {
          if (!onPage()) {
            stop()
            return
          }
          if (isHead(next.undo)) {
            stop()
            undoNow()
            return
          }
          if (onEitherStack(next)) stop()
        },
        { immediate: false }
      )
      stopPresent = registry.subscribe(
        region.present,
        (here) => {
          if (!here) stop()
        },
        { immediate: false }
      )
    }
    const shown = toast(announcement, {
      action: {
        label: say(RegionControl.cases.Undo.make({})),
        onAction: () => {
          if (!onPage()) return
          if (O.isNone(recorded)) {
            undoLocal()
            return
          }
          const stacks = registry.get(recorded.value.stacks)
          if (isHead(stacks.undo)) {
            undoNow()
            return
          }
          // On a stack already: a newer decision is in force. A step still saving is on neither stack.
          if (waiting || onEitherStack(stacks)) return
          waitUntilHead(recorded.value)
        }
      }
    })
    registry.update(region.toasts, (before) => [...before, shown])
  }

  /** Ends the wait for the row last put back, once it is told or a newer press has its own message. */
  let stopTelling = (): void => undefined

  /**
   * Says what a "Put back" did, once the row's decision is no longer "Left out" in what the caller holds, which may be
   * a moment after the press. The message is read from the row as it then stands: a kept rival can still leave it out.
   * Any other press was told as it was made.
   */
  const tellPutBack = (action: Action): void => {
    if (!isActionPutBack(action)) return
    const { rowId } = action
    const landed = () =>
      registry.get(region.input.decisions).decisions.pipe(
        HashMap.get(rowId),
        O.exists(({ place }) => isLeftOut(place)),
        Bool.not
      )
    const tell = (views: ReadonlyArray<RowView>): void => {
      if (!landed()) return
      stopTelling()
      const sentence = putBackSentence(registry.get(input.reader).words)
      const kinds = registry.get(region.kinds)
      const words = registry.get(region.words)
      const found = A.findFirst(views, (view) => view.row.id === rowId)
      region.change(() => ({
        said: O.match(found, { onNone: () => "", onSome: (view) => sentence({ view, kinds, words }) })
      }))
    }
    const stopViews = registry.subscribe(region.views, tell, { immediate: false })
    const stopPresent = registry.subscribe(
      region.present,
      (here) => {
        if (!here) stopTelling()
      },
      { immediate: false }
    )
    stopTelling = () => {
      stopTelling = () => undefined
      stopViews()
      stopPresent()
    }
    tell(registry.get(region.views))
  }

  const run: RegionTable["run"] = dual(2, (action: Action, from: O.Option<string>): void => {
    if (!onPage()) return
    const history = isActionUndo(action) || isActionRedo(action)
    const recorded = region.input.history
    if (history && O.isSome(recorded)) {
      travel({ action, recorded: recorded.value })
      return
    }
    const outcome = act({
      columns: registry.get(region.input.columns),
      rows: registry.get(region.input.rows),
      state: registry.get(region.input.decisions),
      action,
      recheck: registry.get(region.input.recheck),
      fixable: registry.get(region.fixable),
      rejects: registry.get(region.rejects)
    })
    if (Outcome.$is("Unchanged")(outcome)) return
    const say = registry.get(input.reader).words.say(regionControls)
    const c = RegionControl.cases
    const announcement = Outcome.$match(outcome, {
      Unchanged: () => "",
      Acted: ({ notice }) => say(notice),
      Travelled: ({ step, notice }) =>
        O.match(step.notice, {
          onNone: () => say(notice),
          onSome: (original) =>
            say((isActionUndo(action) ? c.ActionUndone : c.ActionRedone).make({ step: say(original) }))
        })
    })
    const narrow = Layout.is.Narrow(registry.get(regionLayout))
    const { changed } = outcome
    const { move, unfold } = moveAfter({ outcome, changed, from, history, narrow })
    stopTelling()
    const actStep = A.isReadonlyArrayNonEmpty(writtenOf(outcome))
      ? O.some(Step.make(SecureRandom.uuidV4Unsafe()))
      : O.none()
    Atom.batch(() => {
      want(move)
      region.change((before) => ({
        said: saidAtPress({ action, announcement }),
        folded: O.match(unfold, { onNone: () => before.folded, onSome: (unfold) => flip(before.folded, unfold) })
      }))
      // The region writes no decisions: whoever keeps them (a server draft, the browser) is handed them here.
      registry.set(region.input.keepState, outcome.state)
      // The press itself, as one act under a step made once, here: an undo and a redo wrote nothing to hand on.
      if (O.isSome(actStep)) {
        for (const one of actsOf({ action, outcome, step: actStep.value })) registry.set(region.input.keepAct, one)
      }
    })
    tellPutBack(action)
    offerUndo({ outcome, changed, announcement, actStep, history, narrow })
  })

  const step = (back: boolean) => {
    if (!onPage()) return
    const active = document.activeElement
    const focused =
      active instanceof HTMLElement
        ? O.flatMap(closest("[data-row-id]")(active), (row) => data("rowId")(row))
        : O.none<string>()
    const places = registry.get(stops)
    const here = O.orElse(focused, () => registry.get(region.nav).stepped)
    const at = A.findFirstIndex(places, (entry) => O.contains(here, entry.rowId))
    const next = O.match(at, {
      onNone: () => (back ? A.last(places) : A.head(places)),
      onSome: (at) => (back ? O.orElse(A.get(places, at - 1), () => A.get(places, at)) : A.get(places, at + 1))
    })
    if (O.isNone(next)) {
      const onScreen = registry.get(region.activeKind)
      if (!back && O.isSome(onScreen)) want(O.some(Wanted.Advance({ from: onScreen })))
      else
        at.pipe(
          O.flatMap((at) => A.get(places, at)),
          O.match({
            onNone: () => undefined,
            onSome: (place) => focusRow(O.some(place.rowId), false)
          })
        )
      return
    }
    Stop.$match(next.value, {
      Row: ({ rowId }) => {
        registry.update(region.nav, (before) => ({ ...before, stepped: O.some(rowId) }))
        focusRow(O.some(rowId), false)
      },
      Folded: ({ among, kindId, rowId }) =>
        Atom.batch(() => {
          registry.set(region.nav, {
            stepped: O.some(rowId),
            wanted: O.some(Wanted.Among({ rowId: O.some(rowId), ids: among, last: back }))
          })
          region.change((before) => ({ folded: flip(before.folded, kindId) }))
        })
    })
  }

  // After a decision focus goes to the next row that needs one; after an undo, back to the row.
  const settle = () => {
    const wanted = registry.get(region.nav).wanted
    if (O.isNone(wanted) || !onPage()) return
    const places = registry.get(stops)
    Wanted.$match(wanted.value, {
      // "Next problem" goes down the work list from the kind the person was on: the next kind with rows left, its
      // first row once it is drawn.
      Advance: ({ from }) => {
        const next = nextKind({ list: registry.get(region.work), from })
        if (O.isNone(next) || O.exists(next, (next) => O.contains(from, next))) {
          want(O.none())
          A.head(places).pipe(
            O.map((place) => place.rowId),
            focusRow(false)
          )
          return
        }
        Atom.batch(() => {
          want(O.some(Wanted.First()))
          region.change(() => ({ kind: next }))
        })
      },
      First: () => {
        const first = O.map(A.head(places), (place) => place.rowId)
        registry.set(region.nav, { wanted: O.none(), stepped: first })
        focusRow(first, true)
      },
      Row: (move) => {
        // A caller whose rows follow the decisions a little later: after an undo the row may not be in the list yet.
        // Wait for two frames before falling back.
        const { rowId, waited } = move
        if (O.isSome(rowId) && waited < 2 && !A.some(registry.get(ordered), (view) => view.row.id === rowId.value)) {
          want(O.some(Wanted.Row({ ...move, waited: waited + 1 })))
          return
        }
        want(O.none())
        focusRow(rowId, move.toGroup)
      },
      // A kind was just unfolded to step into it: its first row as drawn (its last, stepping backwards).
      Among: (move) => {
        const drawn = A.filter(places, (stop) => isStopRow(stop) && A.contains(move.ids, stop.rowId))
        const target = (move.last ? A.last(drawn) : A.head(drawn)).pipe(
          O.map((place) => place.rowId),
          O.orElse(() => move.rowId)
        )
        registry.set(region.nav, { wanted: O.none(), stepped: target })
        focusRow(target, false)
      }
    })
  }
  // The atoms change before the rows are drawn: the move is settled a frame later, when they are on screen.
  const settleSoon = () => {
    if (O.isSome(registry.get(region.nav).wanted)) frame(settle)
  }

  const excluded = (groupId: string) => O.getOrElse(R.get(registry.get(region.unticked), groupId), A.empty<string>)
  const actions: RowActions = {
    accept: (rowId) => run(Action.cases.Accept.make({ rowIds: [rowId] }), O.some(rowId)),
    keep: (rowId) => run(Action.cases.Keep.make({ rowId }), O.some(rowId)),
    leaveOut: (rowId) => run(Action.cases.LeaveOut.make({ rowIds: [rowId] }), O.some(rowId)),
    putBack: (rowId) => run(Action.cases.PutBack.make({ rowId }), O.some(rowId)),
    edit: dual(3, (rowId: string, column: string, value: string): void =>
      run(Action.cases.Edit.make({ rowId, column, value }), O.some(rowId))
    ),
    undoFix: dual(2, (rowId: string, column: string): void =>
      run(Action.cases.Revert.make({ rowId, column, how: "Undo" }), O.some(rowId))
    ),
    reject: O.some((rowId: string, column: string) =>
      run(Action.cases.Revert.make({ rowId, column, how: "Reject" }), O.some(rowId))
    ),
    peek: (rowId) => A.findFirst(registry.get(region.views), (view) => view.row.id === rowId)
  }
  const groupActions: GroupActions = {
    accept: (groupId) => run(Action.cases.AcceptGroup.make({ groupId, except: excluded(groupId) }), O.none()),
    choose: dual(2, (groupId: string, value: string): void =>
      run(Action.cases.ChooseGroup.make({ groupId, value, except: excluded(groupId) }), O.none())
    ),
    leaveOut: (rowIds) => run(Action.cases.LeaveOut.make({ rowIds }), O.none()),
    revert: (groupId) => run(Action.cases.RevertGroup.make({ groupId }), O.none()),
    acceptRows: (rowIds) => run(Action.cases.Accept.make({ rowIds }), O.none()),
    toggle: (rowId) => {
      if (onPage()) region.toggleGroupRow(rowId)
    },
    fold: (kindId) => {
      if (onPage()) region.change((before) => ({ folded: flip(before.folded, kindId) }))
    }
  }
  const plainActions: RowActions = { ...actions, reject: O.none() }

  /** J steps to the next place and K to the one before, unmodified and off a phone. */
  const stepByKey = (event: KeyboardEvent): void => {
    if (hasModifier(event) || Layout.is.Narrow(registry.get(regionLayout))) return
    if (event.key === "j" || event.key === "J") step(false)
    else if (event.key === "k" || event.key === "K") step(true)
  }

  // Let go the moment nothing mounts it: a region that has gone must not hear a key meant for the one after it.
  const keys = Atom.setIdleTTL(
    Atom.readable((get) => {
      const onKey = (event: KeyboardEvent) => {
        // Inside a text field the browser's own undo applies.
        if (!onPage() || keyTaken(event)) return
        if (isUndoChord(event)) {
          event.preventDefault()
          run(event.shiftKey ? Action.cases.Redo.make({}) : Action.cases.Undo.make({}), O.none())
          return
        }
        if (isRedoChord(event)) {
          event.preventDefault()
          run(Action.cases.Redo.make({}), O.none())
          return
        }
        stepByKey(event)
      }
      document.addEventListener("keydown", onKey)
      get.addFinalizer(() => document.removeEventListener("keydown", onKey))
    }),
    0
  )

  return {
    ordered,
    visibility,
    lines,
    stops,
    flagged,
    moves,
    settleSoon,
    run,
    step,
    actions,
    plainActions,
    groupActions,
    keys
  }
})
