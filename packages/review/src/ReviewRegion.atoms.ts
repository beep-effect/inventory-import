/**
 * One region's atoms hold the tab, search, folds, and focus, and derive the counts, facets, and work list from
 * the caller's atoms. Keep the region's state in atoms so the table and queue agree about the person's decisions.
 * TanStack owns sort, hidden columns, and search. The region applies the selected facets before handing rows
 * to the table.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { Table } from "@tanstack/react-table"
import { createColumnHelper } from "@tanstack/react-table"
import { toast } from "sonner"

import { refCallback } from "@beep/browser/Dom.browser"
import { pageRuntime } from "@beep/browser/PageRuntime.runtime"

import { contentWidth } from "@inventory/ui/ContentWidth.atoms"
import { saveCsv } from "@inventory/ui/SaveFile.browser"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import { Density, density } from "./Density.atoms.ts"
import { appliedGroups, count } from "./Draft/Counts.rules.ts"
import { kindCount, visible, waitingGroups } from "./Draft/Groups.rules.ts"
import { decisionsLeft, workList } from "./Draft/Lines.rules.ts"
import { ReviewText } from "./Draft/ReviewText.rules.ts"
import { fixableBy, viewRows } from "./Draft/Standing.rules.ts"
import type { Act } from "./Draft/values/Act.value.ts"
import type { Action } from "./Draft/values/Action.value.ts"
import { CellMark } from "./Draft/values/CellMark.value.ts"
import { CountStart } from "./Draft/values/CountStart.value.ts"
import type { Counts } from "./Draft/values/Counts.value.ts"
import type { Entry } from "./Draft/values/Entry.value.ts"
import { FacetStart } from "./Draft/values/FacetStart.value.ts"
import type { FixGroup } from "./Draft/values/FixGroup.value.ts"
import type { HistoryBinding } from "./Draft/values/ReviewHistory.value.ts"
import type { ReviewState } from "./Draft/values/ReviewState.value.ts"
import type { RowView } from "./Draft/values/RowView.value.ts"
import { openProblem } from "./Draft/values/RowView.value.ts"
import { TotalCells } from "./Draft/values/TotalCells.value.ts"
import { regionLayout } from "./Region/RegionLayout.atoms.ts"
import type { RowAction } from "./Region/ReviewRegion.rules.ts"
import { FilterId } from "./Region/values/FilterId.value.ts"
import { Layout } from "./Region/values/Layout.value.ts"
import { ListMode } from "./Region/values/ListMode.value.ts"
import { Problem } from "./Region/values/Problem.value.ts"
import type { ProblemKind } from "./Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "./Region/values/ReviewColumn.value.ts"
import type { ReviewRow } from "./Region/values/ReviewRow.value.ts"
import { ReviewWords } from "./Region/values/ReviewWords.value.ts"
import type { RuleFixMode } from "./Region/values/RuleFixMode.value.ts"
import { ruleFixModes } from "./Region/values/RuleFixMode.value.ts"
import type { UntickedRows } from "./SavedProgress/values/UntickedRows.value.ts"
import { AtomContext } from "./internal/atomContext.adapter.ts"
import type { Stop, Wanted } from "./internal/atoms/moves.ts"
import { makeRegionTable } from "./internal/atoms/regionTable.ts"
import { $ReviewId } from "./internal/identity.ts"

class PhoneDrawerChunkNotLoaded extends S.TaggedError<PhoneDrawerChunkNotLoaded, { readonly brand: unique symbol }>()(
  "PhoneDrawerChunkNotLoaded",
  { cause: S.Defect({ includeStack: true }) }
) {}

type DrawerLoader = Extract<
  Parameters<typeof Effect.tryPromise<unknown, PhoneDrawerChunkNotLoaded>>[0],
  { readonly try: unknown }
>["try"]

/** Fetches the drawer ahead of time and logs a failed speculative load. */
export const preloadPhoneDrawer = Effect.fn("review.preloadPhoneDrawer")((load: DrawerLoader) =>
  Effect.tryPromise({
    try: load,
    catch: (cause) => PhoneDrawerChunkNotLoaded.make({ cause })
  }).pipe(Effect.ignore({ log: "Debug", message: "The phone drawer's code, fetched ahead, did not load" }))
)

