/**
 * Review a private draft against its file and, where the server offers one, this browser's copy of the inventory. The
 * shared Review actions need the inventory itself and never mount here.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { createColumnHelper } from "@tanstack/react-table"
import type * as React from "react"

import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { fieldLabels } from "@inventory/catalog-contract/values/Field.value"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { readerWarnings } from "@inventory/catalog-domain/Staging/Staging.rules"
import { readerWording } from "@inventory/client/Reader.atoms"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { DataTable } from "@inventory/ui/components/data-table/data-table"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { Input } from "@inventory/ui/components/input"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

import { sheetRead } from "../Import/ImportWords.rules.ts"
import { NotImportedColumnsLine } from "../Import/NotImportedColumns.component.tsx"
import { InventoryCopy, checkPending, offlineReview, provisionalReasons } from "./OfflineComparison.rules.ts"
import { moneyText } from "./ReviewBody.rules.ts"

/**
 * A cell with text that was typed and not saved yet.
 *
 * @category models
 */
export interface TypedCell {
  readonly row: RowId
  /** Whether the cell is still on screen with a text that differs from the saved value. */
  readonly holds: () => boolean
}

/**
 * Saved values and local actions. The shell retains a failed action for Retry.
 *
 * **Details**
 *
 * `copy` is what is known of this browser's copy of the inventory. Until it answers, the header says no more than that
 * the check is pending.
 *
 * @category models
 */
export interface OfflineReviewProps {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  readonly copy: InventoryCopy
  /** Whether the draft is an import on the server too, which checks it against the inventory there. */
  readonly shared: boolean
  readonly unsaved: O.Option<{ readonly row: RowId; readonly value: string }>
  readonly busy: boolean
  readonly editable: boolean
  readonly history: React.ReactNode
  readonly edit: (change: {
    readonly row: RowId
    readonly patch: Extract<Patch, { readonly kind: "Edit" }>
    readonly observed: string
  }) => void
  /** The person changed the text of a cell and has not left it. */
  readonly onType: (cell: TypedCell) => void
  /** The person left the cell, after its value was handed to `edit` if it changed. */
  readonly onLeave: (row: RowId) => void
}

const labels = defaultReviewWords
const outcomes = {
  Ready: { label: labels.ready, tone: "Info" },
  Decision: { label: labels.needs, tone: "Warning" },
  Cannot: { label: labels.cannot, tone: "Danger" },
  Out: { label: labels.out, tone: "Outline" },
  Already: { label: labels.stored, tone: "Neutral" }
} as const

const col = createColumnHelper<
  DataTableFeatures,
  {
    readonly item: ReviewedRow
    readonly pending: boolean
    readonly disabled: boolean
    readonly edit: OfflineReviewProps["edit"]
    readonly onType: OfflineReviewProps["onType"]
    readonly onLeave: OfflineReviewProps["onLeave"]
    readonly unsaved: OfflineReviewProps["unsaved"]
  }
>()
// Stable cell components keep the native input alive during a save. Only a changed committed value
// (including Undo or Redo) replaces its draft. Enter uses the same blur path as leaving the cell.
const columns = col.columns([
  col.display({ id: "row", header: "Row", size: 60, cell: ({ row }) => row.original.item.rowNumber }),
  col.display({
    id: "sku",
    header: fieldLabels.sku,
    cell: ({ row }) => <span className="font-mono">{row.original.item.values.sku}</span>
  }),
  col.display({ id: "name", header: fieldLabels.name, size: 240, cell: ({ row }) => row.original.item.values.name }),
  col.display({
    id: "quantityOnHand",
    header: fieldLabels.quantityOnHand,
    size: 185,
    cell: ({ row }) => {
      const { item, disabled, edit, onLeave, onType, unsaved } = row.original
      const observed = item.values.quantityOnHand
      const shown = O.isSome(unsaved) && unsaved.value.row === item.id ? unsaved.value.value : observed
      return (
        <div className="flex items-center justify-end gap-2">
          <Input
            key={shown}
            aria-label={`Quantity on hand for ${Str.isEmpty(item.values.sku) ? item.rowNumber : item.values.sku}`}
            inputMode="decimal"
            className="h-7 text-end"
            defaultValue={shown}
            maxLength={32767}
            disabled={disabled}
            onChange={(event) => {
              const cell = event.currentTarget
              onType({ row: item.id, holds: () => cell.isConnected && cell.value !== observed })
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") event.currentTarget.value = observed
              if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur()
            }}
            onBlur={(event) => {
              // The page disables the cells while it works. The text stays then, and so does its hold on the draft.
              if (disabled) return
              const value = event.currentTarget.value
              if (value !== observed)
                edit({
                  row: item.id,
                  observed,
                  patch: Patch.cases.Edit.make({ kind: "Edit", column: "quantityOnHand", value })
                })
              onLeave(item.id)
            }}
          />
          {item.values.uom}
        </div>
      )
    }
  }),
  col.display({
    id: "outcome",
    header: "Provisional outcome",
    size: 200,
    cell: ({ row }) => {
      const item = row.original.item
      const outcome = outcomes[item.outcome]
      return (
        <div className="flex flex-col items-start">
          <StatusPill tone={outcome.tone}>{outcome.label}</StatusPill>
          {A.isReadonlyArrayNonEmpty(item.reasons) ? (
            <span className="whitespace-normal">{provisionalReasons(item)}</span>
          ) : null}
        </div>
      )
    }
  }),
  col.display({
    id: "inventory",
    header: "Inventory",
    size: 200,
    cell: ({ row }) => (row.original.pending ? <StatusPill tone="Outline">Inventory check pending</StatusPill> : null)
  })
])

