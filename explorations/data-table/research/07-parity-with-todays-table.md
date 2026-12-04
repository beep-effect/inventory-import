---
type: Research
title: "Parity with today's table"
description: "Every feature of today's data table, what each component takes from TanStack and the narrow contract it needs instead, the class strings that make it look as it does, and an order to carry the files into the experiment."
---

# Parity with today's table

A static census of today's data table, made so the experiment can be rebuilt on
[today's components over our engine](../decisions/2026-12-04-todays-components-our-engine.md) and lose nothing.
Read on 2026-12-04 in the `data-table/slice-2-asked` worktree. Nothing was run and nothing was seen on screen: every
claim is from the source, with its file and line. [Report 02](02-the-tables-we-have.md) covers callers, the server
query and the tests; this report goes into the components.

Short names used below:

- `ui/` is `packages/foundation/ui-system/ui/src/`.
- `dt/` is `ui/components/data-table/`.
- `items/` is `packages/catalog/web/src/Items/`.
- `exp/` is `scratchpad/experiments/data-table/`.

## What the census found first

- Only the files under `dt/`, `ui/hooks/use-data-table.ts`, `ui/ListTable.*`, `ui/ListTableCell.component.tsx` and
  `ui/TableSearch.*` touch TanStack. The shadcn parts they compose (`faceted`, `sortable`, `select`, `command`,
  `calendar`, `slider`, `dropdown-menu`, `popover`, `table`, `sticky-table`, `badge`, `separator`, `button`,
  `input-group`) import nothing from TanStack (`rg -l "@tanstack"` over them returns nothing). The experiment can
  import them from `@inventory/ui` as they are; only the `dt/` compositions need carrying.
- `faceted.tsx` and `sortable.tsx` import `drawnRefs` and `refKey` from `ui/components/data-grid/data-grid-state`
  (`faceted.tsx:36`, `sortable.tsx:61`). That is inside `@inventory/ui` and needs no change.
- Today's table has five filter variants, not eight: `text`, `number`, `date`, `boolean`, `select`
  (`dt/data-table-utils.ts:38`). tablecn's `range`, `dateRange` and `multiSelect` are folded in: a range is a
  `number` column with `isBetween`, a date range is a `date` column with `isBetween` (the toolbar's date filter is
  always a range, `dt/data-table-toolbar.tsx:195`), and a multi-select is a `select` column with `inArray`
  (`meta.multiple`, default true in the toolbar, `dt/data-table-toolbar.tsx:204`).
- There are no date presets in today's code (`rg -n preset` over `dt/`, `faceted.tsx` and `calendar.tsx` finds
  none). The date filters are a calendar with month and year dropdowns, and a Clear button.
- The quick faceted trigger has no dashed border. It is `Button variant="outline"` (`dt/data-table-faceted-filter.tsx:99`);
  the only dashed border in `dt/` is the empty value box of "is empty" in the filter menu
  (`dt/data-table-filter-menu.tsx:564`). Upstream tablecn draws its faceted trigger dashed; this kit does not.
- The column header's menu has Asc, Desc and Hide. There is no "Reset" item: choosing the direction already checked
  clears the sort (`dt/data-table-column-header.tsx:94-98`).
- TanStack column pinning puts `position: sticky` and `bg-background` on a pinned cell
  (`dt/data-table-utils.ts:575-592`, `dt/data-table.tsx:174-178`) and draws no shadow. The only inset edge shadows
  are the sticky header's bottom line (`dt/data-table.tsx:131`) and `data-sticky="end"` in `table.tsx:51,64`, which
  the data table does not set.
- Items pins nothing (`items/ItemsPage.screen.tsx:90-92` sets only visibility). `ListTable` pins its first column
  at the start and every `end` column at the end (`ui/ListTable.component.tsx:102-116`).

## (1) Features

"Experiment" is the state in `exp/` at slice 2: **same** (the same markup or behaviour), **own** (slice 2 has its own
version, which the decision replaces), **missing**, or **goes** (removed by a decision).

### Toolbar and search

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| Toolbar, two groups that wrap | `dt/data-table-toolbar.tsx:99-147` | `div`s only | none | own: one wrapping row, `exp/primitives/Toolbar.component.tsx:38-50` |
| Order on Items | `items/ItemsPage.screen.tsx:141-171` | left: search, Reset; right: Category and UoM facets, Sort, Filter, the assistant, View | see rows below | own: search, Sort, chips |
| Search box | `ui/TableSearch.component.tsx:41-105` | `InputGroup`, `InputGroupInput`, `Kbd`, `Spinner`, `InputGroupButton` | placeholder "Search items" (`items/ItemsPage.screen.tsx:148`), "/", "Clear the search", spinner "Searching" or "Updating" | same markup and atoms, re-drawn: `exp/primitives/Search.component.tsx:60-110`; no `working` ("Updating"), "/" hidden below `sm` |
| Search width | `items/ItemsPage.screen.tsx:152` | `w-80`; on a phone `w-auto min-w-0 flex-1` | | own: `w-full max-w-xs` |
| Search keys and pause | `ui/TableSearch.runtime.ts` (300 ms, Enter, Escape, "/" and Ctrl+K) | `BoxScope` | | same (reuses `BoxScope` through `exp/primitives/Search.runtime.ts`) |
| Reset | `dt/data-table-toolbar.tsx:93-97,125-136` | `Button variant="outline"`, `X` | "Reset" (aria "Reset filters"); shown while any filter or search is on; clears filters, join and search | own: "Clear filters" in the chip bar (`exp/primitives/FilterBar.component.tsx:140-149`) |
| Plain global filter input | `dt/data-table-toolbar.tsx:107-121` | `Input` | the placeholder given | not needed: no caller passes `globalFilterPlaceholder` |
| Lazy stand-ins | `dt/data-table-toolbar.tsx:39-54`, `items/ItemsTable.component.tsx:41-60` | disabled outline buttons of the same size | "Sort", "Filter", the column's title | missing (nothing is lazy) |

