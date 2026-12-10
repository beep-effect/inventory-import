/**
 * Connects the table’s pagination, sorting, search and filters to its local atoms or shareable address. Typed
 * filters wait for a pause before writing. Each update reads the current registry state so consecutive changes
 * in the same tick are preserved.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type {
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
  RowData,
  SortingState,
  TableOptions,
  TableState,
  Updater
} from "@tanstack/react-table"
import { functionalUpdate, useTable } from "@tanstack/react-table"
import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { stringify } from "@inventory/ui/Json.rules"
import { location } from "@inventory/ui/Route.atoms"
import type { DataTableConfig, DataTableConfigInput } from "@inventory/ui/components/data-table/data-table-config"
import {
  applyColumnConfig,
  createConfigFromInputKey,
  getConfigInputKey,
  getIsDataTableConfig,
  getUnmatchedConfigIds
} from "@inventory/ui/components/data-table/data-table-config"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import {
  getColumnFilters,
  getColumnFiltersKey,
  sortColumnFiltersByIds
} from "@inventory/ui/components/data-table/data-table-parsers"
import type { ParserUpdate, TableStateRecord } from "@inventory/ui/components/data-table/data-table-state"
import {
  atomRegistry,
  localTableState,
  oneTimer,
  tableStateFromAddress,
  tableStateKeys,
  tableStateValues,
  updateTableState,
  writeTableState
} from "@inventory/ui/components/data-table/data-table-state"
import type { ColumnFilterItem, JoinOperator } from "@inventory/ui/components/data-table/data-table-types"
import {
  FilterOperators,
  FilterVariants,
  asFilterItems,
  filterVariantNamed,
  getActiveFilters
} from "@inventory/ui/components/data-table/data-table-utils"

// Retain the table's arrays and extension fields verbatim when storing a draft.
const TableFilters = S.declare<ColumnFiltersState>(
  S.Struct({ id: S.String, value: S.Unknown }).pipe(S.Array, S.mutable, S.is),
  { description: "The filter array supplied by the table adapter." }
)
type AddressFilters = ColumnFilterItem[]
const QueuedFilters = S.declare<AddressFilters>(
  S.Struct({
    id: S.String,
    value: S.Union([S.String, S.String.pipe(S.Array, S.mutable)]),
    variant: FilterVariants,
    operator: FilterOperators,
    filterId: S.String
  }).pipe(S.Array, S.mutable, S.is),
  { description: "The active filters queued for the table address." }
)
const displayedFilters = {
  filters: TableFilters.annotateKey({ description: "The filters shown in the fields" }),
  urlFiltersKey: S.String.annotateKey({ description: "The address key for this draft's active filters" })
}
const FiltersDraft = S.TaggedUnion({
  Settled: displayedFilters,
  Pending: {
    ...displayedFilters,
    queued: QueuedFilters.annotateKey({ description: "The active filters to write once typing pauses" }),
    over: S.String.annotateKey({
      description:
        "The page and the address filters this draft was typed over, as their exact key; a change of address from elsewhere (Back, a link, another page) makes it stale"
    })
  }
}).annotate({ description: "The visible filter draft before or after it settles in the address." })
type FiltersDraft = typeof FiltersDraft.Type

/** How long a typed filter value waits for the next keystroke before it is written, as upstream's `debounceMs`. */
const typingPause = Duration.millis(300)

/** The filters a person types into. A choice from a list or a switch is written at once. */
const typedVariants: ReadonlyArray<string> = ["text", "number", "range"]

/**
 * The page and its address filters exactly: the path, the filters' values whatever their order, and the order of their
 * columns. The path is in it so a draft typed on one page is never written into another page's address.
 */
const addressFiltersKey: {
  (path: string): (filters: ColumnFilterItem[]) => string
  (filters: ColumnFilterItem[], path: string): string
} = dual(2, (filters: ColumnFilterItem[], path: string): string =>
  stringify([path, getColumnFiltersKey(filters), getFilterColumnOrder(filters)])
)

type InitialTableState = Partial<TableState<DataTableFeatures>>

