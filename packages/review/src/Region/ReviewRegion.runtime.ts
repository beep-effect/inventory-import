/**
 * One region's runtime: the tab, search, folds and focus it holds, and the counts, facets and work list it works out
 * from the caller's atoms, made in the atom that holds the region (`ReviewRegion.atoms.ts`). Keep the region's state
 * in atoms so the table and queue agree about the person's decisions. TanStack owns sort, hidden columns, and search.
 * The region applies the selected facets before handing rows to the table. Moved from the root's
 * `ReviewRegion.atoms.ts`, which kept the atom that holds it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { createColumnHelper } from "@tanstack/react-table"

import { refCallback } from "@beep/browser/Dom"
import { pageRuntime } from "@beep/browser/PageRuntime"
import type { WordsShape } from "@beep/locale/Words"

import { contentWidth } from "@inventory/ui/ContentWidth.atoms"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { toast } from "@inventory/ui/components/toast"

import { appliedGroups, count } from "../Draft/Counts.rules.ts"
import { kindCount, visible, waitingGroups } from "../Draft/Groups.rules.ts"
import { decisionsLeft, workList } from "../Draft/Lines.rules.ts"
import { ReviewText } from "../Draft/ReviewText.rules.ts"
import { fixableBy, viewRows } from "../Draft/Standing.rules.ts"
import type { Act } from "../Draft/values/Act.value.ts"
import { CellMark } from "../Draft/values/CellMark.value.ts"
import type { Counts } from "../Draft/values/Counts.value.ts"
import { FacetStart } from "../Draft/values/FacetStart.value.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import type { HistoryBinding } from "../Draft/values/ReviewHistory.value.ts"
import type { ReviewState } from "../Draft/values/ReviewState.value.ts"
import { RowView } from "../Draft/values/RowView.value.ts"
import { TotalCells } from "../Draft/values/TotalCells.value.ts"
import type { UntickedRows } from "../SavedProgress/values/UntickedRows.value.ts"
import { $I } from "../internal/identity.ts"
import { AtomContext } from "./AtomContext.rules.ts"
import type { HeldDelivery } from "./HeldDownload.browser.ts"
import { loadHeldWriter, saveHeldRows } from "./HeldDownload.browser.ts"
import type { Wanted } from "./Moves.rules.ts"
import { preloadPhoneDrawer } from "./PhoneDrawer.browser.ts"
import { regionLayout } from "./RegionLayout.atoms.ts"
import type { RowAction, SpellingTally } from "./ReviewRegion.rules.ts"
import { mostSpelled, tallySpelling } from "./ReviewRegion.rules.ts"
import { FilterId } from "./values/FilterId.value.ts"
import { Layout } from "./values/Layout.value.ts"
import { ListMode } from "./values/ListMode.value.ts"
import { Problem } from "./values/Problem.value.ts"
import type { ProblemKind } from "./values/ProblemKind.value.ts"
import type { ReviewColumn } from "./values/ReviewColumn.value.ts"
import type { ReviewRow } from "./values/ReviewRow.value.ts"
import { ReviewWords } from "./values/ReviewWords.value.ts"
import type { RuleFixMode } from "./values/RuleFixMode.value.ts"
import { ruleFixModes } from "./values/RuleFixMode.value.ts"

// Each enum's own guard, made once: these run for every row and every cell.
const isCellMarkApplied = CellMark.guards.Applied

/**
 * The caller's rule for a row whose value the person typed: what is still wrong with it, or nothing.
 *
 * @category models
 */
export type Recheck = (input: {
  readonly row: ReviewRow
  readonly cells: R.ReadonlyRecord<string, string>
}) => O.Option<Problem>

/**
 * The caller's own answer on a row that needs the person, or nothing for a row it does not fit.
 *
 * @category models
 */
export type RowActionFor = (row: ReviewRow) => O.Option<RowAction>

/**
 * What a region is made from: the caller's atoms. Everything the region's atoms work from is one of these, so
 * nothing the caller says is taken once and kept; only the section's name stays the same.
 *
 * @category models
 */
