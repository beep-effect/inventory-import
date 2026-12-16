/**
 * This picker shows which workbook sheet was read and why it was chosen. Choosing another sheet must
 * re-read the workbook using that sheet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import * as React from "react"

import type { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import type { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { Field, FieldDescription, FieldLabel } from "@inventory/ui/components/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"

/**
 * The sheets in the open workbook and what happens when another is chosen.
 *
 * @category models
 */
export type SheetChooserProps = {
  readonly sheets: ReadonlyArray<SheetSummary>
  readonly chosen: SheetChoice
  readonly onChoose: (sheetName: string) => void
  readonly disabled?: boolean
}

/** What a sheet's choice says: its name, whether it is hidden, and how many rows it holds. */
const sheetLabel = (sheet: SheetSummary): string => {
  const hidden = sheet.visibility === "visible" ? "" : " (hidden)"
  return `${sheet.name}${hidden} · ${sheet.rowCount} ${sheet.rowCount === 1 ? "row" : "rows"}`
}

/**
 * The person sees which sheet of the workbook was read and why, and can read another one. Renders nothing unless
 * two or more sheets hold data. A select, not tabs: a workbook can have a dozen sheets with long names, a list
 * handles that, and choosing a sheet re-reads the file rather than switching a panel.
 *
 * @category constructors
 */
export function SheetChooser({ sheets, chosen, onChoose, disabled = false }: SheetChooserProps) {
  const id = React.useId()
  const readable = A.filter(sheets, (sheet) => sheet.rowCount > 0)
  if (readable.length < 2) return null
  return (
    <Field className="max-w-md">
      <FieldLabel htmlFor={id}>
        Sheet {chosen.position} of {chosen.sheetCount}: {chosen.name}
      </FieldLabel>
      <Select
        value={chosen.name}
        disabled={disabled}
        // The sheets as data, so the trigger shows the chosen one's words before the list first opens.
        items={A.map(readable, (sheet) => ({ value: sheet.name, label: sheetLabel(sheet) }))}
        onValueChange={(next) => {
          const sheet = O.fromNullOr(next)
          if (O.isSome(sheet)) onChoose(sheet.value)
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {A.map(readable, (sheet) => (
            <SelectItem key={sheet.name} value={sheet.name}>
              {sheetLabel(sheet)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldDescription>{chosen.explanation}</FieldDescription>
    </Field>
  )
}
