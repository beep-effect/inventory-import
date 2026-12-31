/**
 * Connects the sign-out confirmation to the app's saved progress.
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { SignOutDialog } from "@inventory/access-web/Session/SignOutDialog.component"

import { confirmSignOut, signOutConfirmation } from "./Shell.atoms.ts"

/**
 * Shows the confirmation when there is unsent work and applies the person's choice.
 *
 * @category constructors
 */
export function SignOutConfirmation() {
  const pending = useAtomValue(signOutConfirmation)
  const confirm = useAtomSet(confirmSignOut)
  if (O.isNone(pending)) return null
  const { staying, unsent } = pending.value
  const { decisions, files, offline, unavailable } = unsent
  return (
    <SignOutDialog
      decisions={decisions}
      files={files}
      discards={files + decisions > (staying ? offline : 0)}
      unavailable={unavailable}
      staying={staying}
      onConfirm={confirm}
    />
  )
}
