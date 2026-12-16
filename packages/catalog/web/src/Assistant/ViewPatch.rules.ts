/**
 * These pure functions apply assistant changes and take them back. Keep the table's own view as the source
 * of truth, and let a take-back undo only the change it names. The shapes they read are in `values/`; the words of a
 * filter's comparison are in `ViewPatch.data.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { ColumnType } from "@inventory/catalog-contract/Assistant/values/ColumnType.value"
import type { ClearChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ViewOperator } from "@inventory/catalog-contract/Assistant/values/ViewOperator.value"

import { clearedWords, operatorWords } from "./ViewPatch.data.ts"
import { FilterRestore } from "./values/FilterRestore.value.ts"
import { Patch } from "./values/Patch.value.ts"
import { Sort } from "./values/Sort.value.ts"
import { ViewFilter } from "./values/ViewFilter.value.ts"
import { ViewState } from "./values/ViewState.value.ts"

const tableFilterVariant = { Text: "text", Number: "number", Boolean: "boolean", Select: "select" } as const

const labelOf: {
  (id: string): (columns: ColumnCatalog) => string
  (columns: ColumnCatalog, id: string): string
} = dual(2, (columns: ColumnCatalog, id: string): string =>
  O.match(
    A.findFirst(columns, (column) => column.id === id),
    { onNone: () => id, onSome: (column) => column.label }
  )
)

const valueSentence: {
  (values: ReadonlyArray<string>): (column: O.Option<CatalogColumn>) => O.Option<string>
  (column: O.Option<CatalogColumn>, values: ReadonlyArray<string>): O.Option<string>
} = dual(2, (column: O.Option<CatalogColumn>, values: ReadonlyArray<string>): O.Option<string> => {
  if (O.exists(column, (column) => ColumnType.is.Boolean(column.type)))
    return O.some(values[0] === "true" ? "Yes" : "No")
  if (values.length > 1) return O.some(`${A.join(A.dropRight(values, 1), ", ")} or ${values[values.length - 1]}`)
  return A.head(values)
})

/**
 * The change in the past tense, for the list of applied changes.
 *
 * @category formatting
 */
export const describe: {
  /**
   * Data-last: choose the change before looking up the columns.
   *
   * **Example** (Describing an ascending sort without a column label)
   *
   * ```ts
   * import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
   * import { describe } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   *
   * describe(ViewChange.cases.Sort.make({ column: "name", direction: "Asc" }))([])
   * // => "Sorted by name, A to Z"
   * ```
   */
  (change: ViewChange): (columns: ColumnCatalog) => string
  /**
   * Data-first: describe the change with the supplied columns.
   *
   * **Example** (Describing a descending sort without a column label)
   *
   * ```ts
   * import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
   * import { describe } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   *
   * describe([], ViewChange.cases.Sort.make({ column: "name", direction: "Desc" }))
   * // => "Sorted by name, Z to A"
   * ```
   */
  (columns: ColumnCatalog, change: ViewChange): string
} = dual(2, (columns: ColumnCatalog, change: ViewChange): string =>
  ViewChange.match(change, {
    Sort: (change) => {
      const column = A.findFirst(columns, (c) => c.id === change.column)
      const words = O.exists(column, (column) => ColumnType.is.Number(column.type))
        ? change.direction === "Desc"
          ? "high to low"
          : "low to high"
        : change.direction === "Desc"
          ? "Z to A"
          : "A to Z"
      return `Sorted by ${labelOf(columns, change.column)}, ${words}`
    },
    Filter: (change) => {
      const column = A.findFirst(columns, (c) => c.id === change.column)
      const leading = `Filtered: ${labelOf(columns, change.column)} ${operatorWords[change.operator]}`
      if (ViewOperator.is.isEmpty(change.operator) || ViewOperator.is.isNotEmpty(change.operator)) return leading
      return column.pipe(
        valueSentence(change.values),
        O.match({
          onNone: () => `${leading} `,
          onSome: (values) => `${leading} ${values}`
        })
      )
    },
    Search: (change) => (Str.isEmpty(change.text) ? "Stopped searching" : `Searched for “${change.text}”`),
    Hide: (change) => `Hid ${labelOf(columns, change.column)}`,
    Show: (change) => `Showed ${labelOf(columns, change.column)}`,
    Clear: (change) => clearedWords[change.what]
  })
)

/**
 * Applies one change and returns the view after it, with the patch that takes it back. `opened` is the view as the
 * table opens, whose column visibility "clear" returns to.
 *
 * @category combinators
 */
