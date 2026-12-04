---
type: Research
title: "How the OSDK builds object tables and filter lists"
description: "Source review of Palantir's ontology-aware columns, cell rendering, filters, and aggregations."
---

## ObjectTable

`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:416` declares these props (comments omitted).

```ts
export interface ObjectTableProps<
  Q extends ObjectOrInterfaceDefinition,
  RDPs extends Record<string, SimplePropertyDef> = {},
  FunctionColumns extends Record<string, QueryDefinition<{}>> = Record<
    string,
    never
  >,
> {
  objectType: Q;
  objectSet?: ObjectSet<Q>;
  columnDefinitions?: Array<ColumnDefinition<Q, RDPs, FunctionColumns>>;
  objectSetOptions?: ObjectSetOptions<Q>;
  dedupeIntervalMs?: number;
  streamUpdates?: boolean;
  pageSize?: number;
  filter?: WhereClause<Q, RDPs>;
  enableColumnConfig?: boolean;
  enableColumnPinning?: boolean;
  enableColumnResizing?: boolean;
  onColumnVisibilityChanged?: (
    newStates: Array<{
      columnId: PropertyKeys<Q> | keyof RDPs | keyof FunctionColumns;
      isVisible: boolean;
    }>,
  ) => void;
  onColumnsPinnedChanged?: (
    newStates: Array<{
      columnId: PropertyKeys<Q> | keyof RDPs | keyof FunctionColumns;
      pinned: "left" | "right" | "none";
    }>,
  ) => void;
  onColumnResize?: (
    columnId: PropertyKeys<Q> | keyof RDPs | keyof FunctionColumns,
    newWidth: number | null,
  ) => void;
  onColumnHeaderClick?: (
    columnId: PropertyKeys<Q> | keyof RDPs | keyof FunctionColumns,
  ) => void;
  enableOrdering?: boolean;
  defaultOrderBy?: Array<{
    property: PropertyKeys<Q> | keyof RDPs;
    direction: "asc" | "desc";
  }>;
  orderBy?: Array<{
    property: PropertyKeys<Q> | keyof RDPs;
    direction: "asc" | "desc";
  }>;
  onOrderByChanged?: (
    newOrderBy: Array<{
      property: PropertyKeys<Q> | keyof RDPs;
      direction: "asc" | "desc";
    }>,
  ) => void;
  selectionMode?: "single" | "multiple" | "none";
  selectedRows?: PrimaryKeyType<Q>[];
  isAllSelected?: boolean;
  onRowSelectionChanged?: (change: RowSelectionChange<Q, RDPs>) => void;
  onLoadedObjectsChanged?: (change: LoadedObjectsChange<Q, RDPs>) => void;
  focusedRow?: PrimaryKeyType<Q> | null;
  onFocusedRowChanged?: (
    row: Osdk.Instance<Q, "$allBaseProperties", PropertyKeys<Q>, RDPs> | null,
  ) => void;
  editMode?: "always" | "manual";
  showEditFooter?: boolean;
  onCellValueChanged?: (
    info: CellEditInfo<
      Osdk.Instance<Q, "$allBaseProperties", PropertyKeys<Q>, RDPs>,
      unknown
    >,
  ) => void;
  onSubmitEdits?: (
    edits: CellEditInfo<
      Osdk.Instance<Q, "$allBaseProperties", PropertyKeys<Q>, RDPs>,
      unknown
    >[],
  ) => Promise<boolean>;
  onRowClick?: (
    object: Osdk.Instance<Q, "$allBaseProperties", PropertyKeys<Q>, RDPs>,
  ) => void;
  renderCellContextMenu?: (
    row: Osdk.Instance<Q, "$allBaseProperties", PropertyKeys<Q>, RDPs>,
    cellValue: unknown,
  ) => React.ReactNode;
  rowHeight?: number;
  renderEmptyState?: () => React.ReactNode;
  getRowAttributes?: (
    object: Osdk.Instance<Q, "$allBaseProperties", PropertyKeys<Q>, RDPs>,
  ) => Record<string, string | undefined>;
  tableRef?: React.Ref<ObjectTableHandle<Q, RDPs>>;
  className?: string;
}
```