export interface RegionInput {
  readonly rows: Atom.Atom<ReadonlyArray<ReviewRow>>
  readonly columns: Atom.Atom<ReadonlyArray<ReviewColumn>>
  /** None when the caller has no rule to check a typed value with. */
  readonly recheck: Atom.Atom<O.Option<Recheck>>
  /** The person's decisions with their undo history, as the caller holds them: read here, never written. */
  readonly decisions: Atom.Atom<ReviewState>
  /** Where the decisions as they stand after every press go, an undo and a redo too: whoever keeps them writes them. */
  readonly keepState: Atom.Writable<unknown, ReviewState>
  /** Where the caller keeps unticked rows, when it saves the review. */
  readonly unticked?: Atom.Writable<UntickedRows>
  /** Where each press that changed something goes as one act, with its step and its rows. Undo and redo send none. */
  readonly keepAct: Atom.Writable<unknown, Act>
  /** The caller's recorded history and the presses it handles. */
  readonly history: O.Option<HistoryBinding>
  readonly problemKinds: Atom.Atom<ReadonlyArray<ProblemKind>>
  /** "Apply" where the rules' fixes arrive in force: one the person undid or turned down stays turned down. */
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
    $I.annotate("RegionUi", {
      description: "The tab, panels, search and other controls owned by one review region"
    })
  )
) {}

/** A single choice in a facet, with the original spellings it matches. */
class FacetOption extends S.Opaque<FacetOption, { readonly brand: unique symbol }>()(
  S.Struct({ key: S.String, label: S.String, values: S.Array(S.String), n: S.Natural }).pipe(
    $I.annotate("FacetOption", { description: "One facet key with its display spelling and matching row count" })
  )
) {}

/**
 * One facet column's choices: spellings that read the same are one choice, with the rows it has in the view on screen.
 *
 * @category models
 */
export interface Facet {
  readonly column: ReviewColumn
  readonly options: ReadonlyArray<FacetOption>
  readonly picked: ReadonlyArray<string>
}

/** What the region opened on: the first view with something in it, and how much there was to decide. */
class Opened extends S.Opaque<Opened, { readonly brand: unique symbol }>()(
  S.Struct({ filter: FilterId, needs: S.Natural, decisions: S.Natural }).pipe(
    $I.annotate("Opened", { description: "The initial tab and its decision counts when the first rows arrived" })
  )
) {}

/**
 * Where focus is going: the move wanted once the list has changed, and the row "Next problem" last went to.
 *
 * @category models
 */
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

/**
 * Everything one region is given, owns and works out, before the table has a say.
 *
 * @category models
 */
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
  readonly toasts: Atom.Writable<ReadonlyArray<string>>
  /** True from the first download press until the file is saved or the failure is said. */
  readonly downloading: Atom.Atom<boolean>
  /** For the region's section: marks the region present while its node is on the page. */
  readonly attach: (node: HTMLElement | null) => undefined | (() => void)
  /** Changes what the region owns: a patch worked out from what it owns now. */
  readonly change: (update: (before: RegionUi) => Partial<RegionUi>) => void
  /**
   * Saves the rows that will not be imported as a CSV with a reason on each line, under the name given: the rows as
   * they stand at the press, or once the caller's `delivery` is ready. The writer is fetched then, so the page never
   * carries it; a toast says when it fails.
   */
  readonly saveNotImported: (input: {
    readonly fileName: string
    readonly reader: WordsShape
    readonly delivery?: HeldDelivery | undefined
    readonly headings?: readonly [row: string, reason: string] | undefined
  }) => void
}

interface FacetValue {
  readonly value: string
  readonly previous: O.Option<FacetValue>
}