type UseDataTableProps<TData extends RowData> = Omit<
  TableOptions<DataTableFeatures, TData>,
  | "state"
  | "onPaginationChange"
  | "onSortingChange"
  | "onColumnFiltersChange"
  | "onGlobalFilterChange"
  | "onJoinOperatorChange"
  | "pageCount"
  | "features"
  | "initialState"
  | "enableGlobalFilter"
  | "pageSizeOptions"
  | "manualFiltering"
  | "manualPagination"
  | "autoResetPageIndex"
  | "manualSorting"
> & {
  config?: DataTableConfigInput
  /**
   * Keep the page, the order and the filters in the address (as the upstream table does) instead of in the table's
   * own atoms: a refresh or a copied link shows the same rows. For a table that is the page; not for one inside a step.
   */
  urlState?: boolean
  initialState?: Omit<InitialTableState, "columnFilters" | "globalFilter" | "sorting" | "pagination" | "joinOperator">
} & (
    | {
        mode?: "server"
        pageCount: number
      }
    | {
        mode: "client"
        pageCount?: never
      }
  )

/** What the table's state is worked out from: the parts of its config that read and write the state. */
type DataTableStateConfig = Pick<
  DataTableConfig,
  "stateParsers" | "filterParsers" | "urlKeys" | "filterVariants" | "enableGlobalFilter"
>

/** The table's state as one draw, or one change, sees it. */
interface DataTableNow {
  readonly pagination: PaginationState
  readonly sorting: SortingState
  readonly joinOperator: JoinOperator
  readonly search: string
  readonly globalFilter: string
  readonly urlFilters: ColumnFilterItem[]
  readonly urlFiltersKey: string
  readonly columnFilters: ColumnFiltersState
}

/** The typed filters of one table on screen not yet in the address, made for each instance (its `useId`). */
const filtersDraft = Atom.family((_instance: string) => Atom.make<O.Option<FiltersDraft>>(O.none()))

/**
 * The atoms one table on screen keeps: its state when not in the address, its draft and its typing pause.
 *
 * @category constructors
 */
export const dataTableAtoms = (instance: string) => ({
  query: localTableState(`${instance}/query`),
  filters: localTableState(`${instance}/filters`),
  draft: filtersDraft(instance),
  pause: oneTimer(instance)
})

// One config per config input, so a table built from its columns keeps the same config while they say the same.
const configs = MutableHashMap.empty<string, ReturnType<typeof createConfigFromInputKey>>()

function configFor(key: string) {
  const kept = configs.pipe(MutableHashMap.get(key), O.getOrUndefined)
  if (kept !== undefined) return kept
  const made = createConfigFromInputKey(key)
  MutableHashMap.set(configs, key, made)
  return made
}

// The columns with their config applied, kept while the columns and the config are the same objects.
const configured = new WeakMap<object, WeakMap<object, unknown>>()

const configuredColumns: {
  (builtConfig: {
    readonly columns: DataTableConfig["columns"]
  }): <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[]
  ) => readonly ColumnDef<DataTableFeatures, TData>[]
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[],
    builtConfig: Pick<DataTableConfig, "columns">
  ): readonly ColumnDef<DataTableFeatures, TData>[]
} = dual(
  2,
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[],
    builtConfig: Pick<DataTableConfig, "columns">
  ): readonly ColumnDef<DataTableFeatures, TData>[] => {
    const byConfig = configured.get(columns) ?? new WeakMap<object, unknown>()
    configured.set(columns, byConfig)
    const kept = byConfig.get(builtConfig)
    if (kept !== undefined) return kept as readonly ColumnDef<DataTableFeatures, TData>[]
    const made = A.map(columns, (column) => applyColumnConfig(column, builtConfig.columns))
    byConfig.set(builtConfig, made)
    return made
  }
)

// The column sets already checked against their config, so a development warning is said once for each.
const checked = new WeakMap<object, WeakSet<object>>()
const noConfig = {}

type BuiltConfig = { readonly columns: DataTableConfig["columns"] }

/** Whether these columns meet this config for the first time, remembering that they have now. */
const firstCheckOf = (input: { readonly columns: object; readonly against: object }): boolean => {
  const seen = checked.get(input.columns) ?? new WeakSet<object>()
  checked.set(input.columns, seen)
  if (seen.has(input.against)) return false
  seen.add(input.against)
  return true
}

