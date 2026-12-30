/**
 * Says above an import which of this device's offline choices it does not have.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { TriangleAlertIcon } from "lucide-react"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { deviceChoices } from "@inventory/catalog-web/Review/DeviceChoices.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { followDeviceDraftOf } from "./DeviceDraft.atoms.ts"
import { deviceDraftSentence } from "./SharedWords.rules.ts"

/**
 * The import whose offline choices are looked for
 *
 * @category models
 */
export interface DeviceDraftProps {
  readonly importId: ImportId
}

/**
 * The notice, with the way to the offline workspace. Nothing where every choice of this device is in the import.
 *
 * @category constructors
 */
export function DeviceDraft({ importId }: DeviceDraftProps) {
  useAtomMount(followDeviceDraftOf(importId))
  const found = useAtomValue(deviceChoices)
  const narrow = useAtomValue(isNarrow)
  if (!O.exists(found, (choices) => choices.importId === importId && choices.omitted > 0)) return null
  const words = O.map(found, deviceDraftSentence)
  if (O.isNone(words)) return null
  return (
    <Alert
      role="status"
      tabIndex={-1}
      data-device-choices={importId}
      className={narrow ? "mx-4 my-3 w-auto flex-none" : "mx-6 my-4 w-auto flex-none"}
    >
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{words.value.title}</AlertTitle>
      <AlertDescription>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="min-w-0">{words.value.text}</p>
          <Button variant="outline" size="xs" render={<a href="/offline-import/">Open the offline workspace</a>} />
        </div>
      </AlertDescription>
    </Alert>
  )
}