const withoutCopy = (shared: boolean) =>
  shared
    ? "This device has no copy of the inventory. The online Review checks against it."
    : "Inventory has never synced."

const syncLine = ({ copy, shared }: Pick<OfflineReviewProps, "copy" | "shared">): React.ReactNode =>
  InventoryCopy.$match(copy, {
    NotOffered: () => withoutCopy(shared),
    Unanswered: () => "Inventory check pending.",
    Answered: ({ answer: { coverage } }) => {
      if (Coverage.guards.Never(coverage)) return withoutCopy(shared)
      const { verifiedAt } = coverage
      return (
        <>
          Inventory last verified{" "}
          <time dateTime={DateTime.formatIso(verifiedAt)}>
            {DateTime.formatUtc(verifiedAt, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              timeZoneName: "short"
            })}
          </time>
          .
        </>
      )
    }
  })

/**
 * Count each file row once and mark a comparison pending until the copy of the inventory can settle it.
 *
 * @category constructors
 */
export function OfflineReview(props: OfflineReviewProps) {
  const { table, choices, copy, decisions, edit, onLeave, onType } = props
  const words = useAtomValue(readerWording)
  const disabled = props.busy || !props.editable
  const formatters = englishReviewFormatters
  const storedItems = InventoryCopy.$is("Answered")(copy) ? copy.answer.items : []
  const { counts, rows, sums, unusedColumns } = offlineReview({ table, choices, decisions, storedItems })
  const grid = useDataTable({
    mode: "client",
    columns,
    data: A.map(rows, (item) => ({
      item,
      pending: checkPending({ copy, row: item }),
      disabled,
      edit,
      onLeave,
      onType,
      unsaved: props.unsaved
    })),
    getRowId: (entry) => entry.item.id,
    enableRowSelection: false,
    config: { defaultPageSize: 25, pageSizeOptions: [25, 50, 100] }
  })
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Review {table.fileName}</PageHeaderTitle>
          {O.match(sheetRead({ words, table }), {
            onNone: () => null,
            onSome: (sheet) => <PageHeaderLine>{sheet}</PageHeaderLine>
          })}
          <PageHeaderLine>
            {syncLine({ copy, shared: props.shared })} Provisional totals · {counts.rows} rows ·{" "}
            {moneyText({ formatters, text: sums.readyStockValue })} ready stock
          </PageHeaderLine>
        </PageHeaderContent>
        <PageHeaderActions>{props.history}</PageHeaderActions>
      </PageHeader>
      <NotImportedColumnsLine before={[]} columns={unusedColumns} />
      <div className="flex flex-none flex-col gap-2 px-4 pb-2 sm:px-9">
        {A.map(readerWarnings(table), (warning) => (
          <p key={warning.message}>{warning.message}</p>
        ))}
        <p className="text-sm tabular-nums">
          {labels.ready} {counts.ready} · {labels.needs} {counts.decision} · {labels.cannot} {counts.cannot} ·{" "}
          {labels.out} {counts.out} · {labels.stored} {counts.already}
        </p>
      </div>
      {/* The rows keep this much height on a phone, where the text above can fill the window: the screen scrolls then. */}
      <div className="flex min-h-72 flex-1 flex-col px-4 pb-3 sm:px-9">
        <DataTable
          table={grid.table}
          stickyHeader
          aria-label="Provisional inventory review"
          className="min-h-0 flex-1"
          withPagination={rows.length > 25}
        />
      </div>
    </div>
  )
}
