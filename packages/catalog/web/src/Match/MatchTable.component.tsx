/**
 * Cells of the Match step's table: the field name with its Required pill, the file-column select wired through
 * `MatchTableContext`, and how the match was settled.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import * as React from "react"

import type { MatchHow } from "@inventory/catalog-contract/Import/values/MatchHow.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fieldLabels, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import type { CellProps } from "@inventory/data-table/Kit.rules"
import type { CellReadingProps } from "@inventory/data-table/NamedCell.rules"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"
import { toast } from "@inventory/ui/components/toast"

import { howWords } from "./MatchStep.data.ts"

/** The choice that leaves a field without a column: a select cannot be picked back to no value from its list. */
const noColumn = "none"

/**
 * The live file-column choices and match callback provided by `MatchStep` to the table's File column cells.
 *
 * @category models
 */
export interface MatchTableControls {
  readonly table: StagedTable
  readonly disabled: boolean
  readonly onMatch: (input: { readonly field: Field; readonly column: O.Option<number> }) => void
}

/**
 * Context carrying the staged table's columns and match handler into `MatchTableFileColumn` cells.
 *
 * @category constants
 */
export const MatchTableContext = React.createContext<O.Option<MatchTableControls>>(O.none())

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
 * The file column picker for one item field; falls back to the column label when rendered outside `MatchTableContext`.
 *
 * @category constructors
 */
export function MatchTableFileColumn({ value, fields }: MatchTableFileColumnProps) {
  const controls = React.useContext(MatchTableContext)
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
