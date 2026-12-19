/**
 * The confirmation shown when signing out would discard work still held by this browser.
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { readerWording } from "@inventory/client/Reader.atoms"
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@inventory/ui/components/alert-dialog"

import { SignOutCopy, signOutBook } from "./SignOut.catalog.ts"

/**
 * Unsaved work across the account's organizations and the callback {@link SignOutDialog} runs on confirmation.
 *
 * @category models
 */
export interface SignOutDialogProps {
  readonly files: number
  readonly decisions: number
  readonly onConfirm: (discard: boolean) => void
}

/**
 * Shows the exact counts using {@link signOutBook} and lets the person keep working by staying signed in.
 *
 * @category constructors
 */
export function SignOutDialog({ files, decisions, onConfirm }: SignOutDialogProps) {
  const say = useAtomValue(readerWording).say(signOutBook)
  const { Decisions, Files, Leave, Stay, Title } = SignOutCopy.cases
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
      // Every way out closes the dialog: Leave reports its value, so it signs out; Stay and Escape keep the person in.
      onOpenChange={(open, details) => {
        if (!open) onConfirm(details.returnValue === "confirm")
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{say(Title.make({}))}</AlertDialogTitle>
          <AlertDialogDescription>{counts}.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:flex-wrap">
          <AlertDialogClose size="touch" className="h-auto min-h-11 whitespace-normal" value="cancel">
            {say(Stay.make({}))}
          </AlertDialogClose>
          <AlertDialogClose
            size="touch"
            className="h-auto min-h-11 whitespace-normal"
            value="confirm"
            data-agent-confirm={say(Title.make({}))}
          >
            {say(Leave.make({}))}
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
