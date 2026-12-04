---
type: Research
title: "How the Signalt table is built"
description: "Source audit of Signalt’s installable record grid, dashboard integrations, and interaction patterns."
---

## Installable grid and dashboard

The shadcn manifest installs a 14-file source bundle into `components/record-table/` in the receiving project. The local standalone example imports the registry copy. The dashboard route mounts Workbook with the showcase snapshot, and Workbook imports the table from `@/components/records/record-table/record-table`. Runtime, live demo and assistive technology testing were not checked. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry.json:6-88`, `~/YeeBois/references/ui-inspiration/Table/app/table/demo.tsx:15-23`, `~/YeeBois/references/ui-inspiration/Table/app/dashboard/tabeller/[id]/page.tsx:1-16`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:135-146`.

Line counts from `wc -l registry/record-table/*` in the source checkout, 3,609 total.

| Registry file | Lines | Job |
| --- | ---: | --- |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/cells.tsx:11` | 83 | Supplies domain, avatar, person and tag display parts. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/drag-select.ts:37` | 178 | Handles checkbox-column range selection with pointer and Shift-click. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:37` | 219 | Renders the filter editor and active-filter chips. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/footer.tsx:20` | 110 | Renders the per-column Calculate menu and result. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/header.tsx:42` | 205 | Renders header actions, reorder grips and the restore-hidden menu. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/hooks.ts:8` | 56 | Provides controlled-state and input-environment helpers. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:13` | 167 | Implements predicates, aggregation and formatting/input utilities. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/option-picker.tsx:40` | 107 | Presents a searchable single-value combobox. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/parts.tsx:17` | 165 | Provides grid icons, default cells, row checks and the text editor. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:13` | 1,041 | Defines the grid and popup theme and interaction styling. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:97` | 855 | Composes the grid, its state, and caller-provided slots and callbacks. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:63` | 135 | Adapts the UI SDK column reorder controller and announces movement. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:10` | 159 | Declares the column, cell, filter, sort, menu and component contracts. |
| `~/YeeBois/references/ui-inspiration/Table/registry/record-table/virtual.tsx:43` | 129 | Adapts the UI SDK virtualizer to semantic table rows. |

`diff -qr registry/record-table components/records/record-table` reports differences in all ten shared files and four registry-only files. Reviewing the unified diffs shows shared grid behavior, with comments, imports and small wording differences, including the filter’s empty picker prompt and reorder announcements. The dashboard uses shared hooks in `lib/hooks`, its sibling picker and cells, and `records.css` with tokens from the shell. The registry bundles equivalent helpers, picker, display parts and scoped CSS. The dashboard cell module adds fresh-value tint and enrichment states. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:46-49`, `~/YeeBois/references/ui-inspiration/Table/components/records/record-table/record-table.tsx:46-49`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:119`, `~/YeeBois/references/ui-inspiration/Table/components/records/record-table/filters.tsx:119`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:48-60`, `~/YeeBois/references/ui-inspiration/Table/components/records/record-table/reorder.ts:48-60`, `~/YeeBois/references/ui-inspiration/Table/components/app-shell/shell.css:17-49`, `~/YeeBois/references/ui-inspiration/Table/components/records/cells/index.tsx:96-150`.