// Each enum's own guard, made once: these run for every row and every cell.
const isCellMarkApplied = CellMark.guards.applied

/** The caller's rule for a row whose value the person typed: what is still wrong with it, or nothing. */
export type Recheck = (input: {
  readonly row: ReviewRow
  readonly cells: Readonly<Record<string, string>>
}) => O.Option<Problem>

/** The caller's own answer on a row that needs the person, or nothing for a row it does not fit. */
export type RowActionFor = (row: ReviewRow) => O.Option<RowAction>

/**
 * What a region is made from: the caller's atoms. Everything the region's atoms work from is one of these, so
 * nothing the caller says is taken once and kept; only the section's name stays the same.
 */
export interface RegionInput {
  readonly rows: Atom.Atom<ReadonlyArray<ReviewRow>>
  readonly columns: Atom.Atom<ReadonlyArray<ReviewColumn>>
  /** None when the caller has no rule to check a typed value with. */
  readonly recheck: Atom.Atom<O.Option<Recheck>>
  /** The person's decisions with their undo history, as the caller holds them: read here, never written. */
  readonly decisions: Atom.Atom<ReviewState>
  /** Where the decisions as they stand after every press go, an undo and a redo too: whoever keeps them writes them. */
  readonly onState: Atom.Writable<unknown, ReviewState>
  /** Where the caller keeps unticked rows, when it saves the review. */
  readonly unticked?: Atom.Writable<UntickedRows>
  /** Where each press that changed something goes as one act, with its step and its rows. Undo and redo send none. */
  readonly onAct: Atom.Writable<unknown, Act>
  /** The caller's recorded history and the presses it handles. */
  readonly history: O.Option<HistoryBinding>
  readonly problemKinds: Atom.Atom<ReadonlyArray<ProblemKind>>
  /** "apply" where the rules' fixes arrive in force: one the person undid or turned down stays turned down. */
  readonly ruleFixes: Atom.Atom<RuleFixMode>
  /** The caller's words over the defaults: every tab, tag and count says these. */
  readonly words: Atom.Atom<Partial<ReviewWords>>
  /** The caller's own answer per row; none where there is no such answer. */
  readonly rowAction: Atom.Atom<O.Option<RowActionFor>>
  /** True while the person may look but not decide. */
  readonly readOnly: Atom.Atom<boolean>
  /** Names the region's section on the page, so its actions find their own rows where a page has two regions. */
  readonly id: string
}

/** Where focus goes once the next draw is on screen: made in `internal/atoms/moves.ts`, handed on from here. */
export { Wanted } from "./internal/atoms/moves.ts"

const $I = $ReviewId.create("ReviewRegionAtoms")