interface FacetTally {
  readonly first: number
  readonly values: HashSet.HashSet<string>
  readonly latest: O.Option<FacetValue>
  readonly n: number
  readonly spellings: SpellingTally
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
      const all = A.reduce(views, HashMap.empty<string, FacetTally>(), (choices, view) => {
        const text = TotalCells.text(view.cells, column.id)
        if (O.isNone(text)) return choices
        const value = text.value
        const key = ReviewText.facet(value)
        if (Str.isEmpty(key)) return choices
        const old = choices.pipe(
          HashMap.get(key),
          O.getOrElse((): FacetTally => ({
            first: HashMap.size(choices),
            values: HashSet.empty(),
            latest: O.none(),
            n: FacetStart.make({}).n,
            spellings: HashMap.empty()
          }))
        )
        const spellings = tallySpelling(old.spellings, ReviewText.comparison(value))
        return HashMap.set(
          choices,
          key,
          HashSet.has(old.values, value)
            ? { ...old, spellings }
            : {
                ...old,
                spellings,
                values: HashSet.add(old.values, value),
                latest: O.some({ value, previous: old.latest })
              }
        )
      })
      const found = A.reduce(list, all, (choices, view) => {
        const text = TotalCells.text(view.cells, column.id)
        return O.isNone(text)
          ? choices
          : HashMap.modify(choices, ReviewText.facet(text.value), (entry) => ({
              ...entry,
              n: entry.n + 1
            }))
      })
      const labeled = found.pipe(
        HashMap.toEntries,
        A.map(([key, entry]) => ({
          key,
          entry,
          label: mostSpelled(entry.spellings)(key)
        }))
      )
      const byLabel: Order.Order<(typeof labeled)[number]> = (a, b) =>
        Str.localeCompare(b.label, [], { sensitivity: "base" })(a.label) || Order.Number(a.entry.first, b.entry.first)
      const options = A.map(A.sort(labeled, byLabel), ({ key, entry, label }) =>
        FacetOption.make({
          key,
          label,
          values: A.reverse(
            A.unfold(
              entry.latest,
              O.map(({ value, previous }): readonly [string, O.Option<FacetValue>] => [value, previous])
            )
          ),
          n: entry.n
        })
      )
      // A choice whose value is no longer in the file (the person fixed the last row that had it) is dropped.
      const picked = R.get(facetPicked, column.id).pipe(
        O.match({ onNone: A.empty<string>, onSome: identity }),
        A.filter((key) => HashMap.has(found, key))
      )
      return { column, options, picked }
    })
)

/**
 * Makes one region's atoms from what its caller gives it.
 *
 * @category constructors
 */