| Dashboard area | Responsibility |
| --- | --- |
| `~/YeeBois/references/ui-inspiration/Table/components/records/record-table/record-table.tsx:97`, `~/YeeBois/references/ui-inspiration/Table/components/records/company-sheet.tsx:529`, `~/YeeBois/references/ui-inspiration/Table/components/records/cells/index.tsx:96` | Grid copy, company record content, shared picker and company/enrichment presentation. |
| `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:294`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2409-2506` | Dashboard state and composition, column definitions, job orchestration, row actions, toolbars and detail panels. |
| `~/YeeBois/references/ui-inspiration/Table/components/page/table-page.tsx:31-57` | Reusable page, toolbar, stage and action-bar layout. |
| `~/YeeBois/references/ui-inspiration/Table/components/flow/flow.tsx:131-208`, `~/YeeBois/references/ui-inspiration/Table/components/flow/flow.tsx:252`, `~/YeeBois/references/ui-inspiration/Table/components/flow/step-sheet.tsx:44` | Automation overview, editor, steps and caps. |
| `~/YeeBois/references/ui-inspiration/Table/components/sheet/sheet.tsx:106-185`, `~/YeeBois/references/ui-inspiration/Table/components/sheet/sheet.tsx:349-454` | Reusable expandable sheet, scroll body, tabs and overflow handling. |
| `~/YeeBois/references/ui-inspiration/Table/components/chat/chat.tsx:69-171`, `~/YeeBois/references/ui-inspiration/Table/components/chat/chat.tsx:199-263`, `~/YeeBois/references/ui-inspiration/Table/components/chat/chat.tsx:359`, `~/YeeBois/references/ui-inspiration/Table/components/chat/mock.ts:19` | Chat layout, messages, Markdown, traces, prompt and scripted transport used by the product assistant. |
| `~/YeeBois/references/ui-inspiration/Table/lib/data/workbook-view.ts:40`, `~/YeeBois/references/ui-inspiration/Table/lib/data/workbook-actions.ts:19-29`, `~/YeeBois/references/ui-inspiration/Table/lib/showcase/store.ts:52-93`, `~/YeeBois/references/ui-inspiration/Table/README.md:66-81` | Workbook payload, action stand-ins, static demo data and credit balance. Register, crawl, data and integration actions simulate the production backend. |
| `~/YeeBois/references/ui-inspiration/Table/lib/workbook/flow.ts:29-54`, `~/YeeBois/references/ui-inspiration/Table/lib/workbook/flow-read.ts:639`, `~/YeeBois/references/ui-inspiration/Table/lib/workbook/run-if.ts:8-43`, `~/YeeBois/references/ui-inspiration/Table/lib/credits/catalog.ts:139-173` | Automation model, flow description parsing, conditional runs and credit rules. |

## Column and component contracts

Verbatim from `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:10-19` and `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:36-57`.

```ts
export type ColumnType =
  | "text"
  | "number"
  | "currency"
  | "domain"
  | "person"
  | "tag"
  | "date"
  | "boolean"
  | "enrichment"

export type RecordColumn<T> = {
  id: string
  header: string
  icon?: IconT
  type: ColumnType
  accessor: (row: T) => CellValue
  width?: number
  editable?: boolean
  aggregate?: Aggregate
  /** Options for tag and person columns; gives a searchable picker when editing. */
  options?: ColumnOption[]
  /** Custom rendering of the cell. Default follows `type`. */
  cell?: (row: T) => ReactNode
  /** Number format for number/currency and sums. */
  format?: (value: number) => string
  /** Extra content on the right of the column header, e.g. a run button. */
  headerAddon?: ReactNode
  /** Extra <MenuItem>s at the bottom of the column menu, e.g. "Run column". */
  menuItems?: ReactNode
  /** Keyboard and validation when editing. Default follows `type`. */
  inputType?: InputKind
}
```

The accessor returns `string | number | boolean | null | undefined`. Options are `{ value: string; label?: string; tone?: TagTone }`. The closest built-in type to link is `domain`, rendered as a span chip. A caller can render its own link through `cell`. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:10-56`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/cells.tsx:11-21`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/parts.tsx:37-70`.

| RecordTable props | Contract |
| --- | --- |
| `data`, `getRowId`, `columns` | Required rows, string ID accessor and column definitions. |
| `selection`, `defaultSelection`, `onSelectionChange` | Selected row IDs. |
| `activeCell`, `defaultActiveCell`, `onActiveCellChange` | Active `{ rowId, columnId }` or null. |
| `onCellCommit`, `onRowOpen`, `onCellOpen`, `openRowId` | Commit a string or boolean, open a row, open a non-editable cell, highlight the open row. |
| `rowMenu`, `cellStatus`, `empty`, `onColumnFilter`, `addColumn` | Caller menu items, saving/saved status by cell, empty content, filter-action interception and trailing header control. |
| `columnOrder`, `defaultColumnOrder`, `onColumnOrderChange` | Column ID order. |
| `hiddenColumns`, `defaultHiddenColumns`, `onHiddenColumnsChange` | Hidden column IDs. |
| `sort`, `defaultSort`, `onSortChange` | One column and direction, or null. |
| `filters`, `defaultFilters`, `onFiltersChange` | Array of column filters. |
| `className`, `"aria-label"`, `children` | Root class, grid label, and slots. |

Props evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:59-159`. Slot children are `RecordTable.Toolbar`, `RecordTable.HeaderExtra` (a column ID to node function) and `RecordTable.Footer` (an extra body row above Calculate). Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:82-91`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:243-251`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:516-536`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:735-758`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:851-855`.

