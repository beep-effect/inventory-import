/**
 * The editable grid viewport, including its pinned columns, visible rows and scrolling behavior.
 *
 * **Details**
 *
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 2); no longer as its registry has it.
 * Its native Set moved to Effect's collections (collections:check, 2026-11-29): the read-only columns are a `HashSet`.
 * The viewport of one grid on screen is one instance, made for its `useId` (`viewportOf`): the insets it measures are
 * its atom, written by a ResizeObserver it starts from its own ref callbacks; where the last scroll left the rows is
 * recorded when the row virtualizer reports a change (after the commit a scroll makes); the virtualizers are handed to
 * the hook's boxes when the grid's element is attached and taken back when it is detached; the columns are measured
 * again a frame after the table's column state changes, while the element is attached. Each ref callback is an atom's
 * value for the viewport and the boxes it fills (`gridRefs`, `footerRefs`, running `gridRefFor`, `footerRefFor`), so a
 * draw handed another grid's boxes or another table attaches the element to them, and the old attachment's cleanup
 * empties only what it filled.
 *
 * The rule this file protects: what the rows and the header are given keeps its identity exactly while upstream's
 * memos did (`keepOne`), so a draw of the viewport draws no row whose props did not change.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { Column, HeaderGroup, RowData, TableState } from "@tanstack/react-table"
import { flexRender } from "@tanstack/react-table"
import type { Range, Virtualizer } from "@tanstack/react-virtual"
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual"
import { cn } from "cn"
import { Plus } from "lucide-react"
import * as React from "react"

// Local change: run the row-add Effect from the grid footer events.
// Local change: the page's one runtime is @beep/browser's (goals/ui-grammar, step 7), no longer the kit's own.
import { pageRuntime } from "@beep/browser/PageRuntime"

import { DataGridColumnHeader } from "@inventory/ui/components/data-grid/data-grid-column-header"
import { DataGridContextMenu } from "@inventory/ui/components/data-grid/data-grid-context-menu"
import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import { DataGridPasteDialog } from "@inventory/ui/components/data-grid/data-grid-paste-dialog"
import { DataGridRow, DataGridRowContext } from "@inventory/ui/components/data-grid/data-grid-row"
import { DataGridSearch } from "@inventory/ui/components/data-grid/data-grid-search"
import type { Keep } from "@inventory/ui/components/data-grid/data-grid-state"
import { drawnRefs, keepOne, refKey } from "@inventory/ui/components/data-grid/data-grid-state"
import type { ColumnWindow } from "@inventory/ui/components/data-grid/data-grid-types"
import {
  getColumnBorderVisibility,
  getColumnPinningStyle,
  getHeaderSizeVar,
  getWindowedColumns
} from "@inventory/ui/components/data-grid/data-grid-utils"
import type { useDataGrid } from "@inventory/ui/components/data-grid/use-data-grid"

const VIEWPORT_OFFSET = 1
const COLUMN_OVERSCAN = 2
const SCROLL_JUMP_EXIT_ROWS_PER_COMMIT = 2

interface DataGridProps<TData extends RowData>
  extends ReturnType<typeof useDataGrid<TData>>, Omit<React.ComponentProps<"div">, "dir"> {
  height?: number
  stretchColumns?: boolean
  actionBar?: React.ReactNode
}

/**
 * Browse and edit rows in a keyboard-navigable grid.
 *
 * @category constructors
 */
