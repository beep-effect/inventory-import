/**
 * This button names the sheet used for the current import and lets the person choose another.
 * Offer it only while the original workbook is still in this tab and has more than one sheet with data.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { SheetIcon } from "lucide-react"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { openWorkbookOf } from "../Import/ImportView.atoms.ts"
import { SheetChooser } from "./SheetChooser.component.tsx"
import { startUpload } from "./Upload.atoms.ts"

/**
 * The import whose workbook is open.
 *
 * @category models
 */
export type SheetButtonProps = { readonly importId: ImportId }

/**
 * Which sheet of the workbook was read, and a way to read another one. Shows only while the workbook chosen in
 * this tab is still in memory and has more than one sheet with data: after a reload the browser no longer has the
 * file, and the sheet's name is in the review's activity instead. Another sheet is a new upload, so the person goes
 * to the upload screen and watches it there.
 *
 * @category constructors
 */
export function SheetButton({ importId }: SheetButtonProps) {
  const start = useAtomSet(startUpload)
  const opened = useAtomValue(openWorkbookOf(importId))
  return opened.pipe(
    O.filter((workbook) => A.filter(workbook.sheets, (sheet) => sheet.rowCount > 0).length >= 2),
    O.match({
      onNone: () => null,
      onSome: (workbook) => (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm">
              <SheetIcon aria-hidden />
              <span className="sr-only">Sheet: </span>
              {workbook.chosen.name}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-96">
            <SheetChooser
              sheets={workbook.sheets}
              chosen={workbook.chosen}
              onChoose={(sheet) => {
                start({ file: workbook.file, sheet: O.some(sheet), onEnd: () => {} })
                navigate(importAddress(importId, "upload"), { replace: false })
              }}
            />
          </PopoverContent>
        </Popover>
      )
    })
  )
}
