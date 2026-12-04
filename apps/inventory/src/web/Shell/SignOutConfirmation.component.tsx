/**
 * The confirmation shown when signing out would discard work still held by this browser.
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { SignOutCopy, signOutBook } from "@inventory/access-web/Session/SignOut.catalog"
import { readerWording } from "@inventory/client/Reader.atoms"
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
  const say = useAtomValue(readerWording).say(signOutBook)
  const { Decisions, Files, Leave, Stay, Title } = SignOutCopy.cases
  if (O.isNone(pending)) return null
  const { decisions, files } = pending.value.unsent
  const counts = A.join(
    A.getSomes([
      files > 0 ? O.some(say(Files.make({ count: files }))) : O.none(),
      decisions > 0 ? O.some(say(Decisions.make({ count: decisions }))) : O.none()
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
          <AlertDialogTitle>{say(Title.make({}))}</AlertDialogTitle>
          <AlertDialogDescription>{counts}.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{say(Stay.make({}))}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault()
              confirm(true)
            }}
          >
            {say(Leave.make({}))}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