export const makeRegion: {
  /**
   * Data-last. Beginning in proposal mode before any rule is applied.
   *
   * **Example** (Beginning in proposal mode before any rule is applied)
   *
   * ```ts
   * import { makeRegion, type RegionInput } from "./ReviewRegion.runtime.ts"
   * import { proposing } from "@inventory/review/Draft/DraftStart.rules"
   * import { deciding, noActs, noRecheck, noRowAction, noWordsGiven, proposes } from "@inventory/review/Region/ReviewRegion.atoms"
   * import * as O from "effect/Option"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   *
   * import { vi } from "vitest"
   *
   * vi.mock("@inventory/ui/ContentWidth.browser", () => ({ sidebarWasOpen: () => true }))
   * const registry = AtomRegistry.make()
   * const decisions = Atom.make(proposing([]))
   * const input: RegionInput = {
   *   id: "import-review", rows: Atom.make([]), columns: Atom.make([]), decisions, keepState: decisions,
   *   keepAct: noActs, history: O.none(), problemKinds: Atom.make([]), recheck: noRecheck, ruleFixes: proposes,
   *   words: noWordsGiven, rowAction: noRowAction, readOnly: deciding
   * }
   *
   * const region = makeRegion(registry)(input)
   * registry.get(region.rejects) // => false
   * registry.dispose()
   * ```
   */
  (registry: AtomRegistry.AtomRegistry): (input: RegionInput) => Region
  /**
   * Data-first. Opening a review queue with no outstanding decisions.
   *
   * **Example** (Opening a review queue with no outstanding decisions)
   *
   * ```ts
   * import { makeRegion, type RegionInput } from "./ReviewRegion.runtime.ts"
   * import { proposing } from "@inventory/review/Draft/DraftStart.rules"
   * import { deciding, noActs, noRecheck, noRowAction, noWordsGiven, proposes } from "@inventory/review/Region/ReviewRegion.atoms"
   * import * as O from "effect/Option"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   *
   * import { vi } from "vitest"
   *
   * vi.mock("@inventory/ui/ContentWidth.browser", () => ({ sidebarWasOpen: () => true }))
   * const registry = AtomRegistry.make()
   * const decisions = Atom.make(proposing([]))
   * const input: RegionInput = {
   *   id: "import-review", rows: Atom.make([]), columns: Atom.make([]), decisions, keepState: decisions,
   *   keepAct: noActs, history: O.none(), problemKinds: Atom.make([]), recheck: noRecheck, ruleFixes: proposes,
   *   words: noWordsGiven, rowAction: noRowAction, readOnly: deciding
   * }
   *
   * const region = makeRegion(input, registry)
   * registry.get(region.left) // => 0
   * registry.dispose()
   * ```
   */
  (input: RegionInput, registry: AtomRegistry.AtomRegistry): Region
} = dual(2, (input: RegionInput, registry: AtomRegistry.AtomRegistry): Region => {
  const { problemKinds } = input
  const fixable = Atom.map(problemKinds, fixableBy)
  const rejects = Atom.map(input.ruleFixes, (how) => how === ruleFixModes.Apply)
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
      filter: now.needs > 0 ? "Needs" : now.blocked > 0 ? "Cannot" : "All",
      needs: now.needs,
      decisions: get(left)
    })
  })
  const filter = Atom.readable((get): FilterId =>
    O.match(get(picked), {
      onNone: () => O.match(get(opened), { onNone: () => "Needs", onSome: (opened) => opened.filter }),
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
    if (!FilterId.is.Needs(get(filter)) || Layout.is.Narrow(get(regionLayout))) return O.none()
    const list = get(work)
    const chosen = O.filter(get(kind), (chosen) => A.some(list, (item) => item.kind.id === chosen))
    return O.orElse(chosen, () =>
      A.findFirst(list, (item) => item.left > 0).pipe(
        O.orElse(() => A.head(list)),
        O.map((item) => item.kind.id)
      )
    )
  })
  const list = Atom.readable((get) => visible({ views: get(views), filter: get(filter), kind: get(activeKind) }))
  const columnDefs = Atom.map(input.columns, defsOf)
  // The columns hidden until the person turns them on, as the table is first drawn; later columns do not change it.
  const hiddenAtFirst = Atom.readable((get) => ({
    columnVisibility: R.fromIterableWith(
      A.filter(get.once(input.columns), (column) => column.hidden === true),
      (column) => [column.id, false]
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
        Auto: () => appliedGroups(get(views)),
        Needs: () => {
          const kind = get(activeKind)
          return O.isNone(kind) ? get(allWaiting) : waitingGroups({ views: get(views), kind })
        }
      },
      () => []
    )
  )
  const keptUnticked = O.getOrElse(O.fromUndefinedOr(input.unticked), () => Atom.make<UntickedRows>({}))
  const unticked = Atom.readable((get): UntickedRows => {
    const before = get(keptUnticked)
    if (R.isEmptyReadonlyRecord(before)) return before
    const groups = HashMap.fromIterable(A.map(get(allWaiting), (group) => [group.id, group.rowIds] as const))
    const stillInGroup = A.filterMap(
      R.toEntries(before),
      Filter.fromPredicateOption(([groupId, rows]) =>
        groups.pipe(
          HashMap.get(groupId),
          O.flatMap((members) => {
            const memberIds = HashSet.fromIterable(members)
            const kept = A.filter(rows, (rowId) => HashSet.has(memberIds, rowId))
            if (A.isReadonlyArrayEmpty(kept)) return O.none()
            return O.some([groupId, kept.length === rows.length ? rows : kept] as const)
          })
        )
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
      const rows = O.getOrElse(R.get(before, id), A.empty<string>)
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
          Needs: (): ReadonlyArray<string> =>
            O.isSome(get(activeKind))
              ? A.filterMap(
                  rows,
                  Filter.fromPredicateOption((view) => O.flatMap(RowView.openProblem(view), Problem.columnOf))
                )
              : [],
          // The fixes made for the person are what this view is about: their cells stay in the row.
          Auto: (): ReadonlyArray<string> => A.flatMap(rows, (view) => R.keys(R.filter(view.marks, isCellMarkApplied)))
        },
        (): ReadonlyArray<string> => []
      )
    )
  })
  const listMode = Atom.readable((get): O.Option<ListMode> => {
    const layout: Layout = get(regionLayout)
    // The phone's drawers are their own chunk, fetched here, where the review turns out to be narrow, so the
    // first press opens them at once; never on a desk. Asked for again, the browser hands back the one it has.
    // One that does not load is logged at Debug: nothing is lost, the drawer's own React.lazy meets it when opened.
    if (Layout.is.Narrow(layout)) {
      pageRuntime().runFork(preloadPhoneDrawer(() => import("./PhoneDrawer.component.tsx")))
    }
    const shown = (mode: ListMode): O.Option<ListMode> =>
      FilterId.is.Needs(get(filter)) && A.isReadonlyArrayNonEmpty(get(work)) ? O.some(mode) : O.none()
    return Layout.match(layout, {
      Narrow: () => O.none(),
      Medium: () => shown(ListMode.Enum.Chips),
      Wide: () => shown(ListMode.Enum.Rail)
    })
  })
  const gridRoom = Atom.readable((get) => {
    const room = get(contentWidth)
    return room - (room < 640 ? 32 : 48) - 2 - (O.exists(get(listMode), ListMode.is.Rail) ? railWidth : 0)
  })

  const nav = Atom.make<Nav>({ wanted: O.none(), stepped: O.none() })
  const reveal = Atom.make<O.Option<{ readonly rowId: string; readonly n: number }>>(O.none())
  const present = Atom.make(false)
  const toasts = Atom.make<ReadonlyArray<string>>([])
  const downloading = Atom.make(false)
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
    downloading,
    attach,
    // A change that changes nothing is no change: the region is not drawn again for it.
    change: (update) =>
      registry.update(ui, (before) => {
        const patch = update(before)
        const now = Struct.assign(before, {})
        const fields: R.ReadonlyRecord<string, unknown> = now
        const same = A.every(R.toEntries<string, unknown>(patch), ([key, value]) => Object.is(fields[key], value))
        return same ? before : { ...now, ...patch }
      }),
    saveNotImported: ({ fileName, reader, delivery, headings }) => {
      if (registry.get(downloading)) return
      registry.set(downloading, true)
      const heldNow = () => ({
        views: registry.get(views),
        columns: registry.get(input.columns),
        problemKinds: registry.get(problemKinds),
        words: registry.get(words),
        headings
      })
      // The rows and who delivers them are taken in one step, so a caller that records what the file holds reads it of
      // the same moment. Without a delivery there is nothing to wait for and the rows are the press's own.
      const ready = O.match(O.fromUndefinedOr(delivery), {
        onNone: () => Effect.void,
        onSome: (caller) => caller.ready
      })
      const taken = Effect.map(ready, () => ({ held: heldNow(), deliver: delivery?.take() }))
      // The writer brings the CSV reader with it: its own chunk, fetched at the press, as the reader is at the upload.
      pageRuntime().runFork(
        taken.pipe(
          Effect.flatMap(({ held, deliver }) =>
            saveHeldRows({
              fileName,
              held,
              reader,
              writer: loadHeldWriter(() => import("../Draft/HeldCsv.rules.ts")),
              deliver
            })
          ),
          Effect.ensuring(Effect.sync(() => registry.set(downloading, false)))
        )
      )
    }
  }
})