export function DataGrid<TData extends RowData>({
  table,
  dataGridRef,
  headerRef,
  footerRef,
  rowMapRef,
  rowVirtualizerRef,
  columnVirtualizerRef,
  rowVirtualizerOptions,
  dataGridBodyProps,
  columnSizeVars,
  dir,
  adjustLayout,
  height = 600,
  stretchColumns = false,
  actionBar,
  onRowAdd,
  className,
  ...props
}: DataGridProps<TData>) {
  return (
    <div data-slot="data-grid-wrapper" dir={dir} {...props} className={cn("relative flex w-full flex-col", className)}>
      {table.options.enableSearch && <DataGridSearch table={table} />}
      <DataGridContextMenu table={table} dataGridRef={dataGridRef} />
      <DataGridPasteDialog table={table} />
      <DataGridViewport
        table={table}
        dataGridRef={dataGridRef}
        headerRef={headerRef}
        footerRef={footerRef}
        rowMapRef={rowMapRef}
        rowVirtualizerRef={rowVirtualizerRef}
        columnVirtualizerRef={columnVirtualizerRef}
        rowVirtualizerOptions={rowVirtualizerOptions}
        dataGridBodyProps={dataGridBodyProps}
        columnSizeVars={columnSizeVars}
        dir={dir}
        adjustLayout={adjustLayout}
        height={height}
        stretchColumns={stretchColumns}
        onRowAdd={onRowAdd}
      />
      {P.isTruthy(actionBar) ? <DataGridActionBar table={table} actionBar={actionBar} /> : null}
    </div>
  )
}

interface ViewportInsets {
  readonly start: number
  readonly end: number
  readonly headerHeight: number
}

const EMPTY_VIEWPORT_INSETS: ViewportInsets = {
  start: 0,
  end: 0,
  headerHeight: 0
}

type DataGridViewportProps<TData extends RowData> = Pick<
  DataGridProps<TData>,
  | "table"
  | "dataGridRef"
  | "headerRef"
  | "footerRef"
  | "rowMapRef"
  | "rowVirtualizerRef"
  | "columnVirtualizerRef"
  | "rowVirtualizerOptions"
  | "dataGridBodyProps"
  | "columnSizeVars"
  | "dir"
  | "adjustLayout"
  | "onRowAdd"
> &
  Required<Pick<DataGridProps<TData>, "height" | "stretchColumns">>

/** What the latest draw of a viewport was given, for its ref callbacks, its range extractors and its listeners. */
interface ViewportDraw<TData extends RowData> {
  readonly table: DataGridProps<TData>["table"]
  readonly dataGridRef: DataGridProps<TData>["dataGridRef"]
  readonly headerRef: DataGridProps<TData>["headerRef"]
  readonly footerRef: DataGridProps<TData>["footerRef"]
  readonly rowVirtualizerRef: DataGridProps<TData>["rowVirtualizerRef"]
  readonly columnVirtualizerRef: DataGridProps<TData>["columnVirtualizerRef"]
  readonly centerColumns: ReadonlyArray<Column<DataGridFeatures, TData>>
  readonly rowSize: number
  readonly onRowAdd: DataGridProps<TData>["onRowAdd"]
}

/** Where the rows were when the last scroll was drawn, and whether they were pinned for a jump. */
interface CommittedScroll {
  readonly offset: number
  readonly isJumping: boolean
}

/** One viewport on screen: its boxes, its insets, its ref callbacks and handlers (made once) and what it keeps. */
interface Viewport<TData extends RowData> {
  readonly latest: React.RefObject<ViewportDraw<TData> | null>
  readonly virtualizers: React.RefObject<{
    readonly row: Virtualizer<HTMLDivElement, Element>
    readonly column: Virtualizer<HTMLDivElement, Element>
  } | null>
  readonly scroll: React.RefObject<CommittedScroll>
  readonly insets: Atom.Writable<ViewportInsets>
  readonly gridRefFor: (owner: GridAttachment<TData>) => ElementRef
  readonly footerRefFor: (footerRef: DataGridProps<TData>["footerRef"]) => ElementRef
  readonly onRowVirtualizerChange: (virtualizer: Virtualizer<HTMLDivElement, Element>) => void
  readonly onRowAdd: (event: React.MouseEvent<HTMLDivElement>) => void
  readonly onFooterCellKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void
  readonly keep: {
    readonly rowRangeExtractor: Keep<(range: Range) => number[]>
    readonly getRowKey: Keep<(index: number) => string>
    readonly columnRangeExtractor: Keep<(range: Range) => number[]>
    readonly columnWindow: Keep<ColumnWindow | null>
    readonly readOnlyColumnIds: Keep<HashSet.HashSet<string>>
    readonly rowContext: Keep<React.ComponentProps<typeof DataGridRowContext>["value"]>
  }
}

