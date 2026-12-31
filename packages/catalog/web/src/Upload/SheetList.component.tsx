/**
 * The sheets of a workbook to choose from, each with its rows and a button that reads it. The upload step draws it
 * under a refused sheet, and the offline page before a draft.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { Button } from "@inventory/ui/components/button"

import { sayRowsInSheet } from "./RowCount.rules.ts"

/**
 * The workbook's name, its sheets with rows, the one the app would read, and what a press does.
 *
 * @category models
 */
export type SheetListProps = {
  readonly fileName: string
  readonly sheets: ReadonlyArray<SheetSummary>
  readonly suggested: O.Option<string>
  readonly disabled: boolean
  readonly onRead: (sheet: string) => void
}

function SheetLine(
  props: Pick<SheetListProps, "disabled" | "onRead"> & { readonly sheet: SheetSummary; readonly isSuggested: boolean }
) {
  const { disabled, isSuggested, onRead, sheet } = props
  return (
    <li className="flex items-center justify-between gap-4 border-b py-2 last:border-b-0">
      <span className="min-w-0">
        <span className="font-medium break-words">{sheet.name}</span>
        <span className="text-muted-foreground">
          {sheet.visibility === "visible" ? null : " (hidden)"} · {sayRowsInSheet(sheet.rowCount)}
          {isSuggested ? " · suggested" : null}
        </span>
      </span>
      <Button
        size="sm"
        variant={isSuggested ? "default" : "outline"}
        disabled={disabled}
        aria-label={`Read sheet ${sheet.name}`}
        onClick={() => onRead(sheet.name)}
      >
        Read this sheet
      </Button>
    </li>
  )
}

/**
 * Every sheet can be read, the refused one too: its row count here takes in the heading, so it does not say which sheet
 * is over the limit.
 *
 * @category constructors
 */
export function SheetList({ disabled, fileName, onRead, sheets, suggested }: SheetListProps) {
  return (
    <>
      <p className="text-sm">
        “{fileName}” has {sheets.length} sheets with rows. Only the one you choose is read.
      </p>
      <ul className="w-full border-y text-sm">
        {A.map(sheets, (sheet) => (
          <SheetLine
            key={sheet.position}
            sheet={sheet}
            isSuggested={O.contains(suggested, sheet.name)}
            disabled={disabled}
            onRead={onRead}
          />
        ))}
      </ul>
    </>
  )
}
