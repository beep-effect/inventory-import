/**
 * This picker shows which workbook sheet was read and why it was chosen. Choosing another sheet must
 * re-read the workbook using that sheet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import * as React from "react"

import type { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import type { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { Field, FieldDescription, FieldLabel } from "@inventory/ui/components/field"
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"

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

/**
 * The person sees which sheet of the workbook was read and why, and can read another one. Renders nothing unless
 * two or more sheets hold data. A native select, not tabs: a workbook can have a dozen sheets with long names, the
 * phone's own picker handles that, and choosing a sheet re-reads the file rather than switching a panel.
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
      <NativeSelect id={id} value={chosen.name} disabled={disabled} onChange={(event) => onChoose(event.target.value)}>
        {A.map(readable, (sheet) => (
          <NativeSelectOption key={sheet.name} value={sheet.name}>
            {sheet.name}
            {sheet.visibility === "visible" ? "" : " (hidden)"} · {sheet.rowCount}{" "}
            {sheet.rowCount === 1 ? "row" : "rows"}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <FieldDescription>{chosen.explanation}</FieldDescription>
    </Field>
  )
}