- `objectType: Q` is required and accepts an object or interface definition. An optional `ObjectSet<Q>` supplies the rows. Set options support union, intersection and subtraction. `filter: WhereClause<Q, RDPs>` supplies an additional `where` on either path. `useObjectTableData` enables `useObjectSet` when a set is supplied and `useOsdkObjects` otherwise. An interface set exposes interface-declared properties plus requested derived properties. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:428`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:929`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useObjectTableData.ts:162`)
- `useColumnDefs` fetches metadata and enumerates `Object.entries(metadata.properties)` when the caller omits `columnDefinitions`. Each property API name becomes an accessor key and the display name or API name becomes the header. Providing definitions replaces the entire list. Definitions build TanStack `AccessorColumnDef` entries, and `ObjectTable` mounts them in `useReactTable` with the core row model. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:65`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:212`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTable.tsx:201`)
- Locators identify a `property` by typed key, an `rdp` by typed alias and `DerivedProperty.Creator`, a `function` by query and result-key callbacks, or a `custom` column by string ID. Override a header with `renderHeader` or `columnName`. `renderCell(row, locator, value)` controls read-only display. A typed `getCellValue` paired with `cellValueType` changes the accessor value that reaches rendering, editing and context menus. Explicit `cellValueType` wins over ontology metadata. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:79`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:184`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:300`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:119`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:174`)
- RDP locators are collected into a `WithProperties<Q,RDPs>` map of aliases to creators. Function columns launch separate `useOsdkFunctions` queries over each loaded page's primary-key-scoped set. A locator builds query parameters from that set, supplies a string result key per row, and can extract a value. The table merges `AsyncCellData` by row primary key and column ID. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useObjectTableData.ts:135`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useObjectTableData.ts:194`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useFunctionColumnsData.ts:91`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useFunctionColumnsData.ts:169`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:314`)

## Cell dispatch

Automatic columns leave `cell` to TanStack and carry only scalar `meta.dataType`. `TableCell` uses `flexRender`. The dependency's default cell implementation was not checked. Explicit definitions install the cell callback, which uses the custom renderer when the cell is read-only and otherwise falls through to `renderDefaultCell`. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:174`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:212`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableCell.tsx:81`)

`DefaultCellRenderer` guards for async function data, CBAC markings, mandatory markings and an enabled editor. In its read-only fallback it converts booleans with `String` and casts every other value to `ReactNode`. Dates and timestamps are SDK strings and numeric values have no built-in display formatter here. There are no specialized branches for arrays, media, geo or links. `valueFormatting`, `valueTypeApiName` and multiplicity are on property metadata but do not reach the display dispatch. The separate image viewer is available for callers to compose. Link traversal can supply a derived value, as in the manager-name example. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/DefaultCellRenderer.tsx:30`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/DefaultCellRenderer.tsx:56`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:119`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:246`, `~/YeeBois/dev/osdk-ts/packages/api/src/ontology/ObjectTypeDefinition.ts:98`, `~/YeeBois/dev/osdk-ts/packages/api/src/mapping/PropertyValueMapping.ts:33`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/public/image-viewer.ts:24`, `~/YeeBois/dev/osdk-ts/packages/react-components/docs/ObjectTable.md:548`)

The editor checks explicit `DROPDOWN` and `DATE_PICKER` configuration, then uses date and numeric type lists for default date, number or text controls. There is no renderer registry or exhaustive wire-type switch. The cell value is `unknown` and the editor's `dataType` is an optional string. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/DefaultCellRenderer.tsx:56`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/EditableCell.tsx:36`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/EditableCell.tsx:263`)

## FilterList

The props are quoted from `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListApi.ts:102` (comments omitted).