/** Warns that an inline config's `columns` are ignored, which only a config built by createDataTableConfig applies. */
const warnOfInlineColumns = (configProp: DataTableConfigInput | undefined): void => {
  if (configProp === undefined || !("columns" in configProp)) return
  pageRuntime().runSync(
    Effect.logWarning(
      "useDataTable: an inline config ignores `columns`. Pass the config through createDataTableConfig, or set the filter and sorting on the column defs."
    )
  )
}

/** Warns of the built config's column ids that no column of the table has. */
const warnOfUnmatched = <TData extends RowData>(input: {
  readonly columns: readonly ColumnDef<DataTableFeatures, TData>[]
  readonly builtConfig: BuiltConfig
}): void => {
  const unmatchedIds = getUnmatchedConfigIds(input.builtConfig.columns, input.columns)
  if (A.isReadonlyArrayEmpty(unmatchedIds)) return
  pageRuntime().runSync(
    Effect.logWarning(
      `useDataTable: the config has no matching column for ${A.join(
        A.map(unmatchedIds, (columnId) => `"${columnId}"`),
        ", "
      )}. Rename the config key or add the column.`
    )
  )
}

const warnOfConfig: {
  (
    configProp: DataTableConfigInput | undefined,
    builtConfig: BuiltConfig | undefined
  ): <TData extends RowData>(columns: readonly ColumnDef<DataTableFeatures, TData>[]) => void
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[],
    configProp: DataTableConfigInput | undefined,
    builtConfig: BuiltConfig | undefined
  ): void
} = dual(
  3,
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[],
    configProp: DataTableConfigInput | undefined,
    builtConfig: BuiltConfig | undefined
  ): void => {
    if (!import.meta.env.DEV) return
    if (!firstCheckOf({ columns, against: builtConfig ?? configProp ?? noConfig })) return
    if (builtConfig === undefined) {
      warnOfInlineColumns(configProp)
      return
    }
    warnOfUnmatched({ columns, builtConfig })
  }
)

const filterIdsKept = new WeakMap<object, string[]>()

function filterableIdsOf(config: DataTableStateConfig): string[] {
  const kept = filterIdsKept.get(config.filterVariants)
  if (kept !== undefined) return kept
  const ids = R.keys(config.filterVariants)
  filterIdsKept.set(config.filterVariants, ids)
  return ids
}

// The page as the table holds it: the same object while the page and its size are the same.
const lastPagination = new WeakMap<object, PaginationState>()

const paginationOf: {
  (page: number, perPage: number): (config: DataTableStateConfig) => PaginationState
  (config: DataTableStateConfig, page: number, perPage: number): PaginationState
} = dual(3, (config: DataTableStateConfig, page: number, perPage: number): PaginationState => {
  const last = lastPagination.get(config.stateParsers)
  if (last !== undefined && last.pageIndex === page - 1 && last.pageSize === perPage) return last
  const next = { pageIndex: page - 1, pageSize: perPage }
  lastPagination.set(config.stateParsers, next)
  return next
})

// Filters keep the order they were added in, as upstream's URL keys did; kept while the filter state is the same.
const urlFiltersKept = new WeakMap<TableStateRecord, WeakMap<object, ColumnFilterItem[]>>()

const urlFiltersOf: {
  (filterState: TableStateRecord): (config: DataTableStateConfig) => ColumnFilterItem[]
  (config: DataTableStateConfig, filterState: TableStateRecord): ColumnFilterItem[]
} = dual(2, (config: DataTableStateConfig, filterState: TableStateRecord): ColumnFilterItem[] => {
  const byParsers = urlFiltersKept.get(filterState) ?? new WeakMap<object, ColumnFilterItem[]>()
  urlFiltersKept.set(filterState, byParsers)
  const kept = byParsers.get(config.filterParsers)
  if (kept !== undefined) return kept
  const filterParams = tableStateValues(filterState, config.filterParsers)
  const made = sortColumnFiltersByIds(
    getColumnFilters(filterableIdsOf(config), filterParams),
    tableStateKeys(filterState)
  )
  byParsers.set(config.filterParsers, made)
  return made
})

/**
 * The table's state from what it is kept in: the address when `urlState` is on, the table's own atoms otherwise, and
 * the draft of a filter being typed.
 */