export const applyChange = (input: {
  readonly state: ViewState
  readonly change: ViewChange
  readonly columns: ColumnCatalog
  readonly opened: ViewState
}): { readonly state: ViewState; readonly patch: Patch } => {
  const { state, columns, opened } = input
  // Hiding and showing a column are one change to its visibility: the patch remembers how it stood.
  const visible: {
    (shown: boolean): (column: string) => { readonly state: ViewState; readonly patch: Patch }
    (column: string, shown: boolean): { readonly state: ViewState; readonly patch: Patch }
  } = dual(2, (column: string, shown: boolean): { readonly state: ViewState; readonly patch: Patch } => ({
    state: ViewState.make(Struct.assign(state, { visibility: R.set(state.visibility, column, shown) })),
    patch: Patch.make({
      visibility: O.some(
        R.singleton(column, O.match(R.get(state.visibility, column), { onNone: () => true, onSome: (shown) => shown }))
      )
    })
  }))
  return ViewChange.match(input.change, {
    Sort: (change) => ({
      state: ViewState.make(
        Struct.assign(state, {
          sorting: [Sort.make({ id: change.column, desc: change.direction === "Desc" })]
        })
      ),
      patch: Patch.make({ sorting: O.some(state.sorting) })
    }),
    Filter: (change) => {
      const column = A.findFirst(columns, (c) => c.id === change.column)
      const initial = ViewFilter.make({ id: change.column, operator: change.operator, filterId: `${change.column}-0` })
      const typed = O.match(column, {
        onNone: () => initial,
        onSome: (column) => ViewFilter.make(Struct.assign(initial, { variant: tableFilterVariant[column.type] }))
      })
      const filter = O.exists(column, (column) => ColumnType.is.Select(column.type))
        ? ViewFilter.make(Struct.assign(typed, { value: change.values }))
        : O.match(A.head(change.values), {
            onNone: () => typed,
            onSome: (value) => ViewFilter.make(Struct.assign(typed, { value }))
          })
      const others = A.filter(state.filters, (f) => f.id !== change.column)
      return {
        state: ViewState.make(Struct.assign(state, { filters: [...others, filter] })),
        patch: Patch.make({
          filterRestore: FilterRestore.cases.Column.make({
            column: change.column,
            filters: A.filter(state.filters, (f) => f.id === change.column)
          })
        })
      }
    },
    Search: (change) => ({
      state: ViewState.make(Struct.assign(state, { search: change.text })),
      patch: Patch.make({ search: O.some(state.search) })
    }),
    Hide: (change) => visible(change.column, false),
    Show: (change) => visible(change.column, true),
    Clear: (change) => {
      /** Whether this clear empties one part of the view: its own part, or every part when it clears everything. */
      const clears = (part: typeof change.what): boolean => change.what === "Everything" || change.what === part
      return {
        state: ViewState.make({
          sorting: clears("Sorting") ? [] : state.sorting,
          filters: clears("Filters") ? [] : state.filters,
          search: clears("Search") ? "" : state.search,
          visibility: clears("Columns") ? opened.visibility : state.visibility
        }),
        patch: Patch.make({
          sorting: O.liftPredicate(state.sorting, () => clears("Sorting")),
          filterRestore: clears("Filters")
            ? FilterRestore.cases.All.make({ filters: state.filters })
            : FilterRestore.cases.None.make({}),
          search: O.liftPredicate(state.search, () => clears("Search")),
          visibility: O.liftPredicate(state.visibility, () => clears("Columns"))
        })
      }
    }
  })
}

/**
 * Puts back what one patch holds, leaving every other part of the view as it is now.
 *
 * @category combinators
 */
export const revert: {
  /**
   * Data-last. Keeping column visibility when undoing a search.
   *
   * **Example** (Keeping column visibility when undoing a search)
   *
   * ```ts
   * import { revert } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   * import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
   * import * as O from "effect/Option"
   *
   * const state = ViewState.make({ sorting: [], filters: [], visibility: { sku: false }, search: "bolt" })
   * const patch = Patch.make({ search: O.some("washer") })
   *
   * revert(patch)(state).visibility // => { sku: false }
   * ```
   */
  (patch: Patch): (state: ViewState) => ViewState
  /**
   * Data-first. Restoring the previous search text.
   *
   * **Example** (Restoring the previous search text)
   *
   * ```ts
   * import { revert } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   * import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
   * import * as O from "effect/Option"
   *
   * const state = ViewState.make({ sorting: [], filters: [], visibility: { sku: false }, search: "bolt" })
   * const patch = Patch.make({ search: O.some("washer") })
   *
   * revert(state, patch).search // => "washer"
   * ```
   */
  (state: ViewState, patch: Patch): ViewState
} = dual(2, (state: ViewState, patch: Patch): ViewState =>
  ViewState.make({
    sorting: O.match(patch.sorting, { onNone: () => state.sorting, onSome: (sorting) => sorting }),
    filters: FilterRestore.match(patch.filterRestore, {
      None: () => state.filters,
      All: ({ filters }) => filters,
      Column: ({ column, filters }) => [...A.filter(state.filters, (filter) => filter.id !== column), ...filters]
    }),
    visibility: O.match(patch.visibility, {
      onNone: () => state.visibility,
      onSome: (visibility) => ({ ...state.visibility, ...visibility })
    }),
    search: O.match(patch.search, { onNone: () => state.search, onSome: (search) => search })
  })
)