```ts
export interface FilterListProps<Q extends ObjectTypeDefinition> {
  objectType: Q;
  objectSet?: ObjectSet<Q>;
  filterDefinitions?: Array<FilterDefinitionUnion<Q>>;
  defaultFilterStates?: Map<string, FilterState>;
  initialFilterStates?: Map<string, FilterState>;
  onFilterListChanged?: (event: FilterChangeEvent<Q>) => void;
  onFilterClauseChanged?: (newClause: WhereClause<Q>) => void;
  onFilterStateChanged?: (
    definition: FilterDefinitionUnion<Q>,
    newState: FilterState,
  ) => void;
  onEffectiveObjectSet?: (objectSet: ObjectSet<Q>) => void;
  addFilterMode?: "controlled" | "uncontrolled";
  renderAddFilterButton?: () => React.ReactNode;
  onFilterAdded?: (
    filterKey: string,
    newDefinitions: Array<FilterDefinitionUnion<Q>>,
  ) => void;
  onFilterRemoved?: (filterKey: string) => void;
  enableSorting?: boolean;
  onFilterVisibilityChange?: (
    newStates: Array<{
      filterKey: string;
      isVisible: boolean;
    }>,
  ) => void;
  enableCollapse?: boolean;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  showResetButton?: boolean;
  onReset?: () => void;
  title?: ReactNode;
  titleIcon?: React.ReactNode;
  showActiveFilterCount?: boolean;
  showFilteredOutValues?: boolean;
  className?: string;
}
```

The definition union and direct-property type come from `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListApi.ts:50` and `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:319`.

```ts
export type FilterDefinitionUnion<Q extends ObjectTypeDefinition> =
  | PropertyFilterDefinition<Q>
  | HasLinkFilterDefinition<Q>
  | DistributeLinkedProperty<Q, LinkNames<Q>>
  | KeywordSearchFilterDefinition<Q>
  | CustomFilterDefinition<Q>
  | StaticValuesFilterDefinition<Q>;

interface PropertyFilterDefinitionBase<
  Q extends ObjectTypeDefinition,
  K extends PropertyKeys<Q> = PropertyKeys<Q>,
  C extends ValidComponentsForPropertyType<PropertyTypeFromKey<Q, K>> =
    ValidComponentsForPropertyType<PropertyTypeFromKey<Q, K>>,
> extends FilterDefinitionControls {
  type: "PROPERTY";
  key: K;
  label?: string;
  filterComponent: C;
  defaultFilterState?: FilterStateByComponentType[C];
  filterState?: FilterStateByComponentType[C];
  colorMap?: Record<string, string>;
  listogramConfig?: {
    displayMode?: "full" | "count" | "minimal";
    maxVisibleItems?: number;
  };
  renderValue?: (value: string) => ReactNode;
  showCount?: boolean;
  clickToFilter?: boolean;
}
export type PropertyFilterDefinition<
  Q extends ObjectTypeDefinition,
  K extends PropertyKeys<Q> = PropertyKeys<Q>,
  C extends ValidComponentsForPropertyType<PropertyTypeFromKey<Q, K>> =
    ValidComponentsForPropertyType<PropertyTypeFromKey<Q, K>>,
> = PropertyFilterDefinitionBase<Q, K, C> &
  PropertyFilterDateExtras<PropertyTypeFromKey<Q, K>>;
```

The other definitions inherit `FilterDefinitionControls` for ID, visibility and a search field. Their declarations follow. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:43`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/types/LinkedFilterTypes.ts:84`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/types/KeywordSearchTypes.ts:47`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/types/CustomRendererTypes.ts:64`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/types/StaticValuesTypes.ts:30`)

```ts
export interface HasLinkFilterDefinition<
  Q extends ObjectTypeDefinition,
  L extends LinkNames<Q> = LinkNames<Q>,
> extends FilterDefinitionControls {
  type: "HAS_LINK";
  linkName: L;
  label?: string;
  defaultFilterState?: HasLinkFilterState;
  filterState?: HasLinkFilterState;
}
export interface LinkedPropertyFilterDefinition<
  Q extends ObjectTypeDefinition,
  L extends LinkNames<Q>,
  LinkedQ extends ObjectTypeDefinition = LinkedType<Q, L>,
  LinkedK extends PropertyKeys<LinkedQ> = PropertyKeys<LinkedQ>,
  LinkedC extends ValidComponentsForPropertyType<
    PropertyTypeFromKey<LinkedQ, LinkedK>
  > = ValidComponentsForPropertyType<PropertyTypeFromKey<LinkedQ, LinkedK>>,