### Dispatch by type

`parts.tsx` owns the default renderer via an early custom-cell return, a boolean branch and a type switch. `cells.tsx` contains display primitives. `record-table.tsx` chooses the editor and `logic.ts` owns default input kinds and operators. `footer.tsx` gates numeric aggregates, and `logic.ts` computes the chosen aggregate via a switch. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/parts.tsx:37-70`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:359-381`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:691-725`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:13-61`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:134-164`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/footer.tsx:41-52`.

| Type | Default renderer | Editable default | Filter operators | Calculate menu |
| --- | --- | --- | --- | --- |
| text | Truncated text | Text input | contains, notContains, empty, notEmpty | Common |
| number | Right-aligned, formatted number | Decimal keyboard | gt, lt, eq, empty, notEmpty | Common + sum, avg, min, max |
| currency | Same numeric renderer, caller can supply currency format | Decimal keyboard | gt, lt, eq, empty, notEmpty | Common + sum, avg, min, max |
| domain | Bordered domain chip | Text input with URL keyboard | contains, notContains, empty, notEmpty | Common |
| person | Initial avatar and name | Person picker with options, otherwise text | is, isNot, empty, notEmpty | Common |
| tag | Neutral pill with colored dot from option tone | Tag picker with options, otherwise text | is, isNot, empty, notEmpty | Common |
| date | Truncated text | Text input | contains, notContains, empty, notEmpty | Common |
| boolean | Tick or cross with True or False, from truthiness | Immediate toggle | isTrue, isFalse | Common |
| enrichment | Truncated text unless caller overrides | Text input if marked editable, otherwise open callback | contains, notContains, empty, notEmpty | Common |

Common means none, count, empty, filled and percentFilled. For any editable non-boolean column, supplied options choose a picker and `inputType` can override the default keyboard for a text editor. A non-editable cell calls `onCellOpen` when activated for edit. Text input commits a string even when the keyboard is numeric, and date has no date parser. Sort is shared across all types and uses accessor values, with blanks last in either direction, subtraction for two numbers, and Norwegian `localeCompare("nb")` on the string values otherwise. There is one active sort at a time, with ascending, descending and clear actions. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:13-39`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:224-238`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:255-281`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:359-381`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:691-725`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/footer.tsx:41-52`.

## Filters and totals

The model is `ColumnFilter = { id: string; columnId: string; operator: FilterOperator; value: string }`, where `FilterOperator` is `"contains" | "notContains" | "is" | "isNot" | "gt" | "lt" | "eq" | "empty" | "notEmpty" | "isTrue" | "isFalse"`. `valueless` contains the two blank checks and two boolean checks. Active filters combine with AND, even on the same column. Blank search text is ignored for operators that need a value, and unknown column IDs pass through. The matcher lowercases text, trims the query and strips whitespace and commas when parsing numeric thresholds. Numeric comparisons require a numeric row value. `isFalse` matches any value other than literal `true`, including blanks. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:66-84`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:55-99`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:255-266`.

The column menu anchors a filter popover unless the caller returns true from `onColumnFilter`. The form shows an operator select and a text/numeric field or searchable single-value picker, with late numeric validation. Applying appends or replaces by filter ID. Chips show the column, operator and value, with edit, remove and Reset. Picker options come from `column.options`, with no derivation or counts from rows. Workbook’s stage options come from the fixed `faser` list. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:224-234`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:776-818`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:51-163`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:168-219`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/option-picker.tsx:64-103`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1768-1775`.

Calculate uses all filtered rows supplied to the grid, including offscreen rows. Selection of an aggregate is a local per-column override, then `column.aggregate`, then count for the first column and none elsewhere. Count includes blanks. Empty means null, undefined or empty string. Percent filled rounds to a whole percent and shows 0% for zero rows. Numeric measures use number values, return an em dash when none exist, and round to one decimal before applying `col.format` or en-US number formatting. No row grouping was found in either grid or the workbook (`rg -n 'groupBy|grouping|facet|onResize|columnSizing|setColumnWidth' registry/record-table components/{records,workbook}`, no matches). The row pipeline is filtering and one sort over a flat list. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/footer.tsx:41-96`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:105-108`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:134-164`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:255-281`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:753-758`.

## Interaction and accessibility

