/**
 * The review table draws the rows, groups, and column controls. The table's order drives the virtual rows
 * and keeps them in the same order as navigation.
 *
 * @packageDocumentation
 */

import { useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { Column, Table as TanstackTable } from "@tanstack/react-table"
import { cn } from "cn"
import * as React from "react"

import { DataTableColumnHeader } from "@inventory/ui/components/data-table/data-table-column-header"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"
import { Skeleton } from "@inventory/ui/components/skeleton"
import {
  StickyTable,
  StickyTableBand,
  StickyTableBody,
  StickyTableCell,
  StickyTableColumn,
  StickyTableFill,
  StickyTableFrame,
  StickyTableHeader,
  StickyTableRow
} from "@inventory/ui/components/sticky-table"

import { choicesOf } from "../Draft/DraftWords.rules.ts"
import { RowView } from "../Draft/values/RowView.value.ts"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { useControls } from "../Region/RegionReader.hook.ts"
import { TableScope } from "../Region/RegionTable.atoms.ts"
import type { RegionTable } from "../Region/RegionTable.runtime.ts"
import { RegionScope } from "../Region/ReviewRegion.atoms.ts"
import type { ReviewRegionProps } from "../Region/ReviewRegion.component.tsx"
import type { Region } from "../Region/ReviewRegion.runtime.ts"
import { TanStackTable } from "../Region/TanStackTable.rules.ts"
import { ColumnMatch } from "../Region/values/ColumnMatch.value.ts"
import { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import type { planColumns } from "./ColumnPlan.rules.ts"
import { density as keptDensity } from "./Density.atoms.ts"
import { GridBandDetail, GridBandGroup, GridBandKind } from "./GridBand.component.tsx"
import { GridRow } from "./GridRow.component.tsx"
import { GridScope } from "./ReviewGrid.atoms.ts"
import { reasonColumn } from "./ReviewGrid.data.ts"
import { lineMatch } from "./ReviewGrid.rules.ts"
import type { Grid } from "./ReviewGrid.runtime.ts"
import { TanStackVirtual } from "./TanStackVirtual.rules.ts"

// Each enum's own guard, made once: these run for every row and every cell.
const isColumnMatchUnmatched = ColumnMatch.guards.Unmatched

/** A column that could not be found in the file: the choice sits in its own header, where the values will appear. */
function MatchSelect(props: {
  readonly column: ReviewColumn
  readonly onMatch: {
    (source: string): (columnId: string) => void
    (columnId: string, source: string): void
  }
}) {
  const say = useControls()
  const c = RegionControl.cases
  return props.column.match.pipe(
    O.filter(isColumnMatchUnmatched),
    O.match({
      onNone: () => null,
      onSome: (match) => {
        // The choices are given to the root too, so the trigger can show the chosen label before the list opens.
        const items = A.map(match.candidates, (candidate) => ({
          value: candidate.source,
          label: `${candidate.source} (${A.join(candidate.samples, ", ")})`
        }))
        return (
          <Select
            items={items}
            defaultValue={null}
            placeholder={say(c.MatchColumn.make({ field: props.column.label }))}
            onValueChange={(next) => {
              if (P.isString(next) && Str.isNonEmpty(next)) props.onMatch(props.column.id, next)
            }}
          >
            <SelectTrigger
              size="sm"
              id={`review-match-${props.column.id}`}
              aria-label={say(c.FileColumnFor.make({ field: props.column.label }))}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {A.map(items, (item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      }
    })
  )
}

/**
 * What `ReviewGrid` draws from: the one table instance, its states and the caller's cell form.
 *
 * @category models
 */
export type ReviewGridProps = {
  /** The one table instance: its column headers carry the sort and hide menu. */
  readonly table: TanstackTable<DataTableFeatures, RowView>
  readonly loading: boolean
  readonly caption: string
  /** One row across the table when the filter has nothing to show. */
  readonly empty: React.ReactNode
  readonly onMatch: NonNullable<ReviewRegionProps["onMatchColumn"]> | undefined
  /** The caller's own form for a value the person has to give: read when a row is drawn. */
  readonly cellEditor: O.Option<NonNullable<ReviewRegionProps["cellEditor"]>>
  /** Inside a card: the card's edge is the gutter, and the frame draws no rules of its own above and below. */
  readonly framed?: boolean
}

/**
 * The widths the columns are drawn at. The flex column is drawn without a width and takes what the others leave, so
 * rounding never opens a gap.
 */
const columnWidths = (grid: {
  readonly plan: ReturnType<typeof planColumns>
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly showStatus: boolean
  readonly statusWidth: number
  readonly actionsWidth: number
}): ReadonlyArray<number | undefined> => {
  const { plan, columns } = grid
  const widthOf = (id: string): number | undefined =>
    O.contains(plan.flex, id)
      ? undefined
      : O.match(
          A.findFirst(plan.shown, (shown) => shown.id === id),
          {
            onNone: () => undefined,
            onSome: (shown) => shown.width
          }
        )
  return [
    O.match(A.head(columns), { onNone: () => widthOf(""), onSome: (column) => widthOf(column.id) }),
    ...(grid.showStatus ? [grid.statusWidth] : []),
    ...A.map(A.drop(columns, 1), (column) => widthOf(column.id)),
    grid.actionsWidth
  ]
}

/** What `ReviewGridLabel` draws from: the column, whether it is the first, and the table column it sorts. */
type ReviewGridLabelProps = {
  readonly column: ReviewColumn
  readonly index: number
  readonly sortable: O.Option<Column<DataTableFeatures, RowView>>
  readonly sourceColumn: O.Option<ReviewColumn>
}

/** A heading's label: the row number's heading before the first, then the column's sort and hide menu or its name. */
function ReviewGridLabel(props: ReviewGridLabelProps) {
  const say = useControls()
  const c = RegionControl.cases
  const grid = useAtomValue(GridScope.use())
  const { folded } = useAtomValue(grid.parts)
  const { column, index } = props
  return (
    <span className={cn("flex min-w-0 items-center", O.contains(column.align, "right") && "justify-end")}>
      {index === 0 && A.isReadonlyArrayNonEmpty(folded) ? <span aria-hidden className="w-6 flex-none" /> : null}
      {index === 0 ? <span className="mr-0.5 w-7 flex-none text-right text-xs">{say(c.Row.make({}))}</span> : null}
      {O.match(props.sortable, {
        onNone: () =>
          O.match(props.sourceColumn, {
            onNone: () => say(c.Reason.make({})),
            onSome: (source) => source.label
          }),
        onSome: (tableColumn) => (
          <DataTableColumnHeader
            column={tableColumn}
            label={column.label}
            labels={{
              ascending: say(c.Ascending.make({})),
              descending: say(c.Descending.make({})),
              hide: say(c.Hide.make({}))
            }}
            {...R.getSomes({ unit: column.unit })}
            // The sort mark sits beside its own label, never at the cell's far edge, where it read as the next
            // column's.
            {...(O.contains(column.align, "right")
              ? { className: "justify-end", alignEnd: true }
              : { className: "justify-start" })}
          />
        )
      })}
    </span>
  )
}

/** What `ReviewGridHeading` draws from: one column, its place, and the table and match choice it reads. */
type ReviewGridHeadingProps = {
  readonly table: ReviewGridProps["table"]
  readonly onMatch: ReviewGridProps["onMatch"]
  readonly column: ReviewColumn
  readonly index: number
}

/** One column's heading: the match choice of a column not found in the file, or its label; then Status after the first. */
function ReviewGridHeading(props: ReviewGridHeadingProps) {
  const say = useControls()
  const grid = useAtomValue(GridScope.use())
  const showStatus = useAtomValue(grid.showStatus)
  const { column, index } = props
  const sourceColumn = O.liftPredicate(column, (column) => column.id !== reasonColumn.id)
  const sortable = O.flatMap(sourceColumn, (source) => TanStackTable.column(props.table, source.id))
  const matching = O.exists(column.match, isColumnMatchUnmatched) && props.onMatch !== undefined
  return (
    <React.Fragment>
      <StickyTableColumn
        pin={index === 0 ? "start" : undefined}
        {...R.getSomes({ align: column.align })}
        // A sortable heading is one control as large as its cell, so the cell keeps no padding of its own.
        flush={O.isSome(sortable) && !matching}
      >
        {matching ? (
          <MatchSelect column={column} onMatch={props.onMatch} />
        ) : (
          <ReviewGridLabel column={column} index={index} sortable={sortable} sourceColumn={sourceColumn} />
        )}
      </StickyTableColumn>
      {index === 0 && showStatus ? (
        <StickyTableColumn>{say(RegionControl.cases.Status.make({}))}</StickyTableColumn>
      ) : null}
    </React.Fragment>
  )
}

/** What `ReviewGridSkeletonBar` draws from: the bar's place, along the line and down the table. */
type ReviewGridSkeletonBarProps = { readonly place: number }

/** A loading line's bar, its width varied along the line and down the table. */
function ReviewGridSkeletonBar(props: ReviewGridSkeletonBarProps) {
  if (props.place % 3 === 0) return <Skeleton className="h-3.5 w-2/3" />
  if (props.place % 3 === 1) return <Skeleton className="h-3.5 w-1/2" />
  return <Skeleton className="h-3.5 w-4/5" />
}

/** What `ReviewGridSkeleton` draws from: how many cells a line spans. */
type ReviewGridSkeletonProps = { readonly span: number }

/** Fourteen loading lines, a bar in every cell but the actions. */
function ReviewGridSkeleton(props: ReviewGridSkeletonProps) {
  const { span } = props
  return A.makeBy(14, (index) => (
    <StickyTableRow key={index}>
      {A.makeBy(span, (at) => (
        <StickyTableCell key={at}>
          {at === span - 1 ? null : <ReviewGridSkeletonBar place={index + at} />}
        </StickyTableCell>
      ))}
    </StickyTableRow>
  ))
}

/** What `ReviewGridRow` draws from: one row's view, its place in the list, and the caller's cell form. */
type ReviewGridRowProps = {
  readonly view: RowView
  readonly index: number
  readonly cellEditor: ReviewGridProps["cellEditor"]
}

/** The region and table scopes a line of the grid is drawn in, and the region's columns, left-out rows and whether it is read only. */
function useGridScopes() {
  const region = useAtomValue(RegionScope.use())
  const regionTable = useAtomValue(TableScope.use())
  const allColumns = useAtomValue(region.input.columns)
  const excluded = useAtomValue(region.excluded)
  const readOnly = useAtomValue(region.input.readOnly)
  return { region, regionTable, allColumns, excluded, readOnly }
}

/** What a row reads from its region: the kept density, the row's own action, the words, the kinds and its actions. */
function useRowRegion(input: { readonly region: Region; readonly regionTable: RegionTable }) {
  const { region, regionTable } = input
  const density = useAtomValue(keptDensity)
  const rowAction = useAtomValue(region.input.rowAction)
  const words = useAtomValue(region.words)
  const kinds = useAtomValue(region.kinds)
  const actions = useAtomValue(region.rejects) ? regionTable.actions : regionTable.plainActions
  return { density, rowAction, words, kinds, actions }
}

/** What a row reads from its grid: the status column, the parts, the open details, the headings, labels and bands. */
function useRowGrid(grid: Grid) {
  const showStatus = useAtomValue(grid.showStatus)
  const parts = useAtomValue(grid.parts)
  const expanded = useAtomValue(grid.expanded)
  const headings = useAtomValue(grid.headings)
  const labels = useAtomValue(grid.labels)
  const banding = useAtomValue(grid.banding)
  return { showStatus, parts, expanded, headings, labels, banding }
}

/** One row of the file, under the headings it sits under: its kind's, and the nearest group above it that lists it. */
function ReviewGridRow(props: ReviewGridRowProps) {
  const { region, regionTable, allColumns, excluded, readOnly } = useGridScopes()
  const grid = useAtomValue(GridScope.use())
  const { density, rowAction, words, kinds, actions } = useRowRegion({ region, regionTable })
  const { showStatus, parts, expanded, headings, labels, banding } = useRowGrid(grid)
  const { columns, under, folded } = parts
  const { view, index } = props
  const above = O.flatten(A.get(headings, index))
  const group = above.pipe(
    O.flatMap((above) => above.group),
    O.filter((group) => A.contains(group.rowIds, view.row.id))
  )
  return (
    <GridRow
      view={view}
      index={index}
      measure={grid.measureLine}
      columns={columns}
      allColumns={allColumns}
      under={under}
      dense={density === "Compact"}
      showStatus={showStatus}
      folded={folded}
      expanded={HashSet.has(expanded, view.row.id)}
      onExpand={grid.toggle}
      words={words}
      group={group}
      banded={banding && O.exists(group, (group) => O.isNone(choicesOf(group))) && RowView.guards.Needs(view)}
      rowAction={rowAction}
      cellEditor={props.cellEditor}
      included={!HashSet.has(excluded, view.row.id)}
      sectioned={O.exists(above, (above) => above.sectioned)}
      labels={labels}
      kinds={kinds}
      actions={actions}
      groupActions={regionTable.groupActions}
      readOnly={readOnly}
    />
  )
}

/** What `ReviewGridLines` draws from: how many cells a band spans, and the caller's cell form. */
type ReviewGridLinesProps = {
  readonly span: number
  readonly cellEditor: ReviewGridProps["cellEditor"]
}

/** The lines near the viewport, each a row, a kind's or a group's heading, a row's detail or the rest to settle. */
function ReviewGridLines(props: ReviewGridLinesProps) {
  const say = useControls()
  const c = RegionControl.cases
  const { regionTable, allColumns, excluded, readOnly } = useGridScopes()
  const grid = useAtomValue(GridScope.use())
  const actionsWidth = useAtomValue(grid.actionsWidth)
  const { folded } = useAtomValue(grid.parts)
  const entries = useAtomValue(grid.entries)
  const labels = useAtomValue(grid.labels)
  const banding = useAtomValue(grid.banding)
  const lead = useAtomValue(grid.lead)
  const { items } = useAtomValue(grid.drawn)
  const { span } = props
  const groupActions = regionTable.groupActions
  return A.map(items, (item) =>
    O.match(TanStackVirtual.entry(entries, item.index), {
      onNone: () => null,
      onSome: (entry) =>
        lineMatch<React.ReactNode>(entry, {
          Detail: ({ view }) => (
            <StickyTableBand
              key={`detail:${view.row.id}`}
              span={span}
              quiet
              ref={grid.measureLine}
              data-index={item.index}
              aria-rowindex={item.index + 2}
            >
              <GridBandDetail view={view} columns={folded} />
            </StickyTableBand>
          ),
          Kind: (kind) => (
            <GridBandKind
              key={`kind:${kind.kind.id}`}
              entry={kind}
              span={span}
              index={item.index}
              actions={groupActions}
              readOnly={readOnly}
            />
          ),
          Rest: ({ count }) => (
            <StickyTableBand key={`rest:${item.index}`} span={span} aria-rowindex={item.index + 2}>
              <span className="pl-6 text-sm text-muted-foreground">
                {say(c.SettleRows.make({ rows: say(c.Rows.make({ count })) }))}
              </span>
            </StickyTableBand>
          ),
          Group: ({ applied, group: heading }) => (
            <GridBandGroup
              key={`group:${heading.id}`}
              group={heading}
              display={O.match(
                A.findFirst(allColumns, (column) => column.id === heading.column),
                {
                  onNone: () => undefined,
                  onSome: (column) => column.display
                }
              )}
              applied={applied}
              span={span}
              index={item.index}
              lead={O.contains(lead, heading.id)}
              excluded={excluded}
              ticks={banding}
              labels={labels}
              actions={groupActions}
              readOnly={readOnly}
              indent={A.isReadonlyArrayNonEmpty(folded)}
              actionsWidth={actionsWidth}
              measure={grid.measureLine}
            />
          ),
          Row: ({ view }) => (
            <ReviewGridRow key={view.row.id} view={view} index={item.index} cellEditor={props.cellEditor} />
          )
        })
    })
  )
}

/** Keeps the grid in step with its lines and region: measured again, back to the top, or a row brought into view. */
function useGridFollows(grid: Grid) {
  const region = useAtomValue(RegionScope.use())
  // When the lines change shape the sizes are measured again, and another list starts at its first line.
  useAtomSubscribe(grid.measured, grid.remeasure)
  useAtomSubscribe(grid.top, grid.toTop)
  // The region asks for a row to be in view before it puts the focus there.
  useAtomSubscribe(region.reveal, grid.bring)
}

/** What `useGridWidths` works from: the grid, its column plan and the columns drawn. */
type GridWidthsInput = {
  readonly grid: Grid
  readonly plan: ReturnType<typeof planColumns>
  readonly columns: ReadonlyArray<ReviewColumn>
}

/** How many cells a band spans, with the status column when it is shown, and every column's width. */
function useGridWidths(input: GridWidthsInput) {
  const { grid, plan, columns } = input
  const showStatus = useAtomValue(grid.showStatus)
  const statusWidth = useAtomValue(grid.statusWidth)
  const actionsWidth = useAtomValue(grid.actionsWidth)
  const span = columns.length + (showStatus ? 2 : 1)
  const widths = columnWidths({ plan, columns, showStatus, statusWidth, actionsWidth })
  return { span, widths }
}

/** What `ReviewGridBody` draws from: the band's span, whether rows are loading, the empty words and the cell form. */
type ReviewGridBodyProps = {
  readonly span: number
  readonly loading: ReviewGridProps["loading"]
  readonly empty: ReviewGridProps["empty"]
  readonly cellEditor: ReviewGridProps["cellEditor"]
}

/** The table's body: a skeleton while loading, the empty words with no lines, else the lines between their pads. */
function ReviewGridBody(props: ReviewGridBodyProps) {
  const { span } = props
  const grid = useAtomValue(GridScope.use())
  const entries = useAtomValue(grid.entries)
  // The virtual list is the grid's, given its lines' number where the lines are worked out: the draw only reads it.
  const { items, total } = useAtomValue(grid.drawn)
  if (props.loading) return <ReviewGridSkeleton span={span} />
  if (A.isReadonlyArrayEmpty(entries)) return <StickyTableFill span={span}>{props.empty}</StickyTableFill>
  const { top: padTop, bottom: padBottom } = TanStackVirtual.padding(items, total)
  return (
    <>
      {padTop > 0 ? <StickyTableFill span={span} height={padTop} /> : null}
      <ReviewGridLines span={span} cellEditor={props.cellEditor} />
      {padBottom > 0 ? <StickyTableFill span={span} height={padBottom} /> : null}
    </>
  )
}

/**
 * The rows as a native table that scrolls inside its own frame: sticky header, the name column frozen on the left
 * and the row's actions on the right. Only the lines near the viewport are in the document. It reads the region it
 * is in (`RegionScope`, `TableScope`, `GridScope`): the lines, the rows, the actions.
 *
 * @category constructors
 */
export function ReviewGrid(props: ReviewGridProps) {
  const say = useControls()
  const grid = useAtomValue(GridScope.use())
  const plan = useAtomValue(grid.plan)
  const { columns } = useAtomValue(grid.parts)
  const entries = useAtomValue(grid.entries)
  const height = useAtomValue(grid.rowSize)
  useGridFollows(grid)
  const { span, widths } = useGridWidths({ grid, plan, columns })
  return (
    <StickyTableFrame ref={grid.frame} label={props.caption} framed={props.framed === true}>
      <StickyTable
        caption={props.caption}
        widths={widths}
        minWidth={plan.minWidth}
        rowHeight={height}
        rowCount={entries.length + 1}
      >
        <StickyTableHeader>
          <StickyTableRow aria-rowindex={1}>
            {A.map(columns, (column, index) => (
              <ReviewGridHeading
                key={column.id}
                table={props.table}
                onMatch={props.onMatch}
                column={column}
                index={index}
              />
            ))}
            <StickyTableColumn pin="end">{say(RegionControl.cases.Resolve.make({}))}</StickyTableColumn>
          </StickyTableRow>
        </StickyTableHeader>
        <StickyTableBody>
          <ReviewGridBody span={span} loading={props.loading} empty={props.empty} cellEditor={props.cellEditor} />
        </StickyTableBody>
      </StickyTable>
    </StickyTableFrame>
  )
}