> extends FilterDefinitionControls {
  type: "LINKED_PROPERTY";
  linkName: L;
  reverseLinkName?: LinkNames<LinkedQ>;
  linkedPropertyKey: LinkedK;
  // TODO: make this required, and drop the note above, when
  // `linkedFilterComponent` is removed.
  filterComponent?: LinkedC;
  linkedFilterComponent?: LinkedC;
  defaultFilterState?: FilterStateByComponentType[LinkedC];
  defaultLinkedFilterState?: FilterStateByComponentType[LinkedC];
  linkedFilterState?: FilterStateByComponentType[LinkedC];
  filterState?: LinkedPropertyFilterState<FilterStateByComponentType[LinkedC]>;
  label?: string;
  showCount?: boolean;
  renderValue?: (value: string) => ReactNode;
}

export interface KeywordSearchFilterDefinition<
  Q extends ObjectTypeDefinition,
  K extends StringPropertyKeys<Q> = StringPropertyKeys<Q>,
> extends FilterDefinitionControls {
  type: "KEYWORD_SEARCH";
  properties: "all" | K[];
  label?: string;
  defaultFilterState?: KeywordSearchFilterState;
  filterState?: KeywordSearchFilterState;
}

export interface CustomFilterDefinition<
  Q extends ObjectTypeDefinition,
  State extends BaseFilterState = CustomFilterState,
> extends FilterDefinitionControls {
  type: "CUSTOM";
  key: string;
  label?: string;
  filterComponent: "CUSTOM";
  defaultFilterState?: State;
  filterState?: State;
  renderInput?: (props: CustomFilterInputRendererProps<Q, State>) => ReactNode;
  renderItem?: (props: CustomFilterItemRendererProps<Q, State>) => ReactNode;
  toWhereClause: (state: State) => WhereClause<Q> | undefined;
}

export type StaticValuesComponentType =
  | "LISTOGRAM"
  | "SINGLE_SELECT"
  | "MULTI_SELECT"
  | "TEXT_TAGS";
export interface StaticValuesFilterDefinition<
  Q extends ObjectTypeDefinition,
  C extends StaticValuesComponentType = StaticValuesComponentType,
> extends FilterDefinitionControls {
  type: "STATIC_VALUES";
  key: string;
  label?: string;
  filterComponent: C;
  defaultFilterState?: FilterStateByComponentType[C];
  filterState?: FilterStateByComponentType[C];
  values: string[];
  renderValue?: (value: string) => ReactNode;
  showCount?: boolean;
  colorMap?: Record<string, string>;
  listogramConfig?: {
    displayMode?: "full" | "count" | "minimal";
    maxVisibleItems?: number;
  };
  toWhereClause?: (state: FilterState) => WhereClause<Q> | undefined;
}
```

**The caller picks the input.** There is no metadata-to-default-input inference. FilterList consumes declared definitions and the Add filter menu reveals hidden definitions. `ValidComponentsForPropertyType<P>` constrains compatible choices at compile time. `PropertyFilterInput` switches on `definition.filterComponent`. Linked definitions use the target property type and read the component from the definition, with a legacy fallback. `elow are the production files under Bfilter-list/inputs`. Numeric covers double, integer, long, float, short, byte and decimal. Date covers datetime and timestamp. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterList.tsx:91`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/base/AddFilterPopover.tsx:43`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:76`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/PropertyFilterInput.tsx:66`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/getLinkedFilterComponent.ts:26`)

| Input file | Property types or role |
| --- | --- |
| `ContainsTextFilterInput.tsx` | String |
| `ToggleFilterInput.tsx` | Boolean |
| `NumberRangeFilterInput.tsx` | Numeric |
| `DateRangeFilterInput.tsx` | Date |
| `SingleSelectFilterInput.tsx` | String, boolean, numeric |
| `MultiSelectFilterInput.tsx` | String, numeric |
| `SingleDateFilterInput.tsx` | Date |
| `MultiDateFilterInput.tsx` | Date |
| `ListogramFilterInput.tsx` | String, boolean |
| `TextTagsFilterInput.tsx` | String |
| `TimelineFilterInput.tsx` | Date |
| `PropertyFilterInput.tsx` | Dispatches the direct inputs above |
| `LinkedPropertyInput.tsx` | Applies those choices to the target property's type and pivots the scoped source set for facets. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/LinkedPropertyInput.tsx:108`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/LinkedPropertyInput.tsx:283` |
| `StaticValuesFilterInput.tsx` | Caller-supplied strings for listogram, single/multi-select or tags. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/StaticValuesFilterInput.tsx:165` |

`FilterInput.tsx` dispatches definition kinds and also defines the link-existence toggle and keyword text input outside that directory. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterInput.tsx:77`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterInput.tsx:178`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterInput.tsx:218`)