/**
 * Applies changes in order, returning the view after them and one patch per change.
 *
 * @category combinators
 */
export const applyAll = (input: {
  readonly state: ViewState
  readonly changes: ReadonlyArray<ViewChange>
  readonly columns: ColumnCatalog
  readonly opened: ViewState
}): {
  readonly state: ViewState
  readonly patches: ReadonlyArray<Patch>
  readonly applied: ReadonlyArray<{ readonly change: ViewChange; readonly patch: Patch }>
} => {
  const [state, applied] = A.mapAccum(input.changes, input.state, (state, change) => {
    const next = applyChange({ state, change, columns: input.columns, opened: input.opened })
    return [next.state, { change, patch: next.patch }]
  })
  return { state, patches: A.map(applied, (entry) => entry.patch), applied }
}

/**
 * Takes back several changes, the last one first, so the view ends as it was before the first.
 *
 * @category combinators
 */
export const revertAll: {
  /**
   * Data-last. Retaining the current search with no changes to undo.
   *
   * **Example** (Retaining the current search with no changes to undo)
   *
   * ```ts
   * import { revertAll } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   * import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
   * import * as O from "effect/Option"
   *
   * const state = ViewState.make({ sorting: [], filters: [], visibility: { sku: false }, search: "bolt" })
   * const patch = Patch.make({ search: O.some("washer") })
   *
   * revertAll([])(revertAll(state, [patch])).search // => "washer"
   * ```
   */
  (patches: ReadonlyArray<Patch>): (state: ViewState) => ViewState
  /**
   * Data-first. Undoing successive searches in reverse order.
   *
   * **Example** (Undoing successive searches in reverse order)
   *
   * ```ts
   * import { revertAll } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   * import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
   * import * as O from "effect/Option"
   *
   * const state = ViewState.make({ sorting: [], filters: [], visibility: { sku: false }, search: "bolt" })
   * const patch = Patch.make({ search: O.some("washer") })
   *
   * const later = Patch.make({ search: O.some("nut") })
   * revertAll(state, [patch, later]).search // => "washer"
   * ```
   */
  (state: ViewState, patches: ReadonlyArray<Patch>): ViewState
} = dual(2, (state: ViewState, patches: ReadonlyArray<Patch>): ViewState =>
  A.reduceRight(patches, state, (view, patch) => revert(view, patch))
)

// The part of the view a change sets: the order, the search, one column's filter or visibility, or every column's
// (a clear) when the column is none. Held in memory only, to tell whether a later change overtook an earlier one.
type Target = Data.TaggedEnum<{
  readonly Sorting: {}
  readonly Search: {}
  readonly Filter: { readonly column: O.Option<string> }
  readonly Column: { readonly column: O.Option<string> }
}>
const Target = Data.taggedEnum<Target>()

const clearTargets: R.ReadonlyRecord<ClearChange["what"], ReadonlyArray<Target>> = {
  Everything: [
    Target.Sorting(),
    Target.Filter({ column: O.none() }),
    Target.Search(),
    Target.Column({ column: O.none() })
  ],
  Filters: [Target.Filter({ column: O.none() })],
  Sorting: [Target.Sorting()],
  Search: [Target.Search()],
  Columns: [Target.Column({ column: O.none() })]
}

const targets: (change: ViewChange) => ReadonlyArray<Target> = ViewChange.match({
  Sort: () => [Target.Sorting()],
  Filter: (change) => [Target.Filter({ column: O.some(change.column) })],
  Search: () => [Target.Search()],
  Hide: (change) => [Target.Column({ column: O.some(change.column) })],
  Show: (change) => [Target.Column({ column: O.some(change.column) })],
  Clear: (change) => clearTargets[change.what]
})