- **Columns.** The selection column is sticky at left 0 and the first declared data column is sticky at left 32. The pinned data column cannot be hidden or moved. Other columns hide through the header menu and return through a trailing hidden-columns menu. Visible reorder keeps hidden IDs in their prior slots. Menu move-left/right, pointer drag with preview and edge auto-scroll, and keyboard grab/move/drop/cancel all exist. Width is a column prop, with a 150px default and 32px selection column. The header actions and props contain no resize or user-configurable pinning controls. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:175-209`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:224-238`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:417-445`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:449-513`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/header.tsx:33-42`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/header.tsx:89-161`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:3-10`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:76-101`.
- **Selection.** Row checkboxes toggle row IDs. The header checkbox is tri-state and adds or removes the currently filtered IDs, keeping other IDs. Shift-click selects the range from the last pointer anchor. Mouse drag in the checkbox column applies the start row’s toggled state across a range, uses frame-coalesced hit testing and edge auto-scroll, and previews locally before one parent commit. Range operations rebuild IDs from the current display list, so they can drop off-filter selections. Touch bypasses drag selection to preserve scrolling. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:283-300`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:449-464`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:570-586`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/drag-select.ts:44-174`.
- **Context menu.** A caller supplies menu items. The UI SDK trigger owns positioning and the long-press interaction described by the source. Right-click and Shift+F10 or the menu key resolve the row and optional column. The target is the clicked row or the selected rows in the current display when that row is selected. Header, empty space and text inputs are bypassed by the context capture. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/drag-select.ts:12-18`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:86-97`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:120-124`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:302-328`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:827-846`.
- **Inline editing.** Click opens or edits a cell. F2 and Enter activate edit/open, except Enter in the first data column opens the record when configured. Space toggles boolean, and a printable key can start an edit for text, number, currency, domain and date. Enter or blur commits text, Escape cancels, and Tab commits and moves right. A picker commits on selection and dismisses on close. The caller owns applying the value and can provide a delayed saving dot and animated saved check. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:359-415`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:613-725`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/parts.tsx:108-162`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:109-114`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:939-1025`.
- **Grid focus and announcements.** A native table carries `role="grid"`, row/column counts and indices, labels and selection flags. Roving tabindex applies to data-cell buttons. Arrow keys move through cells, Home/End reach the ends of a row, and focus scrolls the virtual row into view then focuses the mounted button. Checkboxes and header controls have their own labels. Headers use `aria-sort` and grips provide instructions and state. Reorder supplies text for grab, move, drop and cancel. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:341-357`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:390-415`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:430-436`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:557-627`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:823-826`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/header.tsx:78-97`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:48-60`.
- **Row virtualization.** UI SDK core `createVirtualizer` does range computation. Signalt’s wrapper keeps the active row, estimates fixed 32px rows or 44px on coarse pointers, overscans six and renders up to 40 fallback rows before measurement. Only `VirtualRows` subscribes to item changes. It renders semantic rows and aria-hidden top and bottom spacers. Columns are all rendered for a mounted row. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/virtual.tsx:12-129`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:329-357`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:547-733`.
- **Record sheet.** The grid supplies row activation and open-row highlighting. Workbook opens its company sheet, can switch records or cell details with j/k and with arrow keys inside the sheet, and keeps the active record tab across rows. The reusable sheet provides expansion, Escape handling and overflow tabs. It moves focus into the panel on open and can restore focus to the opener on close. Company content adds editable fields, KPIs, overview, activity, signals, team, emails, notes, tasks and files tabs. Workbook inserts an enrichment tab with per-value sources and reruns. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:557-568`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:635-647`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1068-1137`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2010-2095`, `~/YeeBois/references/ui-inspiration/Table/components/records/company-sheet.tsx:274-407`, `~/YeeBois/references/ui-inspiration/Table/components/records/company-sheet.tsx:574-810`, `~/YeeBois/references/ui-inspiration/Table/components/sheet/sheet.tsx:106-185`, `~/YeeBois/references/ui-inspiration/Table/components/sheet/sheet.tsx:349-454`.

## State and pure logic