function dataTableNow(input: {
  readonly config: DataTableStateConfig
  readonly urlState: boolean
  readonly path: string
  readonly params: URLSearchParams
  readonly query: TableStateRecord
  readonly filters: TableStateRecord
  readonly draft: O.Option<FiltersDraft>
}): DataTableNow {
  const { config, urlState, path, params, draft } = input
  const queryState = urlState ? tableStateFromAddress(params, config.stateParsers, config.urlKeys) : input.query
  const filterState = urlState ? tableStateFromAddress(params, config.filterParsers, config.urlKeys) : input.filters
  const { page, perPage, sort, joinOperator, search } = tableStateValues(queryState, config.stateParsers)
  const urlFilters = urlFiltersOf(config, filterState)
  const urlFiltersKey = getColumnFiltersKey(urlFilters)
  const columnFilters = draft.pipe(
    O.filter(
      FiltersDraft.match({
        // Local change: a draft typed over another page or other address filters than these is stale, and the address
        // wins.
        Pending: (value) => value.over === addressFiltersKey(urlFilters, path),
        Settled: (value) => value.urlFiltersKey === urlFiltersKey
      })
    ),
    O.map((value) => value.filters),
    O.getOrElse(() => urlFilters)
  )
  return {
    pagination: paginationOf(config, page, perPage),
    sorting: sort,
    joinOperator,
    search,
    globalFilter: config.enableGlobalFilter ? search : "",
    urlFilters,
    urlFiltersKey,
    columnFilters
  }
}

/**
 * What a change to one table on screen does, read and written through the registry: each handler starts from the
 * state as it is now. `useDataTable` hands these to the table; a test drives them the same way.
 *
 * @category constructors
 */
