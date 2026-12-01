/**
 * These pure functions apply assistant changes and take them back. Keep the table's own view as the source
 * of truth, and let a take-back undo only the change it names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { ColumnType } from "@inventory/catalog-contract/Assistant/values/ColumnType.value"
import type { ClearChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ViewOperator } from "@inventory/catalog-contract/Assistant/values/ViewOperator.value"
import { FilterOperator } from "@inventory/catalog-contract/Item/values/FilterOperator.value"
import { FilterVariant } from "@inventory/catalog-contract/Item/values/FilterVariant.value"

/** One sort as captured by an undo patch. */
export class Sort extends S.Opaque<Sort, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, desc: S.Boolean }).annotate({ description: "One column in the table sort order" })
) {}
export declare namespace Sort {
  export interface Encoded {
    readonly id: string
    readonly desc: boolean
  }
}
export class ViewFilter extends S.Opaque<ViewFilter, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The filtered column" }),
    value: S.Union([S.String, S.Array(S.String)]).pipe(
      S.annotateKey({ description: "The filter value or selected list of values" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    variant: FilterVariant.pipe(S.withConstructorDefault(Effect.succeed("text" as const))),
    operator: FilterOperator.annotateKey({ description: "The comparison applied by the table" }),
    filterId: S.String.annotateKey({ description: "The table filter instance identifier" })
  }).annotate({ description: "A table filter captured for the assistant and its undo patches" })
) {}
export declare namespace ViewFilter {
  export interface Encoded {
    readonly id: string
    readonly value: string | ReadonlyArray<string>
    readonly variant: FilterVariant.Encoded
    readonly operator: FilterOperator.Encoded
    readonly filterId: string
  }
}

/** The parts of a table's state the assistant may change. A column missing from `visibility` is shown. */
export class ViewState extends S.Opaque<ViewState, { readonly brand: unique symbol }>()(
  S.Struct({
    sorting: S.Array(Sort),
    filters: S.Array(ViewFilter),
    visibility: S.Record(S.String, S.Boolean),
    search: S.String
  }).annotate({ description: "The sorting, filters, visibility and search of the table" })
) {}
export declare namespace ViewState {
  export interface Encoded {
    readonly sorting: ReadonlyArray<Sort.Encoded>
    readonly filters: ReadonlyArray<ViewFilter.Encoded>
    readonly visibility: Readonly<Record<string, boolean>>
    readonly search: string
  }
}

const FilterRestore = S.TaggedUnion({
  None: {},
  Column: { column: S.String, filters: S.Array(ViewFilter) },
  All: { filters: S.Array(ViewFilter) }
}).annotate({ description: "Which filters an undo operation restores" })