### State and aggregation

- `useFilterListState` holds `Map<string, FilterState>` seeded from definitions and external defaults, and builds a `Map<string, PropertyTypeInfo>` from metadata. `buildWhereClause` skips empty states and combines active fragments with `$and`. Dates become date-only or ISO strings, relative dates resolve during serialization, and some integer types clamp bounds. Inclusion of missing values uses `$or` with `$isNull`, and exclusion uses `$not`. Keyword search with `properties: "all"` uses scalar string fields and ORs across fields. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListApi.ts:125`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/useFilterListState.ts:118`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:53`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:230`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:268`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:330`)
- Link filters are omitted from the direct clause. `narrowObjectSet` adds per-row derived link counts via `pivotTo(linkName)`, an optional inner `where`, and `aggregate("$count")`. It keeps positive counts for inclusion and zero for exclusion. FilterList emits both `filterClause` and `filteredObjectSet`. A linked filter needs the latter when feeding its result into ObjectTable. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:305`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/narrowObjectSet.ts:43`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/useFilterListState.ts:82`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListApi.ts:61`)
- Each facet receives both direct and linked predicates rebuilt without its own filter key. Selects and listogram call `useFilterPropertyAggregation` → `useDualScopeAggregation` → `usePropertyAggregation` → `useOsdkAggregation`. The count query uses `$select: { $count: "unordered" }` and `$groupBy: { [key]: { $exact: { $includeNullValue: true } } }`. Results become `PropertyAggregationValue` options, with zero-count entries for selected values absent from the result. With an object set and active linked predicates, `showFilteredOutValues` compares a second scope retaining direct predicates and dropping linked ones. Linked facets pivot the scoped source and can compare against the original source pivot. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/useFilterListState.ts:306`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/PropertyFilterInput.tsx:118`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/useFilterPropertyAggregation.ts:50`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/useDualScopeAggregation.ts:63`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/usePropertyAggregation.ts:63`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/narrowObjectSet.ts:90`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/LinkedPropertyInput.tsx:108`)
- Scope caveat. Without an explicit object set the select/listogram helper gets undefined scopes and supplies no fallback `where`, so counts query the full type even with other direct predicates. Direct text tags and numeric/date ranges pass the other direct predicates, but their dispatch does not forward linked predicates. Linked range controls query the scoped pivot. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/narrowObjectSet.ts:90`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/useDualScopeAggregation.ts:88`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/usePropertyAggregation.ts:78`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/PropertyFilterInput.tsx:90`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/PropertyFilterInput.tsx:192`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/TextTagsFilterInput.tsx:79`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/LinkedPropertyInput.tsx:668`, `~/YeeBois/dev/osdk-ts/packages/react/src/new/useOsdkAggregation.ts:209`)
- Histograms use exact per-value `$count` groups and a separate count under `$isNull: true`. Widgets calculate min/max from returned pairs in the browser. Numeric buckets are uniform and date buckets align to days, months or years. The range inputs have no server min/max metric or server bucket query. Single/multi-date and timeline controls do not fetch histograms. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/aggregationHelpers.ts:23`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/NumberRangeFilterInput.tsx:93`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/DateRangeFilterInput.tsx:142`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/base/inputs/RangeInput.tsx:250`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/base/inputs/createHistogramBuckets.ts:68`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/base/inputs/DateRangeHistogramInput.tsx:99`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/base/inputs/createDateHistogramBuckets.ts:49`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/PropertyFilterInput.tsx:153`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/PropertyFilterInput.tsx:205`)

## Table interaction

| Feature | Source behavior |
| --- | --- |
| Sort | `useTableSorting` converts controlled `orderBy` or seeded `defaultOrderBy` to ordered TanStack `SortingState`. Header menu supports single sort. `MultiColumnSortDialog` adds, removes, reorders and reverses sort columns. The row hook converts sort entries into OSDK's property-to-direction object and fetches server-side. `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useTableSorting.ts:72`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableHeaderWithPopover.tsx:147`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/MultiColumnSortDialog.tsx:72`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useObjectTableData.ts:121`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTable.tsx:224` |
| Configure columns | `ColumnConfigDialog` searches available columns, changes visibility and reorders visible columns. Apply sets TanStack order and visibility. Header menus separately handle pinning. Resizing has its own state. `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ColumnConfigDialog.tsx:102`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ColumnConfigDialog.tsx:161`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableHeader.tsx:111`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableHeaderWithPopover.tsx:122`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTable.tsx:207` |
| Select | None by default. Single/multiple modes insert a selection column, and multiple supports shift-click ranges and header select-all. Selection can be controlled by primary keys. Select-all also checks newly loaded rows and yields the full result set when available. Partial selection yields a set narrowed by `$primaryKey: { $in: … }`. `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTable.tsx:74`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTable.tsx:136`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useSelectionColumn.tsx:65`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useRowSelection.ts:147`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/utils/deriveSelectionObjectSet.ts:37`, `~/YeeBois/dev/osdk-ts/packages/react-components/docs/ObjectTable.md:641` |
| Edit | Per-column or per-row opt-in, always or manual mode. `EditableCell` emits row/column IDs, old/new value and original row, then runs optional async validation. `useEditableTable` buffers edits and removes reverted entries. `TableEditContainer` blocks submit on recorded validation errors and clears on success. Caller code maps the submitted array to Action parameters. The documented example uses `useOsdkAction(updateMultipleEmployees)` and `applyAction({ updates })`. The table does not infer an Action. `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:216`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/EditableCell.tsx:146`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useEditableTable.ts:90`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableEditContainer.tsx:43`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableEditContainer.tsx:112`, `~/YeeBois/dev/osdk-ts/packages/react-components/docs/ObjectTable.md:782` |
| Page and load | Default 50 rows per page. `oth row hooks expose BfetchMore` when more pages exist. Scroll within 100 px triggers the next fetch with a concurrency guard. TanStack Virtual windows rows. Initial metadata or row loading shows a skeleton when rows are absent. The body has paging placeholders, while the wrapper handles empty and error states. `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/utils/constants.ts:27`, `~/YeeBois/dev/osdk-ts/packages/react/src/new/useOsdkObjects.ts:396`, `~/YeeBois/dev/osdk-ts/packages/react/src/new/useObjectSet.tsx:372`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTable.tsx:275`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/Table.tsx:253`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/Table.tsx:336`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableBody.tsx:57` |

## Totals, grouping and limits

ObjectTable renders a flat core row model. It has no grouping UI, aggregate footer or pivot grid. Its footer handles edits. Match count is available through loaded-object notifications and the snapshot API. FilterList displays facet counts and histograms. No ready-made metrics table or pivot grid surfaced in the inspected public component entrypoints. The React docs illustrate caller-authored HTML for aggregate totals and grouped counts. `pivotTo` is link traversal in this API. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTable.tsx:201`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/Table.tsx:336`, `~/YeeBois/dev/osdk-ts/packages/react-components/docs/ObjectTable.md:1263`, `~/YeeBois/dev/osdk-ts/packages/react-components/docs/ObjectTable.md:1287`, `~/YeeBois/dev/osdk-ts/packages/react-components/package.json:55`, `~/YeeBois/dev/osdk-ts/docs/content/react/aggregations.mdx:18`, `~/YeeBois/dev/osdk-ts/docs/content/react/aggregations.mdx:93`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/inputs/LinkedPropertyInput.tsx:108`)