Selection, active cell, order, hidden columns, sort and filters each use `useControllableState`. A defined value prop (including null) controls the value. Otherwise the default seeds local state. The setter skips equal values by `Object.is`, updates internal state in uncontrolled mode and invokes the change callback in either mode. Defaults are declared order, empty arrays and null active/sort. The root itself still filters and sorts the rows it receives in either mode. Draft selection, editing, aggregates, filter controller and menu target live locally. Filter-editor draft, text-editor input, reorder and virtualization have local lifetimes. Workbook controls order, hidden IDs and selection at the grid boundary, and has a separate toolbar search/view/sort over the rows supplied to the grid. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/hooks.ts:28-56`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:97-173`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:255-302`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:51-58`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/parts.tsx:119-127`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:76-134`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/virtual.tsx:51-75`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1003-1060`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2409-2423`.

Hook call-site line counts use `rg -c "\b${hook}(<.*>)?\(" "$file"` for each of `useState useEffect useMemo useRef useCallback`, with a no-match count of zero. The command was run over the registry files, the dashboard grid counterparts, product cell/picker files and shared hooks from the source checkout. Dashboard counts agree for the shared grid files.

| File | useState | useEffect | useMemo | useRef | useCallback |
| --- | ---: | ---: | ---: | ---: | ---: |
| cells.tsx | 0 | 0 | 0 | 0 | 0 |
| drag-select.ts | 0 | 2 | 0 | 3 | 0 |
| filters.tsx | 4 | 0 | 0 | 0 | 0 |
| footer.tsx | 0 | 0 | 0 | 0 | 0 |
| header.tsx | 0 | 0 | 0 | 0 | 0 |
| hooks.ts | 1 | 0 | 0 | 0 | 1 |
| logic.ts | 0 | 0 | 0 | 0 | 0 |
| option-picker.tsx | 0 | 1 | 0 | 2 | 0 |
| parts.tsx | 1 | 1 | 0 | 2 | 0 |
| record-table.css | 0 | 0 | 0 | 0 | 0 |
| record-table.tsx | 5 | 0 | 3 | 1 | 0 |
| reorder.ts | 1 | 3 | 0 | 0 | 0 |
| types.ts | 0 | 0 | 0 | 0 | 0 |
| virtual.tsx | 1 | 1 | 1 | 0 | 0 |
| `~/YeeBois/references/ui-inspiration/Table/components/records/cells/index.tsx` | 2 | 0 | 0 | 0 | 0 |
| `~/YeeBois/references/ui-inspiration/Table/components/records/option-picker.tsx` | 0 | 1 | 0 | 2 | 0 |
| `~/YeeBois/references/ui-inspiration/Table/lib/hooks/use-controllable-state.ts` | 1 | 0 | 0 | 0 | 1 |
| `~/YeeBois/references/ui-inspiration/Table/lib/hooks/touch.ts` | 0 | 0 | 0 | 0 | 0 |

The root also calls `useId` and the two adapters use `useSyncExternalStore`. `logic.ts` imports types only and contains no React. Its exported helpers are pure for read-only columns and callbacks. Its exported sets/maps are ordinary JS values, including the mutable `valueless` set. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:172-173`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:129-134`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/virtual.tsx:97-102`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:1-167`.

| Logic export | Signature or value |
| --- | --- |
| `inputPropsFor` (line 13) | `(kind: InputKind) =>` literal union of `{ type: "email", inputMode: "email" }`, `{ type: "tel", inputMode: "tel" }`, `{ type: "text", inputMode: "url" \| "numeric" \| "decimal" }` or `{ type: "text" }`. |
| `kindOf` (30) | `(c: { type: ColumnType; inputType?: InputKind }) => InputKind` |
| `operatorsFor` (55) | `(t: ColumnType) => FilterOperator[]` |
| `matches` (69) | `<T>(row: T, col: { type: ColumnType; accessor: (row: T) => CellValue }, f: ColumnFilter) => boolean` |
| `cx` (103) | `(...c: (string \| false \| undefined \| null)[]) => string` |
| `isNum` (106) | `(t: ColumnType) => boolean`, true for number or currency. |
| `isEmpty` (107) | `(v: CellValue) => boolean`, true for null, undefined or empty string. |
| `textEditable` (109) | `(t: ColumnType) => boolean`, true for text, number, currency, domain or date. |
| `aggregate` (134) | `<T>(kind: Aggregate, col: RecordColumn<T>, rows: T[]) => string \| null` |
| `parseNumber` (166) | `(s: string) => number` |
| Data exports (41, 62, 105, 116, 127) | `opLabel: Record<FilterOperator, string>`, `valueless: Set<FilterOperator>`, `nb: Intl.NumberFormat`, `aggLabel` and `aggShort: Record<Aggregate, string>`. |

## Dependencies and visual system

The manifest pins UI SDK React and core to `0.1.0-beta.17`. React supplies menus, context triggers, popovers and their controller, scroll area, combobox, select, field/error, input and checkbox. Core supplies `createReorder` and `createVirtualizer`. Hugeicons supplies the icon definitions and React renderer. The registry imports `@fontsource-variable/inter`. The dashboard loads Inter from Next’s font API at the app layout. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry.json:11-17`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:19-49`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/parts.tsx:5-14`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:5-20`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/option-picker.tsx:13-20`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:12-17`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/virtual.tsx:12-23`, `~/YeeBois/references/ui-inspiration/Table/app/layout.tsx:1-8`, `~/YeeBois/references/ui-inspiration/Table/app/layout.tsx:43-45`.