// Two columns overlap when they are the same, or when either is every column.
const sameColumn: {
  (b: O.Option<string>): (a: O.Option<string>) => boolean
  (a: O.Option<string>, b: O.Option<string>): boolean
} = dual(2, (a: O.Option<string>, b: O.Option<string>): boolean => O.isNone(a) || O.isNone(b) || a.value === b.value)

const touches: {
  (b: Target): (a: Target) => boolean
  (a: Target, b: Target): boolean
} = dual(2, (a: Target, b: Target): boolean =>
  Target.$match(a, {
    Sorting: () => Target.$is("Sorting")(b),
    Search: () => Target.$is("Search")(b),
    Filter: ({ column }) => Target.$is("Filter")(b) && sameColumn(column, b.column),
    Column: ({ column }) => Target.$is("Column")(b) && sameColumn(column, b.column)
  })
)

/**
 * Whether a later change set the same part of the view (the order, one column's filter, one column's visibility):
 * then the earlier change no longer shows, and taking it back must not undo the later one.
 *
 * @category predicates
 */
export const overtaken: {
  /**
   * Data-last. Keeping a change when no later edit supersedes it.
   *
   * **Example** (Keeping a change when no later edit supersedes it)
   *
   * ```ts
   * import { SortChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
   * import { overtaken } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   *
   * const byName = SortChange.make({ column: "name", direction: "Asc" })
   * overtaken([])(byName) // => false
   * ```
   */
  (later: ReadonlyArray<ViewChange>): (change: ViewChange) => boolean
  /**
   * Data-first. Recognizing a superseded sort.
   *
   * **Example** (Recognizing a superseded sort)
   *
   * ```ts
   * import { SortChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
   * import { overtaken } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   *
   * const byName = SortChange.make({ column: "name", direction: "Asc" })
   * const bySku = SortChange.make({ column: "sku", direction: "Asc" })
   * overtaken(byName, [bySku]) // => true
   * ```
   */
  (change: ViewChange, later: ReadonlyArray<ViewChange>): boolean
} = dual(2, (change: ViewChange, later: ReadonlyArray<ViewChange>): boolean =>
  A.some(later, (next) => A.some(targets(change), (a) => A.some(targets(next), (b) => touches(a, b))))
)

/**
 * A change as the conversation keeps it: what it was, what takes it back, and whether the person removed it.
 *
 * @category models
 */
export type Kept = { readonly change: ViewChange; readonly patch: Patch; readonly removed: boolean }

/**
 * Takes one change back. What it replaced is put back, unless that was itself a change the person removed since:
 * then what that one replaced is put back too, so a removed change never returns.
 *
 * @category combinators
 */
export const takeBack: {
  /**
   * Data-last. Skipping a previously removed search during undo.
   *
   * **Example** (Skipping a previously removed search during undo)
   *
   * ```ts
   * import { takeBack } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   * import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   * import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
   * import * as O from "effect/Option"
   *
   * const state = ViewState.make({ sorting: [], filters: [], visibility: { sku: false }, search: "bolt" })
   * const patch = Patch.make({ search: O.some("washer") })
   * const kept = { change: ViewChange.cases.Search.make({ text: "bolt" }), patch, removed: false }
   *
   * const earlier = { ...kept, removed: true, patch: Patch.make({ search: O.some("nut") }) }
   * takeBack(kept, [earlier])(state).search // => "nut"
   * ```
   */
  (kept: Kept, earlier: ReadonlyArray<Kept>): (state: ViewState) => ViewState
  /**
   * Data-first. Returning to the search before this change.
   *
   * **Example** (Returning to the search before this change)
   *
   * ```ts
   * import { takeBack } from "@inventory/catalog-web/Assistant/ViewPatch.rules"
   * import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
   * import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
   * import { Patch } from "@inventory/catalog-web/Assistant/values/Patch.value"
   * import * as O from "effect/Option"
   *
   * const state = ViewState.make({ sorting: [], filters: [], visibility: { sku: false }, search: "bolt" })
   * const patch = Patch.make({ search: O.some("washer") })
   * const kept = { change: ViewChange.cases.Search.make({ text: "bolt" }), patch, removed: false }
   *
   * takeBack(state, kept, []).search // => "washer"
   * ```
   */
  (state: ViewState, kept: Kept, earlier: ReadonlyArray<Kept>): ViewState
} = dual(3, (state: ViewState, kept: Kept, earlier: ReadonlyArray<Kept>): ViewState => {
  const removed = Iterable.filter(A.reverse(earlier), (before) => overtaken(kept.change, [before.change]))
  return Iterable.reduce(
    Iterable.takeWhile(removed, (before) => before.removed),
    revert(state, kept.patch),
    (next, before) => revert(next, before.patch)
  )
})