`useOsdkAggregation<Q,A>` queries a type or scoped object set with `AggregateOpts<Q>` and returns `AggregationsResults<Q,A>`. Metric keys are `$count`, `"property:sum"` and `"property:avg"`, with no standalone `$sum` or `$avg`. Other typed metrics include min/max and exact/approximate distinct counts. Values of the select entries control metric ordering. `$groupBy` supports several properties, `"exact"`, `$exactWithLimit`, `$exact` with null/default options, numeric `$fixedWidth`, numeric/date/timestamp `$ranges` and date/timestamp `$duration`. Grouped rows carry `$group` and metrics. The docs show explicit tuple annotations for ranges and duration to retain inferred group result keys. (`~/YeeBois/dev/osdk-ts/packages/react/src/new/useOsdkAggregation.ts:90`, `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/AggregateOpts.ts:24`, `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/AggregatableKeys.ts:32`, `~/YeeBois/dev/osdk-ts/packages/api/src/groupby/GroupByClause.ts:23`, `~/YeeBois/dev/osdk-ts/docs/content/react/aggregations.mdx:55`, `~/YeeBois/dev/osdk-ts/docs/content/react/aggregations.mdx:85`, `~/YeeBois/dev/osdk-ts/docs/content/react/aggregations.mdx:130`)

