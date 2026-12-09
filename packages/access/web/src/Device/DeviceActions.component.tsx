/**
 * The device approval page's buttons: Continue while no code is on the page, then Deny and Approve while the code
 * waits for a choice.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Button } from "@inventory/ui/components/button"

import { decideDevice, devicePending, deviceSaving, draftCode, requestedCode, submittedCode } from "./Device.atoms.ts"
import { deviceWords } from "./Device.data.ts"

/**
 * Continue with the typed code, or deny or approve the code on the page.
 *
 * @category constructors
 */
export function DeviceActions() {
  const code = useAtomValue(requestedCode)
  const draft = useAtomValue(draftCode)
  const pending = useAtomValue(devicePending)
  const saving = useAtomValue(deviceSaving)
  const submit = useAtomSet(submittedCode)
  const decide = useAtomSet(decideDevice)
  if (O.isNone(code))
    return (
      <Button type="button" disabled={Str.isEmpty(draft)} onClick={() => submit(O.some(draft))}>
        {deviceWords.continue}
      </Button>
    )
  if (!pending) return null
  return (
    <>
      <Button type="button" variant="outline" disabled={saving} onClick={() => decide(false)}>
        {deviceWords.deny}
      </Button>
      <Button type="button" disabled={saving} onClick={() => decide(true)}>
        {deviceWords.approve}
      </Button>
    </>
  )
}
