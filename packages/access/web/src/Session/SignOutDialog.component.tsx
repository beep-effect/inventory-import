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
  /** Whether signing out discards any of what is counted. Work that stays on the device is counted and not discarded. */
  readonly discards: boolean
  /** Whether this browser could not say if it keeps anything for working without a connection. */
  readonly unavailable: boolean
  /** Whether files for working without a connection are here and could not be locked. */
  readonly staying: boolean
  readonly onConfirm: (discard: boolean) => void
}

/**
 * Shows the exact counts, what could not be counted and what stays, using {@link signOutBook}, and lets the person keep working by staying signed in.
 *
 * @category constructors
 */
export function SignOutDialog({ files, decisions, discards, unavailable, staying, onConfirm }: SignOutDialogProps) {
  const say = useAtomValue(readerWording).say(signOutBook)
  const { Ask, Decisions, Files, Leave, Stay, Staying, Title, Unavailable } = SignOutCopy.cases
  const counts = A.join(
    A.getSomes([
      files > 0 ? O.some(say(Files.make({ count: files }))) : O.none(),
      decisions > 0 ? O.some(say(Decisions.make({ count: decisions }))) : O.none()
    ]),
    ", "
  )
  const lost = Str.isEmpty(counts) ? O.none() : O.some(`${counts}.`)
  const title = say(discards ? Title.make({}) : Ask.make({}))
  const left = O.firstSomeOf([
    O.liftPredicate(Staying.make({}), () => staying),
    O.liftPredicate(Unavailable.make({}), () => unavailable)
  ]).pipe(O.map(say))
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
          <AlertDialogDescription>{A.join(A.getSomes([lost, left]), " ")}</AlertDialogDescription>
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