RDPs have no ordinary property metadata fallback. The API documents websocket streaming as unsupported for queries with link traversal or derived properties. Function columns disable sorting and render loaded async values read-only, even though the public union includes `EditableFunctionColumnDefinition`. Stable `/object-table` and `/filter-list` coexist with deprecated experimental aliases. Source TODOs include right-aligning numeric headers, Shift+Space selection, and requiring linked `filterComponent` after the old spelling is removed. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:119`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:171`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:258`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:459`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/DefaultCellRenderer.tsx:64`, `~/YeeBois/dev/osdk-ts/packages/react-components/package.json:55`, `~/YeeBois/dev/osdk-ts/packages/react-components/package.json:82`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/public/experimental/object-table.ts:358`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/public/experimental/filter-list.ts:120`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/TableHeader.tsx:75`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/SelectionCells.tsx:66`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/types/LinkedFilterTypes.ts:133`)

## Metadata to pixels

```text
ObjectTypeDefinition or InterfaceDefinition
  ├─ CompileTimeMetadata<Q> → PropertyKeys<Q> / PropertyTypeFromKey<Q,K>
  │    ├─ ColumnDefinition<Q,RDPs,FunctionColumns> (optional)
  │    └─ FilterDefinitionUnion<Q> (declared) → FilterStateByComponentType[C]
  ├─ useOsdkMetadata(Q) → ObjectMetadata or interface metadata
  │    ├─ useColumnDefs → AccessorColumnDef<Osdk.Instance<…>>[]
  │    └─ useFilterListState → Map<string, PropertyTypeInfo>
  └─ optional ObjectSet<Q> + query options
       ├─ useOsdkObjects / useObjectSet → Osdk.Instance<Q,…,RDPs>[]
       │    → useReactTable → CellContext<TData,unknown> → flexRender → td
       └─ FilterState map → WhereClause<Q> + LinkedFilter<Q>[]
            → narrowed ObjectSet<Q> → useOsdkAggregation → AggregationsResults<Q,A>
            → PropertyAggregationValue[] / histogram pairs → filter input
```

`ObjectTypeDefinition` carries `__DefinitionMetadata` for type-level lookup. The metadata hook fetches runtime metadata whose properties are `Record<any, ObjectMetadata.Property>`. Enumeration and locator casting make column IDs strings. The row type survives TanStack, but `CellContext` and `renderCell` receive `unknown` values. For filters, `PropertyFilterDefinition<Q,K>` restricts component choices for one concrete key. The default `PropertyFilterDefinition<Q>` uses the union of keys without distributing the enclosing definition, so it does not enforce that same per-key pairing. The state map and clause fragments are string-keyed, with operator payloads of `unknown` and a final cast to `WhereClause<Q>`. The aggregation hook preserves the inferred result type, but dynamic facets cast options/results and stringify group values. (`~/YeeBois/dev/osdk-ts/packages/api/src/ontology/ObjectTypeDefinition.ts:27`, `~/YeeBois/dev/osdk-ts/packages/api/src/ontology/ObjectTypeDefinition.ts:181`, `~/YeeBois/dev/osdk-ts/packages/react/src/useOsdkMetadata.ts:34`, `~/YeeBois/dev/osdk-ts/packages/react/src/new/useOsdkObjects.ts:182`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:95`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/DefaultCellRenderer.tsx:56`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/ObjectTableApi.ts:184`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:35`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:418`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/types/WhereClauseTypes.ts:22`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:415`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/usePropertyAggregation.ts:63`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/hooks/usePropertyAggregation.ts:102`)

## Filter UI versus wire operators

Coverage is for stock inputs. A custom definition or static-values translator can supply its own clause. `WhereClause` has 17 field operators, logical nodes, struct fields, array membership and special `$title` and `$primaryKey` keys. (`~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/WhereClause.ts:39`, `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/WhereClause.ts:152`, `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/WhereClause.ts:196`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:377`)