/** What the region owns and draws besides the decisions: where the person is in the review. */
class RegionUi extends S.Opaque<RegionUi, { readonly brand: unique symbol }>()(
  S.Struct({
    picked: S.Option(FilterId).pipe(S.withConstructorDefault(Effect.succeedNone)),
    kind: S.Option(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    activityOpen: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    whyOpen: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    confirmOpen: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    search: S.String.pipe(S.withConstructorDefault(Effect.succeed(""))),
    folded: S.HashSet(S.String).pipe(S.withConstructorDefault(Effect.sync(() => HashSet.empty()))),
    said: S.String.pipe(S.withConstructorDefault(Effect.succeed(""))),
    split: S.HashSet(S.String).pipe(S.withConstructorDefault(Effect.sync(() => HashSet.empty()))),
    facetPicked: S.Record(S.String, S.Array(S.String)).pipe(S.withConstructorDefault(Effect.sync(() => ({}))))
  }).pipe(
    $I.annoteSchema("RegionUi", {
      description: "The tab, panels, search and other controls owned by one review region"
    })
  )
) {}

/** A single choice in a facet, with the original spellings it matches. */
class FacetOption extends S.Opaque<FacetOption, { readonly brand: unique symbol }>()(
  S.Struct({ key: S.String, label: S.String, values: S.Array(S.String), n: S.Natural }).pipe(
    $I.annoteSchema("FacetOption", { description: "One facet key with its display spelling and matching row count" })
  )
) {}

/** One facet column's choices: spellings that read the same are one choice, with the rows it has in the view on screen. */
export interface Facet {
  readonly column: ReviewColumn
  readonly options: ReadonlyArray<FacetOption>
  readonly picked: ReadonlyArray<string>
}

/** What the region opened on: the first view with something in it, and how much there was to decide. */
class Opened extends S.Opaque<Opened, { readonly brand: unique symbol }>()(
  S.Struct({ filter: FilterId, needs: S.Natural, decisions: S.Natural }).pipe(
    $I.annoteSchema("Opened", { description: "The initial tab and its decision counts when the first rows arrived" })
  )
) {}

/** Where focus is going: the move wanted once the list has changed, and the row "Next problem" last went to. */
export interface Nav {
  readonly wanted: O.Option<Wanted>
  readonly stepped: O.Option<string>
}

const col = createColumnHelper<DataTableFeatures, RowView>()

/** The table's column definitions for the caller's columns: the first is the record's own and cannot be hidden. */
const defsOf = (columns: ReadonlyArray<ReviewColumn>) =>
  col.columns(
    A.map(columns, (column, index) =>
      col.accessor((view) => TotalCells.textOrEmpty(view.cells, column.id), {
        id: column.id,
        header: column.label,
        enableHiding: index !== 0,
        // A facet is not the table's filter: the region filters the rows before the table has them (`shown`).
        enableColumnFilter: false,
        enableGlobalFilter: index === 0 || column.search === true,
        sortFn: "alphanumeric",
        meta: { label: column.label }
      })
    )
  )

/** The work list's rail beside the table (`w-44`). */
const railWidth = 176

/** Everything one region is given, owns and works out, before the table has a say. */
export interface Region {
  /** Names the region's section on the page (`data-review-region`), so focus can be put inside it. */
  readonly id: string
  readonly input: RegionInput
  readonly ui: Atom.Writable<RegionUi>
  readonly views: Atom.Atom<ReadonlyArray<RowView>>
  readonly counts: Atom.Atom<Counts>
  /** Decisions left, a split group counting row by row. */
  readonly left: Atom.Atom<number>
  readonly opened: Atom.Atom<O.Option<Opened>>
  readonly filter: Atom.Atom<FilterId>
  readonly work: Atom.Atom<ReturnType<typeof workList>>
  /** The kind the table shows under "Needs you" on a desk and a tablet; none on a phone and in every other view. */
  readonly activeKind: Atom.Atom<O.Option<string>>
  /** The rows of the view on screen, before the table sorts and searches them. */
  readonly list: Atom.Atom<ReadonlyArray<RowView>>
  /** `list` with the facets the person ticked applied: a row shows when each ticked facet lists its value. */
  readonly shown: Atom.Atom<ReadonlyArray<RowView>>
  /** `shown` as the array the table holds, the same array while the rows shown are. */
  readonly tableData: Atom.Atom<ReadonlyArray<RowView>>
  readonly columnDefs: Atom.Atom<ReturnType<typeof defsOf>>
  readonly hiddenAtFirst: Atom.Atom<{ readonly columnVisibility: Record<string, boolean> }>
  readonly kinds: Atom.Atom<HashMap.HashMap<string, ProblemKind>>
  readonly words: Atom.Atom<ReviewWords>
  /** Whether a kind can be settled on this screen: one test for the region and its table, made once per kinds. */
  readonly fixable: Atom.Atom<ReturnType<typeof fixableBy>>
  /** True where the rules' fixes arrive in force, so a row offers "Reject". */
  readonly rejects: Atom.Atom<boolean>
  readonly facets: Atom.Atom<ReadonlyArray<Facet>>
  readonly groups: Atom.Atom<ReadonlyArray<FixGroup>>
  /**
   * The unticked rows still in their original fix group. Pruned as it is read, never written back: while the rows
   * load there are no groups yet, and writing that empty answer would lose what the person unticked.
   */
  readonly unticked: Atom.Atom<UntickedRows>
  readonly excluded: Atom.Atom<HashSet.HashSet<string>>
  readonly toggleGroupRow: (rowId: string) => void
  /** The columns the problems on screen are about: they stay in the table. */
  readonly subjects: Atom.Atom<HashSet.HashSet<string>>
  /** The work list beside the table on a desk, a row of chips above it on a tablet; only while deciding. */
  readonly listMode: Atom.Atom<O.Option<ListMode>>
  /** The table's room: the page's, less the card's margins and border, and the rail beside it. */
  readonly gridRoom: Atom.Atom<number>
  readonly nav: Atom.Writable<Nav>
  /** The row the table is asked to bring into view; the count makes each ask a new value. */
  readonly reveal: Atom.Writable<O.Option<{ readonly rowId: string; readonly n: number }>>
  /**
   * True from when the region's section appears until it goes. A region that has gone does nothing: a toast's Undo,
   * a key or a late callback that still holds its actions reaches neither the caller's decisions nor the screen.
   */
  readonly present: Atom.Atom<boolean>
  /** The toasts the region has put up for a bulk step, each with an Undo: they go when the region goes. */
  readonly toasts: Atom.Writable<ReadonlyArray<string | number>>
  /** For the region's section: marks the region present while its node is on the page. */
  readonly attach: (node: HTMLElement | null) => undefined | (() => void)
  /** Changes what the region owns: a patch worked out from what it owns now. */
  readonly change: (update: (before: RegionUi) => Partial<RegionUi>) => void
  /**
   * Saves the rows that will not be imported as a CSV with a reason on each line, under the name given: the rows as
   * they stand at the press. The writer is fetched then, so the page never carries it; a toast says when it fails.
   */
  readonly saveNotImported: (fileName: string) => void
}

const facetsOf: {
  (
    facetPicked: RegionUi["facetPicked"],
    views: ReadonlyArray<RowView>,
    list: ReadonlyArray<RowView>
  ): (facetColumns: ReadonlyArray<ReviewColumn>) => ReadonlyArray<Facet>
  (
    facetColumns: ReadonlyArray<ReviewColumn>,
    facetPicked: RegionUi["facetPicked"],
    views: ReadonlyArray<RowView>,
    list: ReadonlyArray<RowView>
  ): ReadonlyArray<Facet>
} = dual(
  4,
  (
    facetColumns: ReadonlyArray<ReviewColumn>,
    facetPicked: RegionUi["facetPicked"],
    views: ReadonlyArray<RowView>,
    list: ReadonlyArray<RowView>
  ): ReadonlyArray<Facet> =>
    A.map(facetColumns, (column) => {
      // Spellings that differ only by spaces around them or by capitals ("Packaging" and "packaging") read the
      // same: one choice that holds both, named by the spelling most rows have.
      const found = MutableHashMap.empty<
        string,
        {
          readonly values: MutableHashSet.MutableHashSet<string>
          readonly n: number
          readonly spellings: Record<string, number>
        }
      >()
      const keyOf = (value: string): string => ReviewText.facet(value)
      for (const view of views) {
        const text = TotalCells.text(view.cells, column.id)
        if (O.isNone(text)) continue
        const value = text.value
        const key = keyOf(value)
        if (Str.isEmpty(key)) continue
        const entry = O.match(MutableHashMap.get(found, key), {
          onNone: () => ({ ...FacetStart.make({}), values: MutableHashSet.empty<string>() }),
          onSome: identity
        })
        MutableHashSet.add(entry.values, value)
        const spelling = ReviewText.comparison(value)
        entry.spellings[spelling] = O.match(O.fromUndefinedOr(entry.spellings[spelling]), {
          onNone: () => CountStart.make({}).value + 1,
          onSome: (count) => count + 1
        })
        MutableHashMap.set(found, key, entry)
      }
      for (const view of list) {
        const text = TotalCells.text(view.cells, column.id)
        if (O.isNone(text)) continue
        const key = keyOf(text.value)
        O.map(MutableHashMap.get(found, key), (entry) => {
          MutableHashMap.set(found, key, { ...entry, n: entry.n + 1 })
        })
      }
      const options = pipe(
        A.fromIterable(found),
        A.map(([key, entry]) =>
          FacetOption.make({
            key,
            label: A.reduce(
              A.sort(
                R.toEntries(entry.spellings),
                Order.mapInput(Order.flip(Order.Number), ([, count]) => count)
              ),
              key,
              (label, [spelling], at) => (at === 0 ? spelling : label)
            ),
            values: [...entry.values],
            n: entry.n
          })
        ),
        A.sort(
          Order.mapInput(
            (a: string, b: string) => Str.localeCompare(b, [], { sensitivity: "base" })(a),
            (option: { readonly label: string }) => option.label
          )
        )
      )
      // A choice whose value is no longer in the file (the person fixed the last row that had it) is dropped.
      const picked = A.filter(
        O.match(R.get(facetPicked, column.id), { onNone: A.empty<string>, onSome: identity }),
        (key) => MutableHashMap.has(found, key)
      )
      return { column, options, picked }
    })
)

/** Makes one region's atoms from what its caller gives it. */
const makeRegion: {
  (registry: AtomRegistry.AtomRegistry): (input: RegionInput) => Region
  (input: RegionInput, registry: AtomRegistry.AtomRegistry): Region
} = dual(2, (input: RegionInput, registry: AtomRegistry.AtomRegistry): Region => {
  const { problemKinds } = input
  const fixable = Atom.map(problemKinds, fixableBy)
  const rejects = Atom.map(input.ruleFixes, (how) => how === ruleFixModes.apply)
  const kinds = Atom.map(problemKinds, (now) => HashMap.fromIterable(A.map(now, (entry) => [entry.id, entry] as const)))
  const words = Atom.map(input.words, (given) => ReviewWords.make(given))
  const id = input.id

  const ui = Atom.make(RegionUi.make({}))
  // One part of what the region owns each, so what is worked out from one is not worked out again for another.
  const picked = Atom.map(ui, (now) => now.picked)
  const kind = Atom.map(ui, (now) => now.kind)
  const split = Atom.map(ui, (now) => now.split)
  const facetPicked = Atom.map(ui, (now) => now.facetPicked)

  const views = Atom.readable((get) =>
    viewRows({
      columns: get(input.columns),
      rows: get(input.rows),
      state: get(input.decisions),
      recheck: get(input.recheck),
      fixable: get(fixable),
      rejects: get(rejects)
    })
  )
  const counts = Atom.map(views, count)
  const left = Atom.readable((get) => decisionsLeft(get(views), get(split)))
  // Open on what needs the person; a file with nothing to decide opens on everything. Said once, from the first
  // rows there are, and kept: the view does not jump when the last decision is taken.
  const opened: Atom.Atom<O.Option<Opened>> = Atom.readable((get) => {
    const before = O.flatten(get.self<O.Option<Opened>>())
    if (O.isSome(before)) return before
    if (A.isReadonlyArrayEmpty(get(input.rows))) return O.none()
    const now = get(counts)
    return Opened.makeOption({
      filter: now.needs > 0 ? "needs" : now.blocked > 0 ? "cannot" : "all",
      needs: now.needs,
      decisions: get(left)
    })
  })
  const filter = Atom.readable((get): FilterId =>
    O.match(get(picked), {
      onNone: () => O.match(get(opened), { onNone: () => "needs", onSome: (opened) => opened.filter }),
      onSome: (picked) => picked
    })
  )
  // The work list: every kind that has had rows since the review opened stays on it, ticked once done.
  const seenKinds: Atom.Atom<HashSet.HashSet<string>> = Atom.readable((get) => {
    const now = get(counts)
    const before = AtomContext.previous(get, () => HashSet.empty<string>())
    const more = A.filter(get(problemKinds), (entry) => kindCount(now, entry.id) > 0 && !HashSet.has(before, entry.id))
    return A.isReadonlyArrayEmpty(more) ? before : A.reduce(more, before, (seen, entry) => HashSet.add(seen, entry.id))
  })
  const work = Atom.readable((get) =>
    workList({ counts: get(counts), problemKinds: get(problemKinds), seen: get(seenKinds) })
  )
  // On a desk and a tablet "Needs you" shows one kind at a time, the one picked on the work list (at first, the
  // first with rows left). A phone goes through every decision in turn.
  const activeKind = Atom.readable((get): O.Option<string> => {
    if (!FilterId.is.needs(get(filter)) || Layout.is.narrow(get(regionLayout))) return O.none()
    const list = get(work)
    const chosen = O.filter(get(kind), (chosen) => A.some(list, (item) => item.kind.id === chosen))
    return O.orElse(chosen, () =>
      O.map(
        O.orElse(
          A.findFirst(list, (item) => item.left > 0),
          () => A.head(list)
        ),
        (item) => item.kind.id
      )
    )
  })
  const list = Atom.readable((get) => visible({ views: get(views), filter: get(filter), kind: get(activeKind) }))
  const columnDefs = Atom.map(input.columns, defsOf)
  // The columns hidden until the person turns them on, as the table is first drawn; later columns do not change it.
  const hiddenAtFirst = Atom.readable((get) => ({
    columnVisibility: R.fromEntries(
      A.map(
        A.filter(get.once(input.columns), (column) => column.hidden === true),
        (column) => [column.id, false]
      )
    )
  }))
  // -- The Filter panel: for each facet column, the values the file has, as the person reads them. Two spellings
  // that differ only by spaces around them ("Serialized" and "Serialized ") read the same, so they are one choice
  // that shows both. `n` counts rows in the view that is showing (Needs you, Ready, All).
  const facetColumns = Atom.map(input.columns, (columns) => A.filter(columns, (column) => column.facet === true))
  const facets = Atom.readable((get) => facetsOf(get(facetColumns), get(facetPicked), get(views), get(list)))
  // The ticked choices filter the rows here, before the table is given them: for each facet with a choice ticked,
  // the file's values behind the ticked choices (two spellings of one choice both count).
  const ticked = Atom.map(facets, (now) =>
    A.flatMap(now, (facet) => {
      const picked = A.filter(facet.options, (option) => A.contains(facet.picked, option.key))
      const values = HashSet.fromIterable(A.flatMap(picked, (option): ReadonlyArray<string> => option.values))
      return HashSet.size(values) === 0 ? [] : [{ column: facet.column.id, values }]
    })
  )
  const shown = Atom.readable((get): ReadonlyArray<RowView> => {
    const rows = get(list)
    const wanted = get(ticked)
    // Nothing ticked: the very list, so nothing that follows it is worked out again.
    return A.isReadonlyArrayEmpty(wanted)
      ? rows
      : A.filter(rows, (view) =>
          A.every(wanted, (facet) =>
            O.exists(TotalCells.text(view.cells, facet.column), (text) => HashSet.has(facet.values, text))
          )
        )
  })
  const tableData = Atom.map(shown, (rows) => [...rows])
  const allWaiting = Atom.map(views, (now) => waitingGroups({ views: now, kind: O.none() }))
  const groups = Atom.readable((get): ReadonlyArray<FixGroup> =>
    FilterId.matchOrElse(
      get(filter),
      {
        auto: () => appliedGroups(get(views)),
        needs: () => {
          const kind = get(activeKind)
          return O.isNone(kind) ? get(allWaiting) : waitingGroups({ views: get(views), kind })
        }
      },
      () => []
    )
  )
  const keptUnticked = O.match(O.fromUndefinedOr(input.unticked), {
    onNone: () => Atom.make<UntickedRows>({}),
    onSome: identity
  })
  const unticked = Atom.readable((get): UntickedRows => {
    const before = get(keptUnticked)
    if (R.isEmptyReadonlyRecord(before)) return before
    const groups = HashMap.fromIterable(A.map(get(allWaiting), (group) => [group.id, group.rowIds] as const))
    const stillInGroup = A.getSomes(
      A.map(R.toEntries(before), ([groupId, rows]) =>
        O.flatMap(HashMap.get(groups, groupId), (members) => {
          const memberIds = HashSet.fromIterable(members)
          const kept = A.filter(rows, (rowId) => HashSet.has(memberIds, rowId))
          if (A.isReadonlyArrayEmpty(kept)) return O.none()
          return O.some([groupId, kept.length === rows.length ? rows : kept] as const)
        })
      )
    )
    return stillInGroup.length === R.size(before) && A.every(stillInGroup, ([id, rows]) => rows === before[id])
      ? before
      : R.fromEntries(stillInGroup)
  })
  const excluded = Atom.map(unticked, (groups) => HashSet.fromIterable(A.flatten(R.values(groups))))
  const toggleGroupRow = (rowId: string) => {
    const group = A.findFirst(registry.get(allWaiting), (group) => A.contains(group.rowIds, rowId))
    O.map(group, ({ id }) => {
      const before = registry.get(unticked)
      const rows = O.match(R.get(before, id), { onNone: A.empty<string>, onSome: identity })
      const next = A.contains(rows, rowId) ? A.filter(rows, (row) => row !== rowId) : A.append(rows, rowId)
      registry.set(keptUnticked, A.isReadonlyArrayEmpty(next) ? R.remove(before, id) : R.set(before, id, next))
    })
  }
  const subjects = Atom.readable((get) => {
    const rows = get(list)
    return HashSet.fromIterable(
      FilterId.matchOrElse(
        get(filter),
        {
          needs: (): ReadonlyArray<string> =>
            O.isSome(get(activeKind))
              ? A.getSomes(A.map(rows, (view) => O.flatMap(openProblem(view), Problem.columnOf)))
              : [],
          // The fixes made for the person are what this view is about: their cells stay in the row.
          auto: (): ReadonlyArray<string> =>
            A.flatMap(rows, (view) => A.filter(R.keys(view.marks), (column) => isCellMarkApplied(view.marks[column])))
        },
        (): ReadonlyArray<string> => []
      )
    )
  })
  const listMode = Atom.readable((get): O.Option<ListMode> => {
    const layout: Layout = get(regionLayout)
    // The phone's drawers (vaul) are their own chunk, fetched here, where the review turns out to be narrow, so the
    // first press opens them at once; never on a desk. Asked for again, the browser hands back the one it has.
    // One that does not load is logged at Debug: nothing is lost, the drawer's own React.lazy meets it when opened.
    if (Layout.is.narrow(layout)) {
      pageRuntime().runFork(preloadPhoneDrawer(() => import("./Region/PhoneDrawer.component.tsx")))
    }
    const shown = (mode: ListMode): O.Option<ListMode> =>
      FilterId.is.needs(get(filter)) && A.isReadonlyArrayNonEmpty(get(work)) ? O.some(mode) : O.none()
    return Layout.match(layout, {
      narrow: () => O.none(),
      medium: () => shown(ListMode.Enum.chips),
      wide: () => shown(ListMode.Enum.rail)
    })
  })
  const gridRoom = Atom.readable((get) => {
    const room = get(contentWidth)
    return room - (room < 640 ? 32 : 48) - 2 - (O.exists(get(listMode), ListMode.is.rail) ? railWidth : 0)
  })

  const nav = Atom.make<Nav>({ wanted: O.none(), stepped: O.none() })
  const reveal = Atom.make<O.Option<{ readonly rowId: string; readonly n: number }>>(O.none())
  const present = Atom.make(false)
  const toasts = Atom.make<ReadonlyArray<string | number>>([])
  const attach = refCallback((node: O.Option<HTMLElement>) => {
    if (O.isNone(node)) return undefined
    registry.set(present, true)
    return () => {
      registry.set(present, false)
      // A toast outlives the screen that put it up: the region takes its own with it, so no Undo is left standing
      // on the next screen (the result of the import, the region drawn again from a newer draft).
      for (const id of registry.get(toasts)) toast.dismiss(id)
      registry.set(toasts, [])
    }
  })

  return {
    id,
    input,
    ui,
    views,
    counts,
    left,
    opened,
    filter,
    work,
    activeKind,
    list,
    tableData,
    columnDefs,
    hiddenAtFirst,
    kinds,
    words,
    fixable,
    rejects,
    facets,
    shown,
    groups,
    unticked,
    excluded,
    toggleGroupRow,
    subjects,
    listMode,
    gridRoom,
    nav,
    reveal,
    present,
    toasts,
    attach,
    // A change that changes nothing is no change: the region is not drawn again for it.
    change: (update) =>
      registry.update(ui, (before) => {
        const patch = update(before)
        const now = { ...before }
        const fields: Readonly<Record<string, unknown>> = now
        const same = A.every(R.toEntries<string, unknown>(patch), ([key, value]) => Object.is(fields[key], value))
        return same ? before : { ...now, ...patch }
      }),
    saveNotImported: (fileName) => {
      const held = {
        views: registry.get(views),
        columns: registry.get(input.columns),
        problemKinds: registry.get(problemKinds),
        words: registry.get(words)
      }
      // The writer brings the CSV reader with it: its own chunk, fetched at the press, as the reader is at the upload.
      pageRuntime().runFork(
        Effect.promise(() => import("./Draft/HeldCsv.rules.ts")).pipe(
          Effect.flatMap((writer) => Effect.sync(() => saveCsv(fileName, writer.heldCsv(held)))),
          Effect.catchCause(() =>
            Effect.sync(() => {
              toast.error("The file was not saved", {
                description: "Try again. If it fails again, reload the page."
              })
            })
          )
        )
      )
    }
  }
})

/** One region's atoms as an atom: made in the registry that first reads it, with that registry to act through. */
export const regionAtom = (input: RegionInput) => Atom.readable((get) => makeRegion(input, get.registry))

/**
 * One region's atoms, made when the region is first drawn and let go with it: its parts (the table, the phone's
 * queue) read the same atoms from here, not from props handed down.
 */
export const RegionScope = ScopedAtom.make(regionAtom)

// ---------------------------------------------------------------------------------------------------------------
// With the table: its order as an atom, the lines drawn, the stops of "Next problem", and the person's actions
// ---------------------------------------------------------------------------------------------------------------

/** What a row can ask the region to do. The same functions for the life of the region, so rows keep their memo. */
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

/** What a group heading can ask for. Each is one undo step. */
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

/** The region's table: what follows from the order it shows the rows in, and what the person can do there. */
export interface RegionTable {
  /** The rows in the order the table shows them: sorted, searched and filtered by the table itself. */
  readonly ordered: Atom.Atom<ReadonlyArray<RowView>>
  /** The table's hidden and shown columns: `false` is off, `true` is one the person turned on, absent is untouched. */
  readonly visibility: Atom.Atom<Readonly<Record<string, boolean>>>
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
  readonly run: {
    (from: O.Option<string>): (action: Action) => void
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

/** What a region has once its table exists, as an atom made in the registry that first reads it. */
export const regionTableAtom = (input: {
  readonly region: Region
  readonly table: Table<DataTableFeatures, RowView>
}) => Atom.readable((get) => makeRegionTable(input, get))

/** What a region has once its table exists, made once from the table the region was first drawn with. */
export const TableScope = ScopedAtom.make(regionTableAtom)

export { Density, density }