/** A ref callback that returns its cleanup. */
type ElementRef = (node: HTMLDivElement | null) => (() => void) | undefined

/** The boxes and the table one attachment of the grid's element fills and listens to. */
interface GridAttachment<TData extends RowData> {
  readonly dataGridRef: DataGridProps<TData>["dataGridRef"]
  readonly headerRef: DataGridProps<TData>["headerRef"]
  readonly rowVirtualizerRef: DataGridProps<TData>["rowVirtualizerRef"]
  readonly columnVirtualizerRef: DataGridProps<TData>["columnVirtualizerRef"]
  readonly atoms: DataGridProps<TData>["table"]["atoms"]
}

/** Whether the rows are pinned for a jump: the scroll moved further since the last scroll drawn than the rows kept. */
function getIsScrollJumping(input: {
  readonly isScrolling: boolean
  readonly offset: number
  readonly committed: CommittedScroll
  readonly rowSize: number
  readonly overscan: number
}) {
  const scrollDelta = Math.abs(input.offset - input.committed.offset)
  return (
    input.isScrolling &&
    scrollDelta > input.rowSize * (input.committed.isJumping ? SCROLL_JUMP_EXIT_ROWS_PER_COMMIT : input.overscan * 2)
  )
}

function makeViewport<TData extends RowData>(registry: AtomRegistry.AtomRegistry): Viewport<TData> {
  const latest: React.RefObject<ViewportDraw<TData> | null> = { current: null }
  const insets = Atom.make(EMPTY_VIEWPORT_INSETS).pipe(Atom.setIdleTTL("1 second"))
  const scroll: React.RefObject<CommittedScroll> = { current: { offset: 0, isJumping: false } }
  let observer: ResizeObserver | null = null

  // What the header and the footer take of the grid's height, as upstream's layout effect measured it.
  function measure() {
    const draw = latest.current
    const dataGrid = draw?.dataGridRef.current
    if (draw === null || P.isNullish(dataGrid)) return
    const header = draw.headerRef.current
    const footer = draw.footerRef.current
    const gridRect = dataGrid.getBoundingClientRect()
    const next: ViewportInsets = {
      start: (header?.getBoundingClientRect().bottom ?? gridRect.top) - gridRect.top,
      end: gridRect.bottom - (footer?.getBoundingClientRect().top ?? gridRect.bottom),
      headerHeight: header?.offsetHeight ?? 0
    }
    const prev = registry.get(insets)
    if (prev.start === next.start && prev.end === next.end && prev.headerHeight === next.headerHeight) return
    registry.set(insets, next)
  }

  function observe(node: Element) {
    observer ??= new ResizeObserver(measure)
    observer.observe(node)
  }

  const virtualizers: Viewport<TData>["virtualizers"] = { current: null }

  return {
    latest,
    virtualizers,
    scroll,
    insets,
    // The grid and its header are measured from when the grid is attached, the footer from when it appears: each is
    // observed while it is on screen, where upstream measured them again when the footer or the row count changed.
    // While attached, the element fills this attachment's boxes with it and the virtualizers (upstream's layout
    // effects), and both virtualizers measure again a frame after this table's column filters, order, pinning, sizes,
    // visibility or sorting change, and once at once. Its cleanup empties only the boxes that still hold what it put.
    gridRefFor: (owner) => (node) => {
      if (node === null) return undefined
      const { dataGridRef, headerRef, rowVirtualizerRef, columnVirtualizerRef, atoms } = owner
      const header = headerRef.current
      dataGridRef.current = node
      observe(node)
      if (header !== null) observe(header)
      measure()
      const attached = virtualizers.current
      if (attached !== null) {
        rowVirtualizerRef.current = attached.row
        columnVirtualizerRef.current = attached.column
      }
      let frame = 0
      const measureSoon = () => {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
          attached?.row.measure()
          attached?.column.measure()
        })
      }
      measureSoon()
      const subscriptions = [
        atoms.columnFilters.subscribe(measureSoon),
        atoms.columnOrder.subscribe(measureSoon),
        atoms.columnPinning.subscribe(measureSoon),
        atoms.columnSizing.subscribe(measureSoon),
        atoms.columnVisibility.subscribe(measureSoon),
        atoms.sorting.subscribe(measureSoon)
      ]
      return () => {
        cancelAnimationFrame(frame)
        for (const subscription of subscriptions) subscription.unsubscribe()
        observer?.unobserve(node)
        if (header !== null) observer?.unobserve(header)
        if (dataGridRef.current === node) dataGridRef.current = null
        if (attached !== null && rowVirtualizerRef.current === attached.row) rowVirtualizerRef.current = null
        if (attached !== null && columnVirtualizerRef.current === attached.column) columnVirtualizerRef.current = null
      }
    },
    footerRefFor: (footerRef) => (node) => {
      if (node === null) return undefined
      footerRef.current = node
      observe(node)
      measure()
      return () => {
        observer?.unobserve(node)
        if (footerRef.current === node) footerRef.current = null
        measure()
      }
    },
    // Called by the row virtualizer after the draw a scroll caused (it draws that one at once): what that draw worked
    // out is what the next draw compares with, as upstream's layout effect recorded it after each commit.
    onRowVirtualizerChange: (virtualizer) => {
      const draw = latest.current
      if (draw === null) return
      const offset = virtualizer.scrollOffset ?? 0
      scroll.current = {
        offset,
        isJumping: getIsScrollJumping({
          isScrolling: virtualizer.isScrolling,
          offset,
          committed: scroll.current,
          rowSize: draw.rowSize,
          overscan: virtualizer.options.overscan
        })
      }
    },
    onRowAdd: (event) => {
      const action = latest.current?.onRowAdd?.(event)
      if (action !== undefined) pageRuntime().runFork(action)
    },
    onFooterCellKeyDown: (event) => {
      const onRowAdd = latest.current?.onRowAdd
      if (onRowAdd === undefined) return

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        pageRuntime().runFork(onRowAdd(event))
      }
    },
    keep: {
      rowRangeExtractor: keepOne(),
      getRowKey: keepOne(),
      columnRangeExtractor: keepOne(),
      columnWindow: keepOne(),
      readOnlyColumnIds: keepOne(),
      rowContext: keepOne()
    }
  }
}