| Wire operator | Stock control and emitted predicate |
| --- | --- |
| `$eq` | Toggle and single-value exact/selection use scalar equality shorthand. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:93`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:530`, `~/YeeBois/dev/osdk-ts/packages/client/src/internal/conversions/modernToLegacyWhereClause.ts:200` |
| `$in` | Multi-select, multi-date, listogram or tags with multiple real values. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:172`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:530` |
| `$isNull` | No-value selections and include-null range emit `true`. Excluding a null-only predicate can express “has a value.” `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:120`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:239`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:530` |
| `$gte`, `$lte` | Inclusive date, number and timeline bounds. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:97`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:139`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:189` |
| `$containsAnyTerm`, `$containsAllTerms` | Contains-text emits any term. Keyword search defaults to all terms and accepts seeded OR state for any term. The stock text input has no operator switch. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:85`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:358`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterInput.tsx:218` |
| `$ne` | No direct operator. Exclude wraps the predicate with `$not`. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:239` |
| `$gt`, `$lt` | No strict-bound input. Linked inclusion internally uses `$gt: 0` on a synthetic count. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:97`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/narrowObjectSet.ts:58` |
| `$contains` | No array membership input or emitted predicate. A scalar-looking array type can pass component eligibility because that checks `type` and direct clause generation does not consult multiplicity. `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/WhereClause.ts:167`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:35`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:291` |
| `$within`, `$intersects` | No geo input. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:76`, `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/GeoFilter.ts:22` |
| `$startsWith`, `$containsAllTermsInOrder`, `$interval`, `$matchesRegex` | No built-in control emits these. Calendar range uses ordinary bounds. `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/StringFilter.ts:39`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:81`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:358` |
| `$and`, `$or`, `$not` | Built automatically for combined filters, ranges, null inclusion, cross-property keyword search and exclusion. There is no general boolean expression editor. `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:230`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:358`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:415` |

One static mismatch is visible. FilterList treats `short` as numeric, but `WhereClauseNumberPropertyTypes` omits it and falls back to `BaseFilter<string>`. Server acceptance was not checked. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:104`, `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/WhereClause.ts:152`, `~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/WhereClause.ts:181`)

## Questions this raises for Benjamin

1. **Who picks a field's first filter?** **Recommended:** Infer a default from typed field capabilities and allow view overrides. That gives properties zero-config coverage and leaves room for explicitly chosen controls. Other options are explicit configuration for every field or inference for a small allowlist. (`~/YeeBois/dev/osdk-ts/packages/react-components/src/object-table/hooks/useColumnDefs.tsx:224`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:92`)
2. **Which rows should totals and groups cover?** **Recommended:** Query server aggregates over the full filtered set and define group and total rows explicitly. A paged table only holds a slice. Other options are full-set totals first with grouping deferred, or clearly labeled loaded-row totals. (`~/YeeBois/dev/osdk-ts/packages/react-components/docs/ObjectTable.md:1278`, `~/YeeBois/dev/osdk-ts/docs/content/react/aggregations.mdx:69`, `~/YeeBois/dev/osdk-ts/docs/content/react/aggregations.mdx:85`)
3. **How much expression editing should the first release expose?** **Recommended:** Start with field-specific controls and generate conjunction and exclusion centrally. The common predicates stay approachable, and advanced operators can arrive with the fields that use them. Other options are a full operator builder or a fixed set of controls approved per view. (`~/YeeBois/dev/osdk-ts/packages/api/src/aggregate/WhereClause.ts:39`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/FilterListItemApi.ts:76`, `~/YeeBois/dev/osdk-ts/packages/react-components/src/filter-list/utils/filterStateToWhereClause.ts:230`)
