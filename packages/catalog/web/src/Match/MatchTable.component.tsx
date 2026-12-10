/**
 * Cells and table wrapper of the Match step: the field name with its Required pill, the file-column select wired
 * through `matchControls`, how the match was settled, and the `MatchTable` wrapper around `HeldTable`.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { MatchHow } from "@inventory/catalog-contract/Import/values/MatchHow.value"
import type { MatchRow } from "@inventory/catalog-contract/Import/values/MatchRow.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fieldLabels, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { HeldTable } from "@inventory/data-table/HeldTable.component"
import type { HeldTableBinding } from "@inventory/data-table/HeldTable.rules"
import type { CellProps } from "@inventory/data-table/Kit.rules"
import type { CellReadingProps } from "@inventory/data-table/NamedCell.rules"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"
import { toast } from "@inventory/ui/components/toast"

import { notImportedColumn } from "../Import/ImportWords.rules.ts"
import { matchControls } from "./MatchControls.atoms.ts"
import { howWords } from "./MatchStep.data.ts"

/** The choice that leaves a field without a column: a select cannot be picked back to no value from its list. */
const noColumn = "none"

/**
 * What the table gives the Field cell: the item field.
 *
 * @category models
 */
export type MatchTableFieldProps = CellProps<Field>

/**
 * The item field's label, with a Required pill when the item must have it.
 *
 * @category constructors
 */
export function MatchTableField({ value }: MatchTableFieldProps) {
  return (
    <span className="inline-flex items-center gap-2">
      {fieldLabels[value]}
      {A.contains(requiredFields, value) ? <StatusPill tone="Outline">Required</StatusPill> : null}
    </span>
  )
}

/**
 * What the table gives the File column cell: the formatted column name plus its field and zero-based column index.
 *
 * @category models
 */
export type MatchTableFileColumnProps = CellReadingProps<
  string,
  { readonly field: Field; readonly columnIndex: O.Option<number> }
>

/**
 * The file column picker for one item field; falls back to the column label when no controls are mounted.
 *
 * @category constructors
 */
export function MatchTableFileColumn({ value, fields }: MatchTableFileColumnProps) {
  const controls = useAtomValue(matchControls)
  return O.match(controls, {
    onNone: () => <span>{value}</span>,
    onSome: ({ table, disabled, onMatch }) => (
      <Select
        value={O.match(fields.columnIndex, { onNone: () => noColumn, onSome: (index) => `${index}` })}
        disabled={disabled}
        // The choices as data, so the trigger shows the matched column before the list first opens.
        items={[
          { value: noColumn, label: "None" },
          ...A.map(table.columns, (column) => ({
            value: `${column.index}`,
            label: `${column.letter}: ${column.label}`
          }))
        ]}
        onValueChange={(selected) => {
          const chosen = O.filter(O.fromNullOr(selected), (picked) => picked !== noColumn)
          if (O.isNone(chosen)) {
            onMatch({ field: fields.field, column: O.none() })
            return
          }
          const column = A.findFirst(table.columns, (candidate) => String(candidate.index) === chosen.value)
          O.match(column, {
            onNone: () => {
              toast.error("Choose a column displayed in the list.")
            },
            onSome: (found) => {
              onMatch({ field: fields.field, column: O.some(found.index) })
            }
          })
        }}
      >
        <SelectTrigger size="sm" aria-label={`File column for ${fieldLabels[fields.field]}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={noColumn}>None</SelectItem>
          {A.map(table.columns, (column) => (
            <SelectItem key={column.index} value={`${column.index}`}>
              {column.letter}: {column.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  })
}

/**
 * What the table gives the Matched cell: how the field was matched.
 *
 * @category models
 */
export type MatchTableHowProps = CellProps<MatchHow>

/**
 * How the field got its file column, in words.
 *
 * @category constructors
 */
export function MatchTableHow({ value }: MatchTableHowProps) {
  return <span>{howWords[value]}</span>
}

/**
 * What `MatchTable` takes: the checked binding for one import's match rows.
 *
 * @category models
 */
export interface MatchTableProps {
  readonly binding: Result.Result<HeldTableBinding<MatchRow>, unknown>
}

/**
 * The Match step's held table inside the page's horizontal gutters, with its refusal alerts.
 *
 * @category constructors
 */
export function MatchTable({ binding }: MatchTableProps) {
  const alert = <p role="alert">The column matches could not be shown. Reload the page.</p>
  const content = Result.match(binding, {
    onFailure: () => alert,
    onSuccess: (bound) => <HeldTable key={bound.id} binding={bound} failed={alert} />
  })
  return <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">{content}</div>
}

/**
 * What `MatchTableNotices` takes: missing required fields, unused columns, the file name and whether nothing matched.
 *
 * @category models
 */
export interface MatchTableNoticesProps {
  readonly missing: ReadonlyArray<string>
  readonly unused: ReadonlyArray<{ readonly label: string; readonly filled: number }>
  readonly fileName: string
  readonly wrongFile: boolean
}

/**
 * Notices above the Match table: required fields still missing a column and file columns that will not be imported.
 *
 * @category constructors
 */
export function MatchTableNotices({ missing, unused, fileName, wrongFile }: MatchTableNoticesProps) {
  return (
    <>
      {A.match(missing, {
        onEmpty: () => null,
        onNonEmpty: (items) => {
          const single = A.isReadonlyArrayEmpty(A.tailNonEmpty(items))
          const names = single
            ? A.headNonEmpty(items)
            : `${A.join(A.take(items, items.length - 1), ", ")} and ${A.lastNonEmpty(items)}`
          const requiredWord = single ? "it is" : "they are"
          return (
            <p role="status" className="px-4 pb-2 text-sm text-destructive sm:px-9">
              {wrongFile
                ? `None of the columns of ${fileName} matches a field of an item: is this the right file? Match ${names} to review it.`
                : `Match ${names} to a column to review: ${requiredWord} required.`}
            </p>
          )
        }
      })}
      {A.isReadonlyArrayEmpty(unused) ? null : (
        <p className="px-4 pb-2 text-sm text-muted-foreground sm:px-9">
          {A.join(A.map(unused, notImportedColumn), " · ")}
        </p>
      )}
    </>
  )
}