/**
 * The viewport of one grid on screen, made for its `useId`, and let go a second after nothing reads it: long enough
 * that the time between a draw and its commit never makes it anew, which would hand the virtualizers and the ref
 * callbacks of a second viewport to the one drawn.
 */
const viewportOf = Atom.family((_instance: string) =>
  Atom.readable((get): Viewport<any> => makeViewport<any>(get.registry)).pipe(Atom.setIdleTTL("1 second"))
)

/**
 * The grid element's ref callbacks, one for each viewport on screen and the boxes and table it fills, let go a second
 * after nothing reads one, as the viewport is.
 */
const gridRefs = drawnRefs<HTMLDivElement>("1 second")

/** The footer's ref callbacks, one for each viewport on screen and the box it fills, let go as the grid's are. */
const footerRefs = drawnRefs<HTMLDivElement>("1 second")

function DataGridViewport<TData extends RowData>({
  table,
  dataGridRef,
  headerRef,
  footerRef,
  rowMapRef,
  rowVirtualizerRef,
  columnVirtualizerRef,
  rowVirtualizerOptions,
  dataGridBodyProps,
  columnSizeVars,
  dir,
  adjustLayout,
  height,
  stretchColumns,
  onRowAdd: onRowAddProp
}: DataGridViewportProps<TData>) {
  const instance = React.useId()
  const viewport: Viewport<TData> = useAtomValue(viewportOf(instance))
  const insets = useAtomValue(viewport.insets)
  const rows = table.getRowModel().rows
  const rowSize = table.getRowSize()
  const readOnly = table.getIsReadOnly()
  const leafColumns = table.getAllLeafColumns()
  const visibleColumnCount = table.getVisibleLeafColumns().length
  const headerGroups = table.getHeaderGroups()
  const startColumns = table.getStartVisibleLeafColumns()
  const centerColumns = table.getCenterVisibleLeafColumns()
  const startWidth = getColumnsWidth(startColumns)
  const centerWidth = getColumnsWidth(centerColumns)
  const endWidth = getColumnsWidth(table.getEndVisibleLeafColumns())

  viewport.latest.current = {
    table,
    dataGridRef,
    headerRef,
    footerRef,
    rowVirtualizerRef,
    columnVirtualizerRef,
    centerColumns,
    rowSize,
    onRowAdd: onRowAddProp
  }

  const isColumnVirtualizationEnabled = !stretchColumns && headerGroups.length === 1
  const enableCellEditing = table.options.enableCellEditing
  const hasFooter = !readOnly && onRowAddProp !== undefined

  const rowRangeExtractor = viewport.keep.rowRangeExtractor(
    [rowVirtualizerRef, rowSize],
    () =>
      ({ startIndex, endIndex, overscan: overscanProp, count }: Range) => {
        const overscan = viewport.scroll.current.isJumping ? 0 : overscanProp
        const direction = rowVirtualizerRef.current?.scrollDirection ?? null
        const before =
          direction === "forward"
            ? Math.ceil(overscan / 3)
            : direction === "backward"
              ? overscan * 2 - Math.ceil(overscan / 3)
              : overscan
        const viewportHeight = rowVirtualizerRef.current?.scrollRect?.height ?? 0
        const visibleCount = viewportHeight > 0 ? Math.ceil(viewportHeight / rowSize) + 1 : endIndex - startIndex + 1
        const total = Math.min(count, visibleCount + overscan * 2)
        const start = Math.max(0, Math.min(startIndex - before, count - total))
        const indexes: number[] = []
        for (let index = start; index < start + total; index++) {
          indexes.push(index)
        }
        return indexes
      }
  )

  const getRowKey = viewport.keep.getRowKey([rowSize], () => (index: number) => `${index}:${rowSize}`)

  const rowVirtualizer = useVirtualizer({
    ...rowVirtualizerOptions,
    rangeExtractor: rowRangeExtractor,
    count: rows.length,
    getScrollElement: () => dataGridRef.current,
    getItemKey: getRowKey,
    estimateSize: () => rowSize,
    scrollPaddingStart: VIEWPORT_OFFSET,
    scrollPaddingEnd: insets.start + insets.end + VIEWPORT_OFFSET,
    onChange: viewport.onRowVirtualizerChange
  })

  // Local change: reads the center columns of the latest draw, where upstream's ref held those of the last commit.
  const columnRangeExtractor = viewport.keep.columnRangeExtractor([table], () => (range: Range) => {
    const indexes = defaultRangeExtractor(range)
    const activeColumnIds = [table.getFocusedCell()?.column.id, table.atoms.editingCell.get()?.columnId]
    const columnsNow = viewport.latest.current?.centerColumns ?? []
    for (const columnId of activeColumnIds) {
      if (columnId === undefined || Str.isEmpty(columnId)) continue
      const index = O.getOrElse(
        A.findFirstIndex(columnsNow, (column) => column.id === columnId),
        () => -1
      )
      if (index !== -1 && !A.contains(indexes, index)) indexes.push(index)
    }
    return A.sort(indexes, Order.Number)
  })

  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    enabled: isColumnVirtualizationEnabled,
    isRtl: dir === "rtl",
    count: centerColumns.length,
    getScrollElement: () => dataGridRef.current,
    estimateSize: (index) => centerColumns[index]?.getSize() ?? 0,
    getItemKey: (index) => centerColumns[index]?.id ?? index,
    overscan: COLUMN_OVERSCAN,
    paddingStart: startWidth,
    scrollPaddingStart: startWidth + VIEWPORT_OFFSET,
    scrollPaddingEnd: endWidth + VIEWPORT_OFFSET,
    rangeExtractor: columnRangeExtractor
  })

  // Each virtualizer is the same object for the viewport's life; the grid's element hands them to the hook's boxes.
  viewport.virtualizers.current = { row: rowVirtualizer, column: columnVirtualizer }
  const gridRef = useAtomValue(
    gridRefs(refKey([instance, dataGridRef, headerRef, rowVirtualizerRef, columnVirtualizerRef, table.atoms]))
  )
  gridRef.draw(
    viewport.gridRefFor({ dataGridRef, headerRef, rowVirtualizerRef, columnVirtualizerRef, atoms: table.atoms })
  )
  const footerRefCallback = useAtomValue(footerRefs(refKey([instance, footerRef])))
  footerRefCallback.draw(viewport.footerRefFor(footerRef))

  const scrollOffset = rowVirtualizer.scrollOffset ?? 0
  const isScrolling = rowVirtualizer.isScrolling || columnVirtualizer.isScrolling
  const isScrollJumping = getIsScrollJumping({
    isScrolling: rowVirtualizer.isScrolling,
    offset: scrollOffset,
    committed: viewport.scroll.current,
    rowSize,
    overscan: rowVirtualizer.options.overscan
  })
  const deferredIsScrolling = React.useDeferredValue(isScrolling)

  const columnWindowKey = isColumnVirtualizationEnabled
    ? getColumnWindowKey({
        virtualizer: columnVirtualizer,
        startCount: startColumns.length,
        centerCount: centerColumns.length,
        centerStart: startWidth,
        centerEnd: startWidth + centerWidth
      })
    : ""

  const columnWindow = viewport.keep.columnWindow([columnWindowKey], () => parseColumnWindowKey(columnWindowKey))

  // `getCanEdit` reads these table options, so they make the set anew.
  const readOnlyColumnIds = viewport.keep.readOnlyColumnIds([leafColumns, readOnly, enableCellEditing], () =>
    HashSet.fromIterable(
      pipe(
        leafColumns,
        A.filter((column) => !column.getCanEdit()),
        A.map((column) => column.id)
      )
    )
  )

  const rowContext = viewport.keep.rowContext([stretchColumns, adjustLayout, readOnlyColumnIds, rowMapRef], () => ({
    stretchColumns,
    adjustLayout,
    readOnlyColumnIds,
    rowMapRef
  }))

  return (
    <div
      role="grid"
      aria-label="Data grid"
      aria-rowcount={rows.length + 1 + (hasFooter ? 1 : 0)}
      aria-colcount={visibleColumnCount}
      aria-multiselectable="true"
      data-slot="data-grid"
      tabIndex={0}
      ref={gridRef.ref}
      className="relative isolate grid overflow-auto overscroll-x-contain rounded-md border tabular-nums select-none focus:outline-none"
      style={{
        ...columnSizeVars,
        maxHeight: `${height}px`
      }}
      onContextMenu={onDataGridContextMenu}
    >
      <DataGridHeader
        table={table}
        headerRef={headerRef}
        headerGroups={headerGroups}
        columnWindow={columnWindow}
        stretchColumns={stretchColumns}
      />
      <div
        role="rowgroup"
        data-slot="data-grid-body"
        {...dataGridBodyProps}
        className="relative grid"
        style={{
          ...dataGridBodyProps.style,
          height: `${rowVirtualizer.getTotalSize()}px`
        }}
      >
        <div
          data-slot="data-grid-rows"
          data-pinned={isScrollJumping ? "" : undefined}
          className="relative h-0 data-pinned:sticky"
          style={
            isScrollJumping
              ? {
                  top: insets.headerHeight,
                  transform: `translateY(${-scrollOffset}px)`
                }
              : undefined
          }
        >
          <DataGridRowContext value={rowContext}>
            {pipe(rowVirtualizer.getVirtualItems(), (items) =>
              A.map(items, (virtualItem) => {
                const row = rows[virtualItem.index]
                if (row === undefined) return null

                return (
                  <DataGridRow
                    key={virtualItem.index % items.length}
                    row={row}
                    leafColumns={leafColumns}
                    virtualItem={virtualItem}
                    columnWindow={columnWindow}
                    isScrolling={isScrolling || deferredIsScrolling}
                  />
                )
              })
            )}
          </DataGridRowContext>
        </div>
      </div>
      {hasFooter && (
        <div
          role="rowgroup"
          data-slot="data-grid-footer"
          ref={footerRefCallback.ref}
          className="sticky bottom-0 z-30 grid border-t bg-background"
        >
          <div
            role="row"
            aria-rowindex={rows.length + 2}
            data-slot="data-grid-add-row"
            tabIndex={-1}
            className="flex w-full"
          >
            <div
              role="gridcell"
              tabIndex={0}
              className="relative flex h-9 grow items-center bg-muted/30 transition-colors hover:bg-muted/50 focus:bg-muted/50 focus:outline-none"
              style={{
                width: table.getTotalSize(),
                minWidth: table.getTotalSize()
              }}
              onClick={viewport.onRowAdd}
              onKeyDown={viewport.onFooterCellKeyDown}
            >
              <div className="sticky inset-s-0 flex items-center gap-2 px-3 text-muted-foreground">
                <Plus className="size-3.5" />
                <span className="text-sm">Add row</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function getColumnsWidth<TData extends RowData>(columns: Column<DataGridFeatures, TData>[]) {
  let width = 0
  for (const column of columns) width += column.getSize()
  return width
}

function getColumnWindowKey(params: {
  virtualizer: Virtualizer<HTMLDivElement, Element>
  startCount: number
  centerCount: number
  centerStart: number
  centerEnd: number
}) {
  const { virtualizer, startCount, centerCount, centerStart, centerEnd } = params
  const items = virtualizer.getVirtualItems()
  if (centerCount > 0 && A.isReadonlyArrayEmpty(items)) return ""
  let key = `${startCount}|${centerCount}|${centerStart}|${centerEnd}|`
  for (const item of items) {
    key += `${item.index}:${item.start}:${item.end},`
  }
  return key
}

function parseColumnWindowKey(key: string): ColumnWindow | null {
  if (Str.isEmpty(key)) return null
  const [startCount, centerCount, centerStart, centerEnd, items = ""] = Str.split(key, "|")
  return {
    startCount: Number(startCount),
    centerCount: Number(centerCount),
    centerStart: Number(centerStart),
    centerEnd: Number(centerEnd),
    items: pipe(
      Str.split(items, ","),
      A.filter((item) => Str.isNonEmpty(item)),
      A.map((item) => {
        const [index, start, end] = A.map(Str.split(item, ":"), Number)
        return { index: index ?? 0, start: start ?? 0, end: end ?? 0 }
      })
    )
  }
}

interface DataGridActionBarProps<TData extends RowData> extends Pick<DataGridProps<TData>, "table"> {
  actionBar: React.ReactNode
}

function DataGridActionBar<TData extends RowData>({ table, actionBar }: DataGridActionBarProps<TData>) {
  return (
    <table.Subscribe selector={() => table.getHasRowSelection() || table.getHasCellRangeSelection()}>
      {(hasSelection) => (hasSelection ? actionBar : null)}
    </table.Subscribe>
  )
}

interface DataGridHeaderProps<TData extends RowData>
  extends Pick<DataGridProps<TData>, "table" | "headerRef">, Required<Pick<DataGridProps<TData>, "stretchColumns">> {
  headerGroups: HeaderGroup<DataGridFeatures, TData>[]
  columnWindow: ColumnWindow | null
}

const DataGridHeader = React.memo(
  DataGridHeaderImpl,
  (prev, next) =>
    prev.table.atoms === next.table.atoms &&
    prev.headerGroups === next.headerGroups &&
    prev.columnWindow === next.columnWindow &&
    prev.headerRef === next.headerRef &&
    prev.stretchColumns === next.stretchColumns
) as typeof DataGridHeaderImpl

function DataGridHeaderImpl<TData extends RowData>({
  table,
  headerRef,
  headerGroups,
  columnWindow,
  stretchColumns
}: DataGridHeaderProps<TData>) {
  return (
    <table.Subscribe selector={selectHeaderState}>
      {({ sorting }) => (
        <div
          role="rowgroup"
          data-slot="data-grid-header"
          ref={headerRef}
          className="sticky top-0 z-30 grid border-b bg-background"
        >
          {A.map(headerGroups, (headerGroup, rowIndex) => (
            <div
              key={headerGroup.id}
              role="row"
              aria-rowindex={rowIndex + 1}
              data-slot="data-grid-header-row"
              tabIndex={-1}
              className="flex w-full overflow-x-clip"
            >
              {A.map(getWindowedColumns(headerGroup.headers, columnWindow), (entry) => {
                if (entry.type === "spacer") {
                  return <div key={entry.key} aria-hidden="true" className="shrink-0" style={{ width: entry.size }} />
                }

                const { item: header, colIndex: columnIndex } = entry
                const primarySort = sorting[0]?.id === header.column.id ? sorting[0] : null

                const nextHeader = headerGroup.headers[columnIndex + 1]
                const isLastColumn = columnIndex === headerGroup.headers.length - 1

                const { showEndBorder, showStartBorder } = getColumnBorderVisibility({
                  column: header.column,
                  nextColumn: nextHeader?.column
                })

                const cornerClassName = cn(
                  rowIndex === 0 && {
                    "rounded-ss-[calc(var(--radius-md)-1px)]": columnIndex === 0,
                    "rounded-se-[calc(var(--radius-md)-1px)]": isLastColumn
                  }
                )

                return (
                  <div
                    key={header.id}
                    role="columnheader"
                    aria-colindex={columnIndex + 1}
                    aria-sort={primarySort !== null ? (primarySort.desc ? "descending" : "ascending") : undefined}
                    data-slot="data-grid-header-cell"
                    data-column-id={header.column.id}
                    tabIndex={-1}
                    onMouseDown={onHeaderCellMouseDown}
                    className={cn("group/header relative", {
                      grow: stretchColumns && header.column.id !== "select",
                      "border-e": showEndBorder && header.column.id !== "select",
                      "border-s": showStartBorder && header.column.id !== "select"
                    })}
                    style={{
                      ...getColumnPinningStyle(header.column),
                      width: getHeaderSizeVar(header.id)
                    }}
                  >
                    {header.isPlaceholder ? null : header.column.columnDef.header !== undefined &&
                      typeof header.column.columnDef.header !== "string" ? (
                      <div
                        className={cn(
                          "size-full px-3 py-1.5 group-focus-within/header:ring-1 group-focus-within/header:ring-ring group-focus-within/header:ring-inset",
                          cornerClassName
                        )}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </div>
                    ) : (
                      <DataGridColumnHeader table={table} header={header} className={cornerClassName} />
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </table.Subscribe>
  )
}

function selectHeaderState(state: TableState<DataGridFeatures>) {
  return {
    sorting: state.sorting,
    columnVisibility: state.columnVisibility,
    columnPinning: state.columnPinning,
    columnOrder: state.columnOrder,
    columnSizing: state.columnSizing,
    columnResizing: state.columnResizing
  }
}

function onDataGridContextMenu(event: React.MouseEvent<HTMLDivElement>) {
  event.preventDefault()
}

function onHeaderCellMouseDown(event: React.MouseEvent<HTMLDivElement>) {
  if (event.currentTarget.querySelector("button, input, a[href]") === null) {
    event.preventDefault()
  }
}