### Quick filters in the toolbar

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| Faceted filter (select, multi) | `dt/data-table-faceted-filter.tsx:91-158`; Items' Category and UoM at `items/ItemsTable.component.tsx:69-83`, `items/ItemColumnLayout.data.ts:38`; People's Role from `facet: true` | `Faceted`, `FacetedTrigger`, `Button outline`, `PlusCircle` / `XCircle`, `Separator vertical`, `FacetedValue`, `FacetedBadgeList`, `FacetedBadge`, `FacetedContent`, `FacetedInput`, `FacetedList`, `FacetedEmpty`, `FacetedGroup`, `FacetedItem`, `FacetedItemIndicator`, `FacetedClear` | the title; up to 2 chosen labels as badges, else "N selected"; search placeholder is the title; "No results found."; each value's count in mono, a tick in its place once chosen; "Clear filters"; dialog "Category filter" | missing: slice 2 ticks plain `Checkbox`es in its popup, with no counts and no search (`exp/primitives/FilterPopup.component.tsx:145-169`) |
| XCircle clears in place | `dt/data-table-faceted-filter.tsx:86-89,100-107` | a `span` in the trigger | | missing |
| Counts | `FacetedItemIndicator`, `faceted.tsx:496-509` | | `toLocaleString()` | missing |
| Count scope | client: rows the other filters leave (`dt/data-table-filters.ts:613-645`); `ListTable` counts all rows (`ui/ListTable.runtime.ts:79-94`); Items counts the organization (`items/ItemColumns.rules.ts:317-322`) | | | decided: [rows the other filters leave](../../../decisions/2026-12-04-a-facet-counts-the-rows-the-other-filters-leave.md) |
| Boolean as a facet | `dt/data-table-toolbar.tsx:56-60,208` | the faceted filter | "Yes", "No" | own: a Yes/No `ToggleGroup` in the popup |
| Number range, slider | `dt/data-table-slider-filter.tsx:184-279`; chosen when the column has `min` and `max` or the table filters in the browser (`dt/data-table-utils.ts:227-233`) | `Popover`, `Button outline`, `PlusCircle` / `XCircle`, `Separator`, `InputGroup` ×2 (`w-24`), `Label sr-only`, `Slider`, Clear button | trigger "Title" then "1 - 500 BX"; popover heading "Title (unit)"; sr-only "From", "to", "Title slider"; "Clear" | missing: two text boxes "From" "To" in the popup (`exp/primitives/FilterPopup.component.tsx:122-143`) |
| Slider bounds | declared `meta.min`/`max`, else faceted min and max, else 0 and 100 (`dt/data-table-slider-filter.tsx:77-87`); step 1 up to a span of 100, else a power of ten (`:294-301`); disabled with no values (`:86,190`); a bad box gets a red ring after 500 ms (`:41,118-126`); Enter or leaving commits (`:152-167`) | | | missing |
| Number as a box with its unit | `dt/data-table-toolbar.tsx:181-189,212-248` (server table, no bounds) | `InputGroup`, `InputGroupAddon`, `InputGroupText` | the placeholder, the unit | missing (not used on Items or lists today) |
| Date, calendar | `dt/data-table-date-filter.tsx:101-145` | `Popover`, `Button outline`, `CalendarIcon` / `XCircle`, `Separator`, `Calendar` (`captionLayout="dropdown"`, `mode="range"` from the toolbar), Clear in a `border-t p-3` footer | trigger "Title", then "December 3, 2026 - December 9, 2026" (en-US long, `dt/format.ts:10-29`); "Clear" | missing: `<Input type="date">` boxes in the popup |
| Date presets | none in today's code | | | nothing to carry |
| Text box | `dt/data-table-toolbar.tsx:164-170` | `Input` `w-40 grow lg:w-56` | the placeholder | missing (Items passes `quick={[]}`; no list uses it) |

### Filter menu (every column, every comparison)

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| Trigger with count | `dt/data-table-filter-menu.tsx:211-221` | `PopoverTrigger`, `Button outline`, `ListFilter`, `Badge secondary` | "Filter", the count | missing (chips instead) |
| Heading | `:229-236` | `h4`, `p` | "Filters" or "No filters applied"; "Modify filters to refine your rows." (sr-only once there are filters) or "Add filters to refine your rows." | missing |
| One row per filter | `:338-396` | a CSS subgrid row: join, field, operator, value, remove, drag handle | | missing |
| Join | `:405-430` | `Select` at the second row; the word alone after it | "Where", then "and" or "or" (lowercase) | own: "Show rows that match: all / any" `ToggleGroup` (`exp/primitives/FilterBar.component.tsx:98-122`) |
| Field picker | `:448-497` | `Faceted`, `Button outline` `ChevronsUpDown` | "Select field", "Search fields...", "No fields found." | missing |
| Operator | `:504-544` | `Select` (lowercase) | the variant's operators, below | own: `NativeSelect` |
| Value, text or number | `:569-589` | `Input`, keyed by the column | "Enter a value..." | own: `Input` |
| Value, between numbers | `dt/data-table-range-filter.tsx:112-148` | `Input` ×2 | placeholders the bounds or "Min", "Max"; "to" | own: two boxes |
| Value, yes or no | `:600-634` | `Select` | "Select value", "Yes", "No" | own: `ToggleGroup` |
| Value, list | `:636-689` | `Faceted` multi, counts | "Select options...", "Search options...", "No options found." | own: checkboxes |
| Value, date or dates | `:691-750` | `Popover`, `Button outline` `CalendarIcon`, `Calendar` single or range | "Pick a date", or "Dec 3, 2026 - Dec 9, 2026" (`dt/data-table-utils.ts:507-517`) | own: date boxes |
| Value, empty or not | `:555-566` | a dashed status box | aria "Title filter is empty" | own: nothing drawn |
| Remove, drag | `:378-392` | `Button outline size="icon"` `Trash2`; `SortableItemHandle` `GripVertical` | "Remove Title filter", "Reorder Title filter" | own: an `X` on each chip; no reorder |
| Add, reset | `:259-268` | `Button` (filled), `Button outline` | "Add filter", "Reset filters" | own: Apply filter in the popup, Clear filters |
| Keys | `:78-117,196-202,330-336` | | Ctrl+Shift+F opens it; Backspace or Delete on the trigger removes the last filter, on a row removes that row | missing |

