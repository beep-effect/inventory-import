/**
 * The confirmation shown when signing out would discard work still held by this browser.
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@inventory/ui/components/alert-dialog"

import { confirmSignOut, signOutConfirmation } from "./Shell.atoms.ts"

/**
 * Shows the exact counts and lets the person keep working by staying signed in.
 *
 * @category constructors
 */
export function SignOutConfirmation() {
  const pending = useAtomValue(signOutConfirmation)
  const confirm = useAtomSet(confirmSignOut)
  if (O.isNone(pending)) return null
  const { decisions, files } = pending.value.unsent
  const counts = A.join(
    A.getSomes([
      files > 0 ? O.some(`${files} ${files === 1 ? "file" : "files"} not uploaded`) : O.none(),
      decisions > 0 ? O.some(`${decisions} ${decisions === 1 ? "decision" : "decisions"} not saved`) : O.none()
    ]),
    ", "
  )
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) confirm(false)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sign out and discard unsaved work?</AlertDialogTitle>
          <AlertDialogDescription>{counts}.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay signed in</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault()
              confirm(true)
            }}
          >
            Sign out
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