export function dataTableStore(input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly instance: string
  readonly config: DataTableStateConfig
  readonly urlState: boolean
}) {
  const { registry, config, urlState } = input
  const atoms = dataTableAtoms(input.instance)
  const filterVariants: Record<string, string> = config.filterVariants
  const filterableIds = filterableIdsOf(config)

  const now = () =>
    dataTableNow({
      config,
      urlState,
      path: registry.get(location).path,
      params: registry.get(location).params,
      query: registry.get(atoms.query),
      filters: registry.get(atoms.filters),
      draft: registry.get(atoms.draft)
    })

  const setQueryState = (update: ParserUpdate<DataTableStateConfig["stateParsers"]>) => {
    if (urlState) {
      writeTableState(update, config.stateParsers, config.urlKeys)
      return
    }
    registry.set(atoms.query, updateTableState(registry.get(atoms.query), config.stateParsers, update))
  }

  const setFilterParams = (update: Record<string, ColumnFilterItem[] | null>) => {
    if (urlState) {
      writeTableState(update, config.filterParsers, config.urlKeys)
      return
    }
    registry.set(atoms.filters, updateTableState(registry.get(atoms.filters), config.filterParsers, update))
  }

  function writeFilters(activeFilters: AddressFilters) {
    // Local change: the filters grouped by column as own entries, so a column named `constructor` or `__proto__`
    // reads only its own filters; the active columns keep their order, and each unset column follows as cleared.
    const groups = A.groupBy(activeFilters, (filter) => filter.id)
    const params: Record<string, ColumnFilterItem[] | null> = R.fromEntries([
      ...A.map(A.dedupe(A.map(activeFilters, (filter) => filter.id)), (id): [string, ColumnFilterItem[] | null] => [
        id,
        R.get(groups, id).pipe(
          O.map((group): ColumnFilterItem[] => A.copy(group)),
          O.getOrNull
        )
      ]),
      ...A.map(
        A.filter(filterableIds, (id) => !R.has(groups, id)),
        (id): [string, ColumnFilterItem[] | null] => [id, null]
      )
    ])

    setFilterParams(params)
    setQueryState({ page: null })
    registry.update(
      atoms.draft,
      O.flatMap(({ filters, urlFiltersKey }) => FiltersDraft.cases.Settled.makeOption({ filters, urlFiltersKey }))
    )
  }

  // A typed filter still waiting is written first: written afterwards it would put the table back on page one and
  // undo a change of page. Local change: the timer and a change of page write it by one rule, only while the address
  // still holds the page and the filters it was typed over; after Back, a link or a move to another page it is
  // dropped, and the address keeps what it has: a filter typed on Items is never written into Activity's address.
  function writeWaitingFilters() {
    const pending = O.filter(registry.get(atoms.draft), FiltersDraft.guards.Pending)
    if (O.isNone(pending)) return
    registry.get(atoms.pause).cancel()
    if (pending.value.over !== addressFiltersKey(now().urlFilters, registry.get(location).path)) {
      registry.set(atoms.draft, O.none())
      return
    }
    writeFilters(pending.value.queued)
  }

  /**
   * Whether the only difference between the filters in the address and the next ones is a value being typed: every
   * column that changed is a typed kind and still has a value. Clearing a field, or choosing from a list, is not.
   */
  const isTyping: {
    (next: ColumnFilterItem[]): (current: ColumnFilterItem[]) => boolean
    (current: ColumnFilterItem[], next: ColumnFilterItem[]): boolean
  } = dual(2, (current: ColumnFilterItem[], next: ColumnFilterItem[]): boolean => {
    const changed = A.filter(filterableIds, (id) => {
      const before = A.filter(current, (filter) => filter.id === id)
      const after = A.filter(next, (filter) => filter.id === id)
      return getColumnFiltersKey(before) !== getColumnFiltersKey(after)
    })
    return (
      A.isReadonlyArrayNonEmpty(changed) &&
      A.every(
        changed,
        (id) => A.contains(typedVariants, String(filterVariants[id])) && A.some(next, (filter) => filter.id === id)
      )
    )
  })

  return {
    now,

    onPaginationChange(updater: Updater<PaginationState>) {
      const { pagination } = now()
      const next = functionalUpdate(updater, pagination)
      writeWaitingFilters()
      if (next.pageIndex !== pagination.pageIndex) {
        setQueryState({ page: next.pageIndex + 1 })
      }
      if (next.pageSize !== pagination.pageSize) {
        setQueryState({ perPage: next.pageSize })
      }
    },

    onSortingChange(updater: Updater<SortingState>) {
      const { sorting } = now()
      const next = functionalUpdate(updater, sorting)
      if (stringify(next) === stringify(sorting)) return
      setQueryState({ sort: next, page: null })
    },

    onJoinOperatorChange(updater: Updater<JoinOperator>) {
      const { joinOperator } = now()
      const next = functionalUpdate(updater, joinOperator)
      if (next === joinOperator) return
      setQueryState({ joinOperator: next, page: null })
    },

    onGlobalFilterChange(updater: Updater<unknown>) {
      if (!config.enableGlobalFilter) return
      const { globalFilter, search } = now()
      const value = getGlobalFilterValue(functionalUpdate(updater, globalFilter))
      if (value === search) return
      setQueryState({ search: value, page: null })
    },

    onColumnFiltersChange(updater: Updater<ColumnFiltersState>) {
      const { columnFilters, urlFilters, urlFiltersKey } = now()
      const filters = functionalUpdate(updater, columnFilters)
      const activeFilters = A.filter(
        getActiveFilters(
          asFilterItems(filters, (columnId) =>
            filterVariantNamed(R.get(filterVariants, columnId).pipe(O.getOrUndefined))
          )
        ),
        (filter) => R.has(filterVariants, filter.id)
      )
      const nextUrlFiltersKey = getColumnFiltersKey(activeFilters)

      registry.get(atoms.pause).cancel()
      if (
        nextUrlFiltersKey === urlFiltersKey &&
        getFilterColumnOrder(activeFilters) === getFilterColumnOrder(urlFilters)
      ) {
        registry.set(atoms.draft, FiltersDraft.cases.Settled.makeOption({ filters, urlFiltersKey: nextUrlFiltersKey }))
        return
      }

      // Each keystroke in a filter field would otherwise be one write to the address and, for a table the server
      // filters, one request. The field shows the draft at once; the write waits for a pause in the typing.
      if (isTyping(urlFilters, activeFilters)) {
        registry.set(
          atoms.draft,
          FiltersDraft.cases.Pending.makeOption({
            filters,
            urlFiltersKey: nextUrlFiltersKey,
            queued: activeFilters,
            over: addressFiltersKey(urlFilters, registry.get(location).path)
          })
        )
        registry.get(atoms.pause).start(writeWaitingFilters, typingPause)
        return
      }
      registry.set(atoms.draft, FiltersDraft.cases.Settled.makeOption({ filters, urlFiltersKey: nextUrlFiltersKey }))
      writeFilters(activeFilters)
    }
  }
}