Operators per variant today (`dt/data-table-utils.ts:136-189`), against the experiment's (`exp/primitives/QueryWords.data.ts`,
offered by `exp/table/QueryEdit.rules.ts:444-469`):

| Variant | Today | Experiment at slice 2 |
| --- | --- | --- |
| text | Contains, Does not contain, Is, Is not, Is empty, Is not empty | contains, starts with, ends with, is not set, is set (not offered on a column with listed values) |
| number | Is, Is not, Is less than, Is less than or equal to, Is greater than, Is greater than or equal to, Is between, Is empty, Is not empty | is between, is at least, is at most, is not set, is set |
| date | Is, Is not, Is before, Is after, Is on or before, Is on or after, Is between, Is empty, Is not empty | is on or after, is on or before, is between, is not set, is set |
| select | Has any of, Has none of, Is, Is not, Is empty, Is not empty | is any of, is none of, is not set, is set |
| boolean | Is, Is not | is |
| list of text (tags) | none (Tags is not filterable, `items/ItemsTable.data.ts:26`) | has |

To lose nothing, the experiment's operator list needs "does not contain", "is" and "is not" on text, numbers and
days, and the strict "less than", "greater than", "before" and "after". The port's tree has the leaves (`Eq`, `Not`,
`Lt`, `Gt`); only the popup's offers and words are short. The words should be today's words.

### Sort

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| Sort menu trigger | `dt/data-table-sort-menu.tsx:190-199` | `Button outline`, `ArrowDownUp`, `Badge secondary` count | "Sort", the count | own: `Button outline size="sm"`, `ArrowUpDown`, "Sort · 2" (`exp/primitives/SortMenu.component.tsx:56-61`) |
| Heading | `:211-223` | | "Sort by" or "No sorting applied"; "Modify sorting to organize your rows." or "Add sorting to organize your rows." | own: "Sort", a no-sort sentence |
| Rows | `:312-393` | `Faceted` field picker (`w-44`), `Select` direction (`w-24`), `Trash2`, `GripVertical` | the label; "Asc", "Desc" (`dt/data-table-utils.ts:131-134`); "Remove Title sort", "Reorder Title sort" | own: number, label, a direction button in words ("A to Z"), "Remove" |
| Drag to reorder | `:188,253-260` | `Sortable`, `SortableContent`, `SortableItem`, `SortableOverlay` | | missing |
| Add, reset | `:241-250` | `Button` (filled), `Button outline` | "Add sort" (off when every column is sorted), "Reset sorting" (back to the default sort) | own: "Then sort by" `NativeSelect` |
| Keys | `:59-100,180-185` | | Ctrl+Shift+S opens it; Backspace or Delete on the trigger resets | missing |
| Sort on a phone | `ui/ListTable.component.tsx:155`, `items/ItemsPage.screen.tsx:157` | the same menu | | missing (no phone layout) |

### Column headings

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| Heading as a menu filling its cell | `dt/data-table-column-header.tsx:109-175`, `dt/data-table.tsx:164` | `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent` (`sideOffset 0`), `DropdownMenuCheckboxItem` | the label | own: a `Button variant="ghost" size="sm"` inside a padded heading (`exp/primitives/HeaderMenu.component.tsx:115`) |
| Sort mark | `:134-135` | `ChevronsUpDown`, `ChevronUp`, `ChevronDown` | | own: `ArrowUp` / `ArrowDown` with a priority number when two or more keys (`exp/primitives/HeaderMenu.component.tsx:56-70`) |
| Menu items | `:143-172` | `ChevronUp`, `ChevronDown`, `EyeOff` | "Asc", "Desc", "Hide"; the checked direction again clears the sort | own: "Sort ascending", "Sort descending", "Remove sort", "Filter…"; no Hide |
| Sort from a heading | `:94-107` | | puts this column first and keeps the other keys | own: `sortOnly` replaces the whole sort when the column is not in it (`exp/table/QueryEdit.rules.ts:320-330`) |
| A unit under the label, a number column's label at the end | `:121-133`; `items/ItemCell.component.tsx:41-43` (`justify-end`) | | e.g. "Unit cost" | own: `text-right` on the heading |
| Plain label | `:45-50` | a `div` | when the column can neither sort nor hide | own: the label |
| `aria-sort` on the first key's heading | `dt/data-table.tsx:152-171`, `dt/data-table-utils.ts:560-567` | | | same (`exp/primitives/HeaderMenu.component.tsx:175-188`) |

### Columns and the frame

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| View options | `dt/data-table-view-options.tsx:52-106` | `Faceted` multi, `Button outline` `Settings2`, `FacetedInput`, `FacetedItem`, `FacetedItemIndicator` | "View" (aria "View columns"), "Columns", "Search columns...", "No columns found." | missing |
| Columns shown at first | `items/ItemColumns.rules.ts:55-68` with the queue in `items/ItemColumnLayout.data.ts:13-29`; kept from the assistant (`items/ItemsPage.screen.tsx:80-92`) | | | missing |
| Fixed widths | `dt/data-table.tsx:107-117` (`table-fixed`, CSS variables from `dt/data-table-utils.ts:594-614`); Items' widths `items/ItemColumnLayout.data.ts:13-29`; a list's flexible column `ui/ListTable.runtime.ts:104-110` | | | missing (auto layout) |
| Pinned columns | `dt/data-table-utils.ts:575-592`, `dt/data-table.tsx:174-178` | sticky with the row's hover colour mixed in | | missing |
| Resize, reorder by drag | none in today's table | | | nothing to carry |
| Frame and sticky header | `dt/data-table.tsx:77-90,124-145` | `Table`, `TableHeader`, `TableRow`, `TableHead` | | missing (no border frame, no scroll frame, no sticky header) |
| Page layout, table scrolls in its frame | `items/ItemsPage.screen.tsx:266-270`, `ui/ListTable.component.tsx:181-193` | | | missing (the page scrolls) |

