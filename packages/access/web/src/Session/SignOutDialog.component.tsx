/**
 * The confirmation shown when signing out would discard work still held by this browser.
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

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
  /** Whether this browser could not say if it keeps anything for working without a connection. */
  readonly unavailable: boolean
  readonly onConfirm: (discard: boolean) => void
}

/**
 * Shows the exact counts, and what could not be counted, using {@link signOutBook} and lets the person keep working by staying signed in.
 *
 * @category constructors
 */
export function SignOutDialog({ files, decisions, unavailable, onConfirm }: SignOutDialogProps) {
  const say = useAtomValue(readerWording).say(signOutBook)
  const { Ask, Decisions, Files, Leave, Stay, Title, Unavailable } = SignOutCopy.cases
  const counts = A.join(
    A.getSomes([
      files > 0 ? O.some(say(Files.make({ count: files }))) : O.none(),
      decisions > 0 ? O.some(say(Decisions.make({ count: decisions }))) : O.none()
    ]),
    ", "
  )
  const lost = Str.isEmpty(counts) ? O.none() : O.some(`${counts}.`)
  // Nothing was counted, so nothing is said to be lost.
  const title = say(Str.isEmpty(counts) ? Ask.make({}) : Title.make({}))
  const unknown = unavailable ? O.some(say(Unavailable.make({}))) : O.none()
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
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{A.join(A.getSomes([lost, unknown]), " ")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:flex-wrap">
          <AlertDialogClose size="touch" className="h-auto min-h-11 whitespace-normal" value="cancel">
            {say(Stay.make({}))}
          </AlertDialogClose>
          <AlertDialogClose
            size="touch"
            className="h-auto min-h-11 whitespace-normal"
            value="confirm"
            data-agent-confirm={title}
          >
            {say(Leave.make({}))}
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