/**
 * The config the table reads (the one the caller built, or one made from an inline config and the columns), the built
 * one when there is one, and the columns with a built config applied.
 */
function tableConfigOf<TData extends RowData>(input: {
  readonly configProp: DataTableConfigInput | undefined
  readonly columns: UseDataTableProps<TData>["columns"]
}) {
  const { configProp, columns } = input
  const builtConfig = getIsDataTableConfig(configProp) ? configProp : undefined
  const config = builtConfig ?? configFor(getConfigInputKey(columns, configProp ?? {}))
  const tableColumns = builtConfig === undefined ? columns : configuredColumns(columns, builtConfig)
  return { builtConfig, config, tableColumns }
}

function useDataTable<TData extends RowData>({
  config: configProp,
  columns,
  mode = "server",
  pageCount,
  initialState,
  urlState = false,
  ...props
}: UseDataTableProps<TData>) {
  const isServer = mode === "server"
  const { builtConfig, config, tableColumns } = tableConfigOf({ configProp, columns })
  const { enableGlobalFilter, pageSizeOptions } = config
  warnOfConfig(columns, configProp, builtConfig)

  // Upstream keeps this state in the URL with nuqs. Here it is the table's own atoms unless `urlState` asks for the
  // address, which goes through the app's own router and not a second state library.
  const instance = React.useId()
  const atoms = dataTableAtoms(instance)
  const registry = useAtomValue(atomRegistry)
  const { path, params } = useAtomValue(location)
  const query = useAtomValue(atoms.query)
  const filters = useAtomValue(atoms.filters)
  const draft = useAtomValue(atoms.draft)
  useAtomMount(atoms.pause)

  const state = dataTableNow({ config, urlState, path, params, query, filters, draft })
  const store = dataTableStore({ registry, instance, config, urlState })

  const table = useTable(
    {
      ...props,
      features: dataTableFeatures,
      columns: tableColumns,
      enableGlobalFilter,
      pageSizeOptions,
      // The table reads its initial state once, when it is made (table-core keeps the first), as upstream's
      // `useState` initializer did.
      initialState: {
        ...initialState,
        sorting: config.defaultSorting,
        pagination: { pageIndex: 0, pageSize: config.defaultPageSize },
        joinOperator: config.defaultJoinOperator
      },
      ...(isServer && pageCount !== undefined ? { pageCount } : {}),
      state: {
        pagination: state.pagination,
        sorting: state.sorting,
        columnFilters: state.columnFilters,
        joinOperator: state.joinOperator,
        globalFilter: state.globalFilter
      },
      onPaginationChange: store.onPaginationChange,
      onSortingChange: store.onSortingChange,
      onColumnFiltersChange: store.onColumnFiltersChange,
      onJoinOperatorChange: store.onJoinOperatorChange,
      onGlobalFilterChange: store.onGlobalFilterChange,
      manualPagination: isServer,
      autoResetPageIndex: false,
      manualSorting: isServer,
      manualFiltering: isServer
    },
    selectTableState
  )

  return { table }
}

function getFilterColumnOrder(filters: ColumnFilterItem[]) {
  return stringify(A.dedupe(A.map(filters, (filter) => filter.id)))
}

function getGlobalFilterValue(value: unknown) {
  if (P.isString(value)) return value
  if (P.isNumber(value)) return String(value)
  return ""
}

function selectTableState(state: TableState<DataTableFeatures>) {
  return {
    columnFilters: state.columnFilters,
    globalFilter: state.globalFilter,
    joinOperator: state.joinOperator,
    pagination: state.pagination,
    sorting: state.sorting
  }
}

export {
  /**
   * Create the records table with the configured columns and query state.
   *
   * @category constructors
   */
  useDataTable,
  /**
   * The inputs for building a table with sorting, filtering and pagination.
   *
   * @category models
   */
  type UseDataTableProps
}