### Rows and cells

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| Row | `dt/data-table.tsx:235-255` | `TableRow className="group/row"` | | own: plain `TableRow` |
| Cell | `dt/data-table.tsx:264-270` | `TableCell` with the pin class and style, `FlexRender` | | own: `cellClass` (`exp/primitives/Table.component.tsx:120-129`) |
| A list's cell looks | `ui/ListTableCell.component.tsx:33-48` | Name `block truncate font-semibold`, Number `block truncate text-right tabular-nums`, Sentence `block py-1 leading-snug whitespace-normal`, Plain `block truncate`; hover title = the text | | partial: semibold title, right-aligned numbers; no truncate, no wrap, no hover title |
| Items' cells | `items/ItemCell.component.tsx:51-136` | `Code` for SKU, `NotSet`, `text-end tabular-nums`, quantity with its unit, "Yes"/"No", tags joined, "Added" as day · who | | own cells from the kit (`exp/primitives/Cell.component.tsx`), tags as badges |
| Row editor at the end | `items/ItemColumns.rules.ts:200-211` (pencil column, `edit`) | `ItemEditor` | | missing (out of the experiment's scope) |
| Selection, action bar, Escape clears | `dt/data-table.tsx:48-67,216-227` | | "N rows selected" | not needed: off on Items, lists and records (`items/ItemsPage.screen.tsx:94`) |

### States and paging

| Feature | Drawn at | Composes | Words shown | Experiment |
| --- | --- | --- | --- | --- |
| Nothing matches | `dt/data-table.tsx:188-205` (`h-24 text-center`); Items' words `items/ItemsPage.screen.tsx:131-140`; a list's `ui/ListTable.component.tsx:125-134` | `TableCell colSpan` | "No items match “x” with these filters. Clear the search"; "No items match these filters."; "Nothing matches “x”. Show all" | own: `exp/primitives/NoMatch.component.tsx:36-60`, "No rows match these filters." and "Clear filters and search", left-aligned |
| No rows at all | `items/ItemsPage.screen.tsx:242-245` | `p` | "No items yet. Import a file to create them." | own: "has no Ready rows" |
| Loading | `ui/TableSkeleton.component.tsx:81-91` over `dt/data-table-frame-skeleton.tsx:28-75`; phone cards at `ui/TableSkeleton.component.tsx:42-68` | `Skeleton`, `Table` | sr "Items, loading" | same component used (`exp/DataTable.screen.tsx:83`) |
| Phone cards | `dt/data-table-cards.tsx:34-102`; Items `items/ItemsPage.screen.tsx:246-263`; lists `ui/ListTable.component.tsx:159-178` | `ul`, `li`, `dl` | the first column as the heading, each other column as "Label  value", blanks left out, row buttons at the foot | missing |
| Page footer | `dt/data-table-pagination.tsx:84-178` | `Select`, four icon buttons | "Rows per page", "Page 2 of 41" | goes: [the page footer is the one part that goes](../../../decisions/2026-12-04-the-page-footer-is-the-one-part-that-goes.md) |
| Count | Items in the page header (`items/ItemsPage.screen.tsx:110-126`) | `PageHeaderLine` | "12 of 155 items", ", best matches first", "; searched by the first N words" | own: `CountLine` "12 of 155 rows" (`exp/primitives/Toolbar.component.tsx:68-72`) |
| A refused question | `items/ItemsPage.screen.tsx:209-239` | `Alert` | "The items were not read", "The items could not be loaded", "Try again" | own: `RefusalNote` |
| Address state | `ui/hooks/use-data-table.ts:554-621`, `dt/data-table-config.ts:58-169`, `dt/data-table-parsers.ts:48-145`, `dt/data-table-state.ts:397-433` | | keys `page`, `perPage`, `sort` (`sku.asc,name.desc`), `joinOperator`, `search`, one key a filterable column (`category=in.a,b`, `name=ilike.steel`) | missing (`tableQuery` is a plain atom, `exp/DataTable.atoms.ts:32`) |
| A typed filter waits | `ui/hooks/use-data-table.ts:112-115,496-552` | | 300 ms for text, number and range; a list choice is written at once | own: the popup writes on Apply |
| The assistant in the toolbar | `items/ItemsPage.screen.tsx:158-170` | `TableAssistant` reads `table.atoms`, sets sort, filters, visibility and search | | missing (Items only) |

## (2) Coupling, and the contract each file needs

Each row lists what the file takes from TanStack today, then the narrow contract it needs, in TypeScript-like prose.
"Fed by" names the experiment's atom that would feed it: `tableQuery` (`exp/DataTable.atoms.ts`), the resolved
columns (`ResolvedColumn` in `exp/table/Resolve.ts:135-150`), and facets the interpreter would add.

| File | TanStack today | Contract it needs | Fed by |
| --- | --- | --- | --- |
| `dt/data-table.tsx` | prop `table: ReactTable`; `table.Subscribe` on order, pinning, sizing, visibility; `Subscribe` on `header.column.table.atoms.sorting`, `table.atoms.columnVisibility`, `row.table.store` (row selection); `getHeaderGroups`, `header.colSpan`, `header.isPlaceholder`, `header.column.getIsPinned`, `getRowModel().rows`, `getVisibleLeafColumns`, `row.getVisibleCells`, `cell.column.getIsPinned`, `FlexRender`; `setRowSelection`; through utils `getTotalSize`, `getFlatHeaders`, `header.getSize`, `getLeafHeaders`, `column.getStart`, `column.getAfter` | `DataTableProps<Row> { columns: ReadonlyArray<{ id: string; width: number; pin: "start" \| "end" \| "none"; offset: number; ariaSort: Option<"ascending" \| "descending">; head: ReactNode; cell: (row: Row) => ReactNode }>; rows: ReadonlyArray<Row>; rowKey: (row: Row) => string; empty: ReactNode; stickyHeader: boolean; label: string; children?: ReactNode }`. Selection and the action bar drop (off everywhere). The pager drops. Rows later come from the virtual list. | the view atom (order, widths, hidden, pinned) over the resolved columns; `shownRows` |
| `dt/data-table-utils.ts` (the part the UI uses) | types `Column`, `Table`, `SortingState`; `column.getIsPinned`, `column.columnDef.meta`, `table.options.manualFiltering` | pure functions over plain values: `columnStyle(id, pin, offset, width)`, `layoutStyle(columns)`, `ariaSort(orderBy, id)`, `rangeStep(min, max)`, `rangeBounds(texts, bounds)`, `validRangeBounds(texts, bounds)`, `dateLabel(from, to)` | none: rules |
| `dt/data-table-toolbar.tsx` | prop `table`; `getAllLeafColumns`, `column.getCanFilter`, `column.columnDef.meta` (variant, label, placeholder, multiple, options, unit, min, max), `table.options.enableGlobalFilter`, `table.atoms.globalFilter`, `setGlobalFilter`, `Subscribe` on `columnFilters`, `resetColumnFilters`, `resetJoinOperator`, `resetGlobalFilter`; `getIsNumberRangeColumn` reads `manualFiltering` | `ToolbarProps { search: ReactNode; quick: ReadonlyArray<ReactNode>; filtered: boolean; onReset: () => void; menus: ReactNode; view: ReactNode }`. The choice of control per column moves out of the toolbar into a rule from the column's filter inputs: Facet to the faceted filter, Range to the slider, DateRange to the date filter, Toggle to the faceted filter with Yes and No, Text to a box. | `tableQuery` (filtered, reset), the resolved columns' `filters` |
| `dt/data-table-faceted-filter.tsx` | `column?: Column`; `column.getFilterValue`, `column.setFilterValue`, `Subscribe` on `column.table.atoms.columnFilters`, `columnDef.meta.label`, `column.id` | `FacetedFilterProps { title: string; options: ReadonlyArray<{ label: string; value: string; count: Option<number>; icon?: Icon }>; multiple: boolean; selected: ReadonlyArray<string>; onChange: (next: ReadonlyArray<string>) => void; labels?: ... }`. It already works with no column (`:49-51`); only the value and its setter are TanStack's. | the column's `In` leaf in `tableQuery`; facets with counts from the interpreter; `words` for labels |
| `dt/data-table-date-filter.tsx` | `column`; `getFilterValue` / `setFilterValue` of timestamps (number or a pair), `columnDef.meta.label`, `Subscribe` | `DateFilterProps { title: string; range: boolean; value: Option<{ from: Day; to: Option<Day> }>; onChange: (next: Option<{ from: Day; to: Option<Day> }>) => void }`. Days, not milliseconds: the experiment's `Day` is `YYYY-MM-DD`, as the filter menu already writes (`dt/data-table-utils.ts:490-505`); the toolbar's milliseconds go. | the column's `Gte`/`Lte` leaves |
| `dt/data-table-slider-filter.tsx` | `column`; `getFilterValue` / `setFilterValue`, `getFacetedMinMaxValues`, `columnDef.meta` (min, max, unit, label), `table.options.manualFiltering` (a development warning), `Subscribe` | `RangeFilterProps { title: string; unit: Option<string>; bounds: Option<readonly [number, number]>; value: Option<readonly [Option<number>, Option<number>]>; onChange: (next: Option<...>) => void; format: (n: number) => string }`. The warning goes. Its drafts and timer are atoms of `dt/data-table-state.ts` (`boundsDraft`, `oneTimer`) with no TanStack in them and can be imported. | the column's `Gte`/`Lte` leaves; min and max over the rows the other filters leave |
| `dt/data-table-range-filter.tsx` | `column.columnDef.meta` (label, min, max); takes a `ColumnFilterItem` and `onFilterUpdate` | `BetweenProps { label: string; placeholders: { min: string; max: string }; value: readonly [string, string]; onChange: (next: readonly [string, string]) => void }` | the filter menu's row draft |
| `dt/data-table-filter-menu.tsx` | prop `table`; `table.Subscribe` on `joinOperator`; `getColumnFilterItems`, `addColumnFilter`, `updateColumnFilter`, `removeColumnFilter`, `setColumnFilters` (reorder), `resetColumnFilters`, `resetJoinOperator`, `setJoinOperator`; `getAllLeafColumns`, `getCanFilter`, `columnDef.meta` (label, placeholder, options); `getDefaultFilter(column)` | `FilterMenuProps { columns: ReadonlyArray<{ id: string; label: string; operators: ReadonlyArray<{ value: Operator; label: string }>; input: "Text" \| "Number" \| "Between" \| "Day" \| "Days" \| "YesNo" \| "List" \| "None"; options: ReadonlyArray<FacetOption> }>; conditions: ReadonlyArray<{ key: string; column: string; operator: Operator; values: ReadonlyArray<string> }>; join: "And" \| "Or"; onAdd, onChange(key, patch), onRemove(key), onReorder(keys), onJoin(join), onReset }`. The conditions are the flat And/Or of the port's tree, as the chips are read today (`exp/primitives/FilterBar.rules.ts`). | `tableQuery.where` through `exp/table/QueryEdit.rules.ts` |
| `dt/data-table-sort-menu.tsx` | prop `table`; `Subscribe` on `table.atoms.sorting`, `setSorting(updater)`, `initialState.sorting`, `getAllLeafColumns`, `getCanSort`, `columnDef.meta.label`; type `ColumnSort` | `SortMenuProps { columns: ReadonlyArray<{ id: string; label: string }>; sort: ReadonlyArray<{ id: string; direction: "Asc" \| "Desc" }>; onChange: (next) => void; onReset: () => void }` | `tableQuery.orderBy`; the resolved columns' `sortable` |
| `dt/data-table-column-header.tsx` | prop `column`; `getCanSort`, `getCanHide`, `getCanMultiSort`, `clearSorting`, `toggleVisibility(false)`, `table.setSorting`, `table.options.maxMultiSortColCount`, `Subscribe` on `column.table.store` (visibility, sorting), `columnDef.meta.label`, `column.id` | `ColumnHeaderProps { label: string; unit: Option<string>; alignEnd: boolean; sort: "asc" \| "desc" \| "none"; canSort: boolean; canHide: boolean; onSort: (direction: "asc" \| "desc") => void; onClear: () => void; onHide: () => void }` | `tableQuery.orderBy`; the view atom |
| `dt/data-table-view-options.tsx` | prop `table`; `getAllLeafColumns`, `column.accessorFn`, `getCanHide`, `toggleVisibility`, `Subscribe` on `table.atoms.columnVisibility`, `columnDef.meta.label` | `ViewOptionsProps { columns: ReadonlyArray<{ id: string; label: string; visible: boolean }>; onToggle: (id: string) => void }` | the view atom's hidden columns |
| `dt/data-table-cards.tsx` | prop `table`; `table.Subscribe` on page, sort, filters, visibility; `getRowModel().rows`, `row.getVisibleCells`, `cell.column.id`, `cell.column.columnDef.meta.label`, `FlexRender`, `row.original` | `CardsProps<Row> { label: string; empty: ReactNode; rows: ReadonlyArray<Row>; rowKey; columns: ReadonlyArray<{ id: string; label: string; cell: (row: Row) => ReactNode; blank: (row: Row) => boolean }>; hide: ReadonlyArray<string>; actions?: (row: Row) => ReactNode }` | `shownRows`; the shown columns |
| `dt/data-table-pagination.tsx` | `table`, `getPageCount`, `getCanPreviousPage`, `getCanNextPage`, `setPageIndex`, `setPageSize`, `previousPage`, `nextPage`, `getSelectedRowIds` | none: it goes | |
| `dt/data-table-skeleton.tsx`, `dt/data-table-frame-skeleton.tsx`, `ui/TableSkeleton.component.tsx` | none | as they are | |
| `dt/data-table-records.tsx` | `useDataTable`, `createColumnHelper` | not carried: a records table is the new table with fewer columns | |
| `dt/data-table-features.ts`, `-filters.ts`, `-config.ts`, `-parsers.ts`, `-types.ts`, `-state.ts`, `id.ts`, `ui/hooks/use-data-table.ts` | the engine: features, row models, filter functions, the address codec | not carried. Replaced by `tableQuery`, `exp/table/Interpret.rules.ts`, and a URL codec derived from `TableQuery`'s schema ([a core of our own](../decisions/2026-12-04-a-core-of-our-own-in-atoms.md)). Ideas to keep: the 300 ms pause for typed values and "write a waiting value before a page change" (`ui/hooks/use-data-table.ts:112-115,451-462`); the compact sort text and filter text in the address (`dt/data-table-parsers.ts:48-145`); `generateId` for a row key (`dt/id.ts`). | |
| `ui/TableSearch.component.tsx` | prop `Pick<Table, "atoms" \| "setGlobalFilter">`, though it reads only `atoms.globalFilter` and `setGlobalFilter` (`:48`) | `Searched` (`ui/TableSearch.runtime.ts:105-108`): `{ atoms: { globalFilter: { get, subscribe } }; setGlobalFilter }`. The experiment already builds that shape from `tableQuery` (`exp/primitives/Search.runtime.ts`); narrowing the prop to `Searched` lets the component be used as it is instead of its markup copied. | `tableQuery.search` |
| `ui/ListTable.*`, `ui/ListTableCell.component.tsx` | `createColumnHelper`, `ColumnDef`, `useDataTable`, `Column` | not carried as files. Their column options (`width`, `align`, `value`, `cell`, `title`, `blank`, `sortable`, `searchable`, `facet`, `end`, `wrap`, `ui/ListTable.runtime.ts:31-59`) are what a resolved column needs as screen overrides; the four cell looks are `ui/ListTableCell.component.tsx:33-38`. | the table's overrides |

## (3) Look

What makes it look the same, with the exact classes. Where a class is long, the line is the reference.

### Toolbar

- The toolbar: `flex w-full flex-wrap items-start justify-between gap-2 p-1` (`dt/data-table-toolbar.tsx:102`). Left
  group: `flex min-w-[min(100%,24rem)] flex-1 flex-wrap items-center gap-2` (`:105`). Right group:
  `ms-auto flex flex-wrap items-center gap-2` (`:138`). View is always last (`:145`).
- Order on Items: search (`w-80`), then Reset when a filter is on; at the right Category, UoM, Sort, Filter, the
  assistant, View. On a phone the toolbar sits in `px-3 pb-2` above the cards (`items/ItemsPage.screen.tsx:251`).
- Every toolbar button is `Button variant="outline"` at the default size: `h-9 px-4 py-2 has-[>svg]:px-3`
  (`ui/components/button.tsx`, size `default`), outline `border bg-background shadow-xs hover:bg-accent ...`. The
  experiment's Sort is `size="sm"` (h-8) and its chips and headings are `ghost`: a visible difference.
- The filled buttons are inside the popovers only: "Add filter" (`dt/data-table-filter-menu.tsx:260`) and "Add sort"
  (`dt/data-table-sort-menu.tsx:242`), `variant` default (`bg-brand`).
- Count badge on Filter and Sort: `Badge variant="secondary" className="h-[18.24px] px-[5.12px] font-mono text-[10.4px]"`
  (`dt/data-table-filter-menu.tsx:216`, `dt/data-table-sort-menu.tsx:195`).
- Icons, each with the size the button gives (`[&_svg:not([class*='size-'])]:size-4`): `PlusCircle` and `XCircle`
  (facets, slider), `CalendarIcon` (dates), `ListFilter` (Filter, `text-muted-foreground`), `ArrowDownUp` (Sort,
  `text-muted-foreground`; the experiment uses `ArrowUpDown`), `Settings2` (View, `text-muted-foreground`), `X`
  (Reset), `Trash2` and `GripVertical` (menu rows), `ChevronsUpDown className="opacity-50"` (field pickers).

### Faceted filter

- Trigger: `Button variant="outline" className="max-w-full shrink"` (`dt/data-table-faceted-filter.tsx:99`), title in
  `bdi.truncate`. The clear span: `rounded-sm opacity-70 transition-opacity hover:opacity-100` (`:103`). Solid
  border, not dashed.
- Divider before the chosen values: `Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center"` (`:114`).
- Badge list: `FacetedBadgeList className="min-w-0 flex-nowrap"` (`:117`); each badge `max-w-40`; the badge itself
  `flex h-[calc(--spacing(5.25))] w-fit max-w-full min-w-0 items-center justify-center gap-1 rounded-sm bg-input/60 px-1.5 text-xs font-medium whitespace-nowrap text-foreground` (`ui/components/faceted.tsx:320`).
- Popover: `FacetedContent className="w-auto max-w-80 min-w-50"` (`:136`) on `w-50 ... p-0` with `Command className="p-0.5"`
  (`faceted.tsx:338-345`); the group scrolls at `max-h-75 scroll-py-1 overflow-x-hidden overflow-y-auto` (`:140`).
- Item: `faceted.tsx:453` (`rounded-md px-1.5 py-1 text-sm ... data-selected:bg-muted`). The count is
  `font-mono text-xs` and turns into a `Check` when chosen (`faceted.tsx:500-507`).
- Clear: a separator, then a centred item (`faceted.tsx:511-540`).

### Menus

- Filter and Sort popovers: `flex w-full max-w-(--radix-popover-content-available-width) flex-col gap-3.5 p-4 sm:min-w-95`
  (`dt/data-table-filter-menu.tsx:226`, `dt/data-table-sort-menu.tsx:206`). Title `leading-none font-medium`,
  description `text-sm text-muted-foreground`.
- Filter rows: `grid max-h-75 grid-cols-[minmax(4.5rem,auto)_auto_8rem_minmax(10rem,max-content)_auto_auto] gap-x-2 gap-y-2 overflow-y-auto p-1`, with its phone grid (`dt/data-table-filter-menu.tsx:241`); each row
  `col-span-full grid grid-cols-subgrid items-center gap-y-2` (`:343`). Field trigger `w-full max-w-48 min-w-32`
  (`:475`); operator `w-32 lowercase` (`:527`); drag overlay boxes `h-8 rounded-lg bg-primary/10` (`:276-281`).
- Sort rows: `flex max-h-75 flex-col gap-2 overflow-y-auto p-1` (`dt/data-table-sort-menu.tsx:226`); field `w-44`
  (`:329`), direction `w-24` (`:363`).
- Slider popover: `flex w-auto flex-col gap-4` (`dt/data-table-slider-filter.tsx:215`); the two boxes `w-24`
  (`:225,245`); slider track `h-1.5 bg-muted`, thumb `size-4 rounded-full border border-primary bg-white`
  (`ui/components/slider.tsx:31-53`).
- Date popover: `w-auto p-0` with the calendar; Clear in `border-t p-3` (`dt/data-table-date-filter.tsx:119,137`).
- Selects use the kit's `SelectTrigger` (`ui/components/select.tsx:31`, `h-9`), not a native select. The experiment's
  `NativeSelect`, `Checkbox` list and `ToggleGroup` are the parts Benjamin called not canonical.

### The table

- Outer: `flex w-full flex-col gap-2.5 overflow-auto` (`dt/data-table.tsx:73`); on a page, `min-h-0 flex-1` inside
  `flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9` (`items/ItemsPage.screen.tsx:266-267`).
- Frame: `isolate rounded-md border`, and with `stickyHeader` `min-h-0 scroll-pt-10 overflow-auto ... [&>[data-slot=table-container]]:overflow-visible` (`dt/data-table.tsx:79-82`).
- Table: `table-fixed` with a CSS variable per column for width and pin offset (`dt/data-table.tsx:111`,
  `dt/data-table-utils.ts:594-614,640-652`); `w-full caption-bottom text-sm` (`ui/components/table.tsx:8`).
- Sticky header: `sticky top-0 z-30 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0`
  (`dt/data-table.tsx:131`).
- The hairline grid is the kit's: a row `border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted`
  (`ui/components/table.tsx:36`); a heading `h-9 border-l px-2 text-left align-middle font-normal whitespace-nowrap text-muted-foreground first:border-l-0 ...`
  (`:51`); a cell `border-l p-2 align-middle whitespace-nowrap first:border-l-0 ...` (`:64`). No zebra.
- A heading that is a menu has no padding of its own: `has-[>[data-slot=dropdown-menu-trigger]]:p-0`
  (`dt/data-table.tsx:164`). The trigger fills it: `flex h-full min-h-9 w-full min-w-0 items-center justify-between gap-1.5 px-2 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-[state=open]:bg-accent rtl:flex-row-reverse [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground`
  (`dt/data-table-column-header.tsx:115`). The menu: `w-36 min-w-(--radix-dropdown-menu-trigger-width)`, `sideOffset={0}`
  (`:140-141`). The unit line: `truncate text-xs font-normal text-muted-foreground` (`:131`).
- A pinned cell: `overflow-hidden bg-background transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-has-aria-expanded/row:bg-[...] group-data-[state=selected]/row:bg-muted`,
  sticky with `z-index: 20` (`dt/data-table.tsx:176`, `dt/data-table-utils.ts:585-591`). Unpinned: `overflow-hidden`.
- Empty row: `h-24 text-center whitespace-normal` across every visible column (`dt/data-table.tsx:194-197`).

### Phone cards

- Region `relative min-h-0 flex-1 overflow-y-auto border-y` (`dt/data-table-cards.tsx:59`); a card
  `flex flex-col gap-1 border-b px-4 py-3 sm:px-9` (`:68`); its heading `font-semibold break-words` (`:70`); lines
  `grid grid-cols-label-value items-center gap-x-3 gap-y-1 text-sm` (`:74`), the label `text-muted-foreground`; row
  buttons `flex flex-wrap gap-2 pt-1` (`:90`).

### Where the experiment differs today

| Part | Today | Experiment at slice 2 |
| --- | --- | --- |
| Toolbar | two groups, `p-1`, View last | one wrapping row, `flex flex-wrap items-center gap-2` (`exp/primitives/Toolbar.component.tsx:39`) |
| Button size | default (h-9) outline | Sort `outline sm`; chips, headings and Clear `ghost sm` |
| Heading | a full-cell trigger, `ChevronsUpDown` | a ghost button in a padded cell, arrows and a number |
| Frame | rounded border, its own scroll, sticky header, `table-fixed` widths | the bare kit `Table` in a `section` with `gap-3` (`exp/primitives/Table.component.tsx:55-59,225-230`) |
| Filters | faceted triggers with badges, the Filter menu | chips of sentences with an `X`, a popup of `NativeSelect`, `Checkbox`, `ToggleGroup` and plain `Input` |
| Sort | Faceted field, `Select` direction, drag | ordered list, direction words, `NativeSelect` |
| Empty row | centred, `h-24` | left-aligned, normal height |
| Refused cell | none (the server refuses before) | red tint `bg-danger text-danger-foreground` (`exp/primitives/Table.component.tsx:125`), a new feature to keep |

## (4) Order to carry the files

Smallest dependency first. Each step can be seen on screen before the next.

1. **Nothing to copy for the shadcn parts.** Import `faceted`, `sortable`, `select`, `command`, `calendar`, `slider`,
   `dropdown-menu`, `popover`, `table`, `badge`, `separator`, `button`, `input`, `input-group`, `label`, `skeleton`
   from `@inventory/ui` as they are.
2. **Pure helpers** from `dt/data-table-utils.ts` and `dt/format.ts`: the operator words (today's, mapped to the
   port's leaves), `formatDate`, `getRangeStep`, `getRangeFilterBounds`, `getValidRangeFilterBounds`, the date label,
   the column style and layout style rewritten over plain values. Import `boundsDraft` and `oneTimer` from
   `dt/data-table-state.ts` (atoms only).
3. **`DataTableFacetedFilter`** (160 lines, contract `selected` and `onChange`). It brings the quick facets, counts,
   badges and Clear at once. It needs the interpreter's facets: values with counts over the rows the other filters
   leave.
4. **`DataTableColumnHeader`** (192 lines): Asc, Desc, Hide, the chevrons, the unit line.
5. **`DataTable`** (287 lines) as frame, header, body and cell over the resolved columns, with widths, pins and the
   sticky header. This needs the view atom (order, widths, hidden, pinned) from
   [a core of our own](../decisions/2026-12-04-a-core-of-our-own-in-atoms.md). It replaces `exp/primitives/Table.component.tsx`'s grid.
6. **`DataTableViewOptions`** (107 lines) on the view atom's hidden columns.
7. **`DataTableToolbar`** (264 lines) with Reset, and `TableSearch` with its prop narrowed to `Searched`.
8. **`DataTableRangeFilter`** (159), **`DataTableSliderFilter`** (321) and **`DataTableDateFilter`** (198): the number
   and day controls. The slider needs min and max from the interpreter.
9. **`DataTableSortMenu`** (395 lines, drag through `Sortable`) on `tableQuery.orderBy`.
10. **`DataTableFilterMenu`** (750 lines), last of the controls: it composes the range filter, the faceted list, the
    calendar and the selects, and reads and writes the port's tree.
11. **`DataTableCards`** (102 lines) and the phone branch, with `TableSkeleton`'s cards.
12. **The address codec**, derived from `TableQuery`'s schema, when the controls are in place.

Not carried: `dt/data-table-pagination.tsx` (the footer goes), `dt/data-table-records.tsx`, and the engine files
`dt/data-table-features.ts`, `-filters.ts`, `-config.ts`, `-parsers.ts`, `-types.ts`, `-state.ts` (except its two
atoms) and `ui/hooks/use-data-table.ts`.

## What this leaves open

- The chips. [Chips join by one switch](../../../decisions/2026-12-04-chips-join-by-one-switch.md) is answered with a
  bar of chips and one all/any switch; today's table has no chips, and its join is the Select in the Filter menu's
  second row. [Today's components, our engine](../decisions/2026-12-04-todays-components-our-engine.md) says slice
  2's chips are replaced. The two read differently: whether chips stay beside today's Filter menu, and where the one
  switch sits, is Benjamin's.
- A heading's "Filter…" item is slice 2's, not today's. The decision's reading keeps today's controls and adds what
  Signalt adds; whether "Filter…" counts as an addition is not settled.
- Sorting from a heading: today it puts the column first and keeps the other keys; slice 2's `sortOnly` replaces the
  sort. Today's behaviour is the one to keep under the decision.
- Facet counts change meaning for `ListTable` callers (all rows today) and for Items (the organization today) once
  they move: the decision on counts says so for Items; the lists are not named in it.
- The thirteen data types against today's five variants: Boolean to the yes/no facet; Byte to Decimal to the slider
  and the number operators; String with listed values to the facet; String to text; Date and Timestamp to the
  calendar; Array to "has" (today has no list filter); Struct to none. Timestamp has no filter in today's table; Items'
  `createdAt` is sortable only (`items/ItemsTable.data.ts:32`).

## Not checked

- Nothing was run or seen on screen; no test was run. The look is read from class strings.
- `sortable.tsx`, `command.tsx`, `calendar.tsx`, `dropdown-menu.tsx` and `select.tsx` were read for their imports and
  classes, not line by line.
- `dt/data-table-filters.ts`, `-parsers.ts`, `-state.ts` and `ui/hooks/use-data-table.ts` were read in part (the
  facet model, the operators' matching, the address writers, the typing pause).
- The assistant (`TableAssistant`) and the review region's use of the same components were not read.