The 1,041-line registry CSS defines tokens on `.rec-root, .rec-pop` and overrides them under `.dark`. Values below are OKLCH arguments unless marked otherwise. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:13-84`.

| Token | Light | Dark |
| --- | --- | --- |
| --surface | 1 0 0 | 0.23 0.003 85 |
| --surface-3 | 0.946 0.005 85 | 0.296 0.005 85 |
| --border | 0.928 0.007 85 | 0.289 0.005 85 |
| --border-strong | 0.88 0.01 85 | 0.345 0.006 85 |
| --text | 0.227 0.004 85 | 0.937 0.007 85 |
| --text-2 | 0.447 0.01 85 | 0.764 0.01 85 |
| --text-3 | 0.515 0.012 85 | 0.674 0.011 85 |
| --text-4 | 0.628 0.013 85 | 0.532 0.01 85 |
| --on-accent | 1 0 0 | 0.217 0.003 85 |
| --green | 0.503 0.102 156.4 | 0.717 0.119 157.3 |
| --red | 0.524 0.156 29.2 | 0.7 0.15 29.2 |
| --grid | 0.94 0.005 85 | 0.27 0.004 85 |
| --row-hover | 0.975 0.004 85 | 0.245 0.003 85 |
| --row-selected | 0.965 0.015 255 | 0.27 0.03 255 |
| --chip-bg | 0.955 0.005 85 | 0.29 0.005 85 |
| --chip-border | 0.88 0.01 85 | 0.38 0.006 85 |
| --focus | 0.56 0.17 255 | 0.68 0.15 255 |
| --focus-ring | 0.227 0.004 85 / 0.55 | 0.937 0.007 85 / 0.6 |
| --hue-blue | 0.6 0.14 255 | 0.7 0.13 255 |
| --hue-violet | 0.58 0.15 300 | 0.7 0.14 300 |
| --hue-amber | 0.72 0.14 75 | 0.78 0.13 75 |
| --hue-teal | 0.6 0.1 190 | 0.72 0.1 190 |
| --hue-green | 0.6 0.12 156 | 0.72 0.12 156 |
| --hue-gray | 0.66 0.01 85 | 0.6 0.01 85 |
| --shadow-color | 0.227 0.01 85 | 0 0 0 |
| --shadow-pop | 12px/32px and 2px/6px shadows, one-pixel border | 12px/32px black shadow at 50% and one-pixel border |
| --ease-out | cubic-bezier(0.32, 0.72, 0, 1) | Inherited from base |

The grid is dense and flat. Inter body text is 13px, shared base 13.5px, popup panels 13px, popup labels 11px and extra headers 11.5px. Rows and sticky headers are 32px, the extra header 24px, and coarse-pointer rows and headers 44px with 16px inputs. One-pixel right and bottom grid lines meet square cells. Header text is muted and medium weight on the same surface as the body. Hover changes the row surface, selection tints the row blue, and the active cell gets a separate one-pixel blue outline. Tabular numerals align right. Tags use a neutral 4px-radius pill with a colored dot, domains a 999px-radius outline chip, editors 4px, checkboxes 3px and menus 8px. Evidence: `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:47-53`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:99-121`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:164-292`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:350-406`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:462-562`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:739-749`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:826-855`.

## Enrichment and automation

- **Runs and conditions.** Workbook injects a header play button, run-empty and run-all menu items, conditional setup and auto-run setup. Run-empty selects idle/error cells, then applies the configured condition. Product cell rendering supplies waiting, running, value, empty and error states, fresh-change tint and source provenance. The generic boundary is the accessor, custom renderer, header addon, menu items and cell-open callback. Evidence: `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1548-1575`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1791-1919`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/model.ts:40-100`, `~/YeeBois/references/ui-inspiration/Table/components/records/cells/index.tsx:96-156`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:36-57`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:115-117`.
- **Coverage.** Workbook uses its full row state for fill percentage, with running progress and a brief Done state in the coverage component. The grid exposes a generic per-column extra header row. Calculate’s percent-filled aggregate is a separate grid feature over the filtered rows. Evidence: `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:648-686`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1933-1949`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2480-2483`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/ui.tsx:86-134`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:516-536`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:153-154`.
- **Waterfall and credits.** The product sheet orders and toggles provider sources, configures stop on first result and run on new rows, and accepts a credit cap. Workbook saves and runs Email and opens per-cell source traces. The deterministic demo resolver marks disabled and skipped sources, misses and the successful provider. Credit actions and pricing live outside the table. The demo reservation action admits all requested rows with zero reserved credits, then charging deducts the priced outcomes from the showcase balance. Evidence: `~/YeeBois/references/ui-inspiration/Table/components/workbook/waterfall-config.tsx:87-226`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/model.ts:273-278`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/model.ts:289-334`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1317-1350`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2096-2121`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/cell-details.tsx:45-176`, `~/YeeBois/references/ui-inspiration/Table/lib/credits/actions.ts:16-42`, `~/YeeBois/references/ui-inspiration/Table/lib/credits/catalog.ts:150-173`, `~/YeeBois/references/ui-inspiration/Table/lib/showcase/store.ts:74-91`.
- **Ask.** Workbook mounts the assistant panel beside the grid. An external store controls opening it. The assistant uses scripted scenarios and a mock transport through the chat primitives, with callbacks to Workbook for actions on the table. Evidence: `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2396-2408`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/assistant/open-state.tsx:38-75`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/assistant/open-state.tsx:184`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/assistant/assistant.tsx:57-114`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/assistant/script.ts:64-102`, `~/YeeBois/references/ui-inspiration/Table/components/chat/mock.ts:19`.
- **Runs itself.** The flow UI presents signal inputs and ordered automation steps. Auto-run config applies to signal-added rows after activation and exposes weekly caps of 100, 500 or 2,000 credits. Workbook processes eligible rows when opened, tracks waiting rows and exposes conditional rules. This orchestration lives with Workbook and Flow, while the grid can render their statuses through ordinary slots. Evidence: `~/YeeBois/references/ui-inspiration/Table/components/flow/flow.tsx:131-208`, `~/YeeBois/references/ui-inspiration/Table/components/flow/flow.tsx:252`, `~/YeeBois/references/ui-inspiration/Table/lib/workbook/auto-run.ts:1-26`, `~/YeeBois/references/ui-inspiration/Table/lib/workbook/flow.ts:29-54`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1582-1699`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2774-2826`.

## Feature checklist

| Feature | Layer | Source |
| --- | --- | --- |
| Typed accessor and custom cell renderer | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:36-57` |
| Built-in numeric, boolean, domain, person and tag display | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/parts.tsx:37-70` |
| Single-column ascending/descending sort and clear | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:224-238` |
| Typed filter operators and local AND evaluation | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/logic.ts:55-99`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:255-266` |
| Filter form with numeric validation and external interception | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:51-163`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:224-234` |
| Searchable options from caller data | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/option-picker.tsx:64-103` |
| Filter chips, edit, remove and reset | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:168-219` |
| Per-column Calculate and numeric measures | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/footer.tsx:41-96` |
| Hide and restore columns | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/header.tsx:153-205` |
| Menu and pointer reorder with preview and auto-scroll | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/header.tsx:136-151`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:81-101` |
| Keyboard reorder and screen-reader messages | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:3-9`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/reorder.ts:48-60` |
| Fixed widths, sticky header and pinned leading columns | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:417-476`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:183-209` |
| Row checkboxes and tri-state select all | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:449-466`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:570-587` |
| Drag to select/deselect and Shift-click range | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/drag-select.ts:77-174` |
| Row context menu trigger and selection targeting | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:302-328`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:827-843` |
| Inline text, option-picker and toggle editing | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:359-381`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:691-725` |
| Saving dot and saved check | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:669-690` |
| Semantic grid, roving focus and cell navigation | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:341-415`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:430-436`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:589-627` |
| Row virtualization and hydration fallback | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/virtual.tsx:27-129` |
| Row-open chip, active sheet-row tint and cell-open callback | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:359-364`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:557-568`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:635-647` |
| Caller-supplied empty state | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:540-544` |
| Toolbar, extra header, trailing column and footer slots | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:501-536`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:735-758`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:773-776` |
| Light/dark tokens, touch sizing and reduced motion | table | `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:13-84`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:826-855`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.css:1024-1041` |
| Search, workbook views, toolbar filter and preset sort | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/toolbar.tsx:107-281` |
| Worksheet layout saving through demo actions | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:443-445`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2194-2197`, `~/YeeBois/references/ui-inspiration/Table/lib/data/workbook-actions.ts:19-27` |
| Add row count control | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2483-2505` |
| Add column and enrichment catalog | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1952-1985`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/model.ts:152-272` |
| Selection action bar and row deletion | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2508-2590` |
| Copy cell value, inspect, find similar and selected-row actions | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1428-1545` |
| Company sheet details and cross-row navigation | product | `~/YeeBois/references/ui-inspiration/Table/components/records/company-sheet.tsx:574-810`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1068-1137` |
| Run empty or all cells in a column | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1548-1575`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1837-1883` |
| Per-row and bulk enrichment runs | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1465-1483`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2523-2535` |
| Run-if conditions | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1884-1907`, `~/YeeBois/references/ui-inspiration/Table/lib/workbook/run-if.ts:8-43` |
| Fill coverage, run progress and Done | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1933-1949`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/ui.tsx:86-134` |
| Cell enrichment state, provenance, change tint and trace | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1808-1831`, `~/YeeBois/references/ui-inspiration/Table/components/records/cells/index.tsx:96-156`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/cell-details.tsx:45-176` |
| Waterfall source ordering, toggles, stop and budget | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/waterfall-config.tsx:87-226` |
| Credit balance, reservation interface and simulated charges | product | `~/YeeBois/references/ui-inspiration/Table/lib/credits/actions.ts:16-42`, `~/YeeBois/references/ui-inspiration/Table/lib/showcase/store.ts:74-91` |
| Ask column assistant | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/assistant/assistant.tsx:57-114`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/assistant/open-state.tsx:184` |
| Signal connections and new-row auto-run | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/signal-source.tsx:34`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1648-1699` |
| Automation flow steps, caps, templates and description | product | `~/YeeBois/references/ui-inspiration/Table/components/flow/flow.tsx:131-208`, `~/YeeBois/references/ui-inspiration/Table/components/flow/step-sheet.tsx:44`, `~/YeeBois/references/ui-inspiration/Table/components/flow/templates.tsx:43`, `~/YeeBois/references/ui-inspiration/Table/components/flow/describe.tsx:77` |
| CSV export and CRM destinations | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1411-1414`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:1519-1530` |
| Google Sheets export and automatic new-row sync control | product | `~/YeeBois/references/ui-inspiration/Table/components/workbook/export-popover.tsx:328-345`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/export-popover.tsx:456-459` |

## Questions this raises for Benjamin

1. **What should define filter options and counts?** Use counts computed from the current filtered dataset with the facet’s own filter removed (recommended because the option list can show what switching values would reveal), use counts from the entire dataset, or use static options like Signalt. Signalt’s picker reads column options and its AND evaluation filters returned rows. `~/YeeBois/references/ui-inspiration/Table/registry/record-table/filters.tsx:98-133`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:255-266`.
2. **What should Calculate summarize?** Summarize the full filtered result with domain-declared aggregates (recommended because the displayed result and total describe the same rows), summarize selected rows when any are selected, or expose a scope selector. Signalt sends the filtered row list to Calculate and offers numeric measures by type. `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:753-758`, `~/YeeBois/references/ui-inspiration/Table/registry/record-table/footer.tsx:41-52`.
3. **Where does record detail belong?** Use a reusable external sheet controlled by the screen (recommended because the grid can keep a stable row-open contract across record types), define record detail as a grid-owned slot, or defer the sheet and expose a row action. Signalt’s callback and open-row highlight work with Workbook’s separate sheet. `~/YeeBois/references/ui-inspiration/Table/registry/record-table/types.ts:114-119`, `~/YeeBois/references/ui-inspiration/Table/components/workbook/workbook.tsx:2063-2095`.
4. **When should row grouping enter the table?** Make grouping a domain-declared capability once a named view needs it (recommended because a view can define the grouping key and what its totals mean), ship generic grouping in the first grid, or keep rows flat for the first release. Signalt’s rows are a flat filtered and sorted list. `~/YeeBois/references/ui-inspiration/Table/registry/record-table/record-table.tsx:255-281`.