/** What takes one change back: each part it holds is put back as it was before the change. */
class StoredPatch extends S.Opaque<StoredPatch, { readonly brand: unique symbol }>()(
  S.Struct({
    sorting: Sort.pipe(
      S.Array,
      S.annotateKey({ description: "The previous order of the table" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    column: S.String.annotateKey({ description: "The column whose prior filters are restored" }).pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    columnFilters: ViewFilter.pipe(
      S.Array,
      S.annotateKey({ description: "The previous filters on the column named by this patch" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    filters: ViewFilter.pipe(
      S.Array,
      S.annotateKey({ description: "The previous filters on all columns, which take precedence over one column" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    visibility: S.Record(S.String, S.Boolean).pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    search: S.String.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
  }).annotate({ description: "The previous table values restored when one change is undone" })
) {}
class PatchModel extends S.Opaque<PatchModel, { readonly brand: unique symbol }>()(
  S.Struct({
    sorting: StoredPatch.fields.sorting,
    filterRestore: FilterRestore.pipe(
      S.annotateKey({ description: "Filters restored by undo" }),
      S.withConstructorDefault(Effect.succeed(FilterRestore.cases.None.make({})))
    ),
    visibility: StoredPatch.fields.visibility,
    search: StoredPatch.fields.search
  }).annotate({ description: "The table state restored by undo" })
) {}

/** Decodes historical filter combinations with the same precedence the undo operation always used. */
export const Patch = StoredPatch.pipe(
  S.decodeTo(
    S.toType(PatchModel),
    SchemaTransformation.transform({
      decode: ({ sorting, column, columnFilters, filters, visibility, search }: StoredPatch): PatchModel =>
        PatchModel.make({
          sorting,
          visibility,
          search,
          filterRestore: O.match(filters, {
            onSome: (filters) => FilterRestore.cases.All.make({ filters }),
            onNone: () =>
              O.match(column, {
                onNone: () => FilterRestore.cases.None.make({}),
                onSome: (column) =>
                  FilterRestore.cases.Column.make({
                    column,
                    filters: O.match(columnFilters, { onNone: A.empty, onSome: (filters) => filters })
                  })
              })
          })
        }),
      encode: ({ sorting, filterRestore, visibility, search }: PatchModel): StoredPatch =>
        StoredPatch.make({
          sorting,
          visibility,
          search,
          ...FilterRestore.match(filterRestore, {
            None: () => ({}),
            Column: ({ column, filters }) => ({ column: O.some(column), columnFilters: O.some(filters) }),
            All: ({ filters }) => ({ filters: O.some(filters) })
          })
        })
    })
  )
)
export type Patch = typeof Patch.Type
export declare namespace Patch {
  export interface Encoded {
    readonly sorting?: ReadonlyArray<Sort.Encoded>
    readonly column?: string
    readonly columnFilters?: ReadonlyArray<ViewFilter.Encoded>
    readonly filters?: ReadonlyArray<ViewFilter.Encoded>
    readonly visibility?: Readonly<Record<string, boolean>>
    readonly search?: string
  }
}

const operatorWords: Record<ViewOperator, string> = {
  iLike: "contains",
  notILike: "does not contain",
  eq: "is",
  ne: "is not",
  inArray: "is",
  notInArray: "is not",
  lt: "is below",
  lte: "is at most",
  gt: "is above",
  gte: "is at least",
  isEmpty: "is not set",
  isNotEmpty: "is set"
}

const labelOf: {
  (id: string): (columns: ColumnCatalog) => string
  (columns: ColumnCatalog, id: string): string
} = dual(2, (columns: ColumnCatalog, id: string): string =>
  O.match(
    A.findFirst(columns, (column) => column.id === id),
    { onNone: () => id, onSome: (column) => column.label }
  )
)

const valueWords: {
  (values: ReadonlyArray<string>): (column: O.Option<CatalogColumn>) => O.Option<string>
  (column: O.Option<CatalogColumn>, values: ReadonlyArray<string>): O.Option<string>
} = dual(2, (column: O.Option<CatalogColumn>, values: ReadonlyArray<string>): O.Option<string> => {
  if (O.exists(column, (column) => ColumnType.is.boolean(column.type)))
    return O.some(values[0] === "true" ? "Yes" : "No")
  if (values.length > 1) return O.some(`${A.join(A.dropRight(values, 1), ", ")} or ${values[values.length - 1]}`)
  return A.head(values)
})

/**
 * The change in the past tense, for the list of applied changes.
 *
 * @example describe(columns, { kind: "sort", column: "name", direction: "desc" }) // "Sorted by Name, Z to A"
 */
export const describe: {
  (change: ViewChange): (columns: ColumnCatalog) => string
  (columns: ColumnCatalog, change: ViewChange): string
} = dual(2, (columns: ColumnCatalog, change: ViewChange): string =>
  ViewChange.match(change, {
    sort: (change) => {
      const column = A.findFirst(columns, (c) => c.id === change.column)
      const words = O.exists(column, (column) => ColumnType.is.number(column.type))
        ? change.direction === "desc"
          ? "high to low"
          : "low to high"
        : change.direction === "desc"
          ? "Z to A"
          : "A to Z"
      return `Sorted by ${labelOf(columns, change.column)}, ${words}`
    },
    filter: (change) => {
      const column = A.findFirst(columns, (c) => c.id === change.column)
      const leading = `Filtered: ${labelOf(columns, change.column)} ${operatorWords[change.operator]}`
      if (ViewOperator.is.isEmpty(change.operator) || ViewOperator.is.isNotEmpty(change.operator)) return leading
      return O.match(valueWords(column, change.values), {
        onNone: () => `${leading} `,
        onSome: (values) => `${leading} ${values}`
      })
    },
    search: (change) => (Str.isEmpty(change.text) ? "Stopped searching" : `Searched for “${change.text}”`),
    hide: (change) => `Hid ${labelOf(columns, change.column)}`,
    show: (change) => `Showed ${labelOf(columns, change.column)}`,
    clear: (change) =>
      change.what === "everything"
        ? "Cleared the search, the filters, the order and the hidden columns"
        : change.what === "sorting"
          ? "Cleared the order"
          : `Cleared the ${change.what}`
  })
)

/**
 * Applies one change and returns the view after it, with the patch that takes it back. `opened` is the view as the
 * table opens, which "clear" returns to.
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
    state: ViewState.make({ ...state, visibility: { ...state.visibility, [column]: shown } }),
    patch: Patch.make({
      visibility: O.some({
        [column]: O.match(R.get(state.visibility, column), { onNone: () => true, onSome: (shown) => shown })
      })
    })
  }))
  return ViewChange.match(input.change, {
    sort: (change) => ({
      state: ViewState.make({
        ...state,
        sorting: [Sort.make({ id: change.column, desc: change.direction === "desc" })]
      }),
      patch: Patch.make({ sorting: O.some(state.sorting) })
    }),
    filter: (change) => {
      const column = A.findFirst(columns, (c) => c.id === change.column)
      const initial = ViewFilter.make({ id: change.column, operator: change.operator, filterId: `${change.column}-0` })
      const typed = O.match(column, {
        onNone: () => initial,
        onSome: (column) => ViewFilter.make({ ...initial, variant: column.type })
      })
      const filter = O.exists(column, (column) => ColumnType.is.select(column.type))
        ? ViewFilter.make({ ...typed, value: change.values })
        : O.match(A.head(change.values), {
            onNone: () => typed,
            onSome: (value) => ViewFilter.make({ ...typed, value })
          })
      const others = A.filter(state.filters, (f) => f.id !== change.column)
      return {
        state: ViewState.make({ ...state, filters: [...others, filter] }),
        patch: Patch.make({
          filterRestore: FilterRestore.cases.Column.make({
            column: change.column,
            filters: A.filter(state.filters, (f) => f.id === change.column)
          })
        })
      }
    },
    search: (change) => ({
      state: ViewState.make({ ...state, search: change.text }),
      patch: Patch.make({ search: O.some(state.search) })
    }),
    hide: (change) => visible(change.column, false),
    show: (change) => visible(change.column, true),
    clear: (change) => {
      const all = change.what === "everything"
      return {
        state: ViewState.make({
          sorting: all || change.what === "sorting" ? [] : state.sorting,
          filters: all || change.what === "filters" ? [] : state.filters,
          search: all || change.what === "search" ? "" : state.search,
          visibility: all || change.what === "columns" ? opened.visibility : state.visibility
        }),
        patch: Patch.make({
          sorting: O.liftPredicate(state.sorting, () => all || change.what === "sorting"),
          filterRestore:
            all || change.what === "filters"
              ? FilterRestore.cases.All.make({ filters: state.filters })
              : FilterRestore.cases.None.make({}),
          search: O.liftPredicate(state.search, () => all || change.what === "search"),
          visibility: O.liftPredicate(state.visibility, () => all || change.what === "columns")
        })
      }
    }
  })
}

/** Puts back what one patch holds, leaving every other part of the view as it is now. */
export const revert: {
  (patch: Patch): (state: ViewState) => ViewState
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

/** Applies changes in order, returning the view after them and one patch per change. */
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

/** Takes back several changes, the last one first, so the view ends as it was before the first. */
export const revertAll: {
  (patches: ReadonlyArray<Patch>): (state: ViewState) => ViewState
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
  everything: [
    Target.Sorting(),
    Target.Filter({ column: O.none() }),
    Target.Search(),
    Target.Column({ column: O.none() })
  ],
  filters: [Target.Filter({ column: O.none() })],
  sorting: [Target.Sorting()],
  search: [Target.Search()],
  columns: [Target.Column({ column: O.none() })]
}

const targets: (change: ViewChange) => ReadonlyArray<Target> = ViewChange.match({
  sort: () => [Target.Sorting()],
  filter: (change) => [Target.Filter({ column: O.some(change.column) })],
  search: () => [Target.Search()],
  hide: (change) => [Target.Column({ column: O.some(change.column) })],
  show: (change) => [Target.Column({ column: O.some(change.column) })],
  clear: (change) => clearTargets[change.what]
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
 * @example overtaken({ kind: "sort", column: "name", direction: "asc" }, [{ kind: "sort", column: "sku", direction: "asc" }]) // true
 */
export const overtaken: {
  (later: ReadonlyArray<ViewChange>): (change: ViewChange) => boolean
  (change: ViewChange, later: ReadonlyArray<ViewChange>): boolean
} = dual(2, (change: ViewChange, later: ReadonlyArray<ViewChange>): boolean =>
  A.some(later, (next) => A.some(targets(change), (a) => A.some(targets(next), (b) => touches(a, b))))
)

/** A change as the conversation keeps it: what it was, what takes it back, and whether the person removed it. */
export type Kept = { readonly change: ViewChange; readonly patch: Patch; readonly removed: boolean }

/**
 * Takes one change back. What it replaced is put back, unless that was itself a change the person removed since:
 * then what that one replaced is put back too, so a removed change never returns.
 */
export const takeBack: {
  (kept: Kept, earlier: ReadonlyArray<Kept>): (state: ViewState) => ViewState
  (state: ViewState, kept: Kept, earlier: ReadonlyArray<Kept>): ViewState
} = dual(3, (state: ViewState, kept: Kept, earlier: ReadonlyArray<Kept>): ViewState => {
  const removed = Iterable.filter(A.reverse(earlier), (before) => overtaken(kept.change, [before.change]))
  return Iterable.reduce(
    Iterable.takeWhile(removed, (before) => before.removed),
    revert(state, kept.patch),
    (next, before) => revert(next, before.patch)
  )
})
