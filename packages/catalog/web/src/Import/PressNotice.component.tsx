/**
 * The line that says what became of a press on Import made before the page was loaded again.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerWording } from "@inventory/client/Reader.atoms"
import { Alert, AlertDescription } from "@inventory/ui/components/alert"

import { pressBeforeOf } from "./PressBefore.atoms.ts"
import { pressNotice } from "./PressBefore.rules.ts"

/**
 * The import the page shows.
 *
 * @category models
 */
export type PressNoticeProps = { readonly importId: ImportId }

/**
 * Drawn above the step, and above its skeleton while the import is still being read. Nothing where the tab kept no
 * press.
 *
 * @category constructors
 */
export function PressNotice(props: PressNoticeProps) {
  const found = useAtomValue(pressBeforeOf(props.importId))
  const reader = useAtomValue(readerWording)
  return O.isNone(found) ? null : (
    <div className="max-h-1/3 flex-none overflow-y-auto">
      <Alert role="status" className="mx-4 my-3 w-auto sm:mx-9">
        <AlertDescription>{reader.say(pressNotice(found.value), reviewNotices)}</AlertDescription>
      </Alert>
    </div>
  )
}
