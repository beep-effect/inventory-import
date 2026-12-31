/**
 * The Remove button of an open import, with the question it asks first. One whose confirm wrote has none until that is
 * taken back: the server keeps it with what it wrote.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"

import { removalAskedOf, removeImportOf } from "../Import/Imports.atoms.ts"
import { removalNotes } from "./RemovalNote.catalog.ts"
import { count } from "./UploadProgress.rules.ts"
import { removalNote, removeOffered } from "./UploadStep.rules.ts"

/**
 * The import whose Remove this is.
 *
 * @category models
 */
export type RemoveImportProps = { readonly line: OpenImportLine }

/**
 * Removes an import after asking: the decisions made on it go with it. Draws nothing where `removeOffered` says no: while
 * items it created are stored, or a confirm of it created or replaced items and was not taken back since.
 *
 * @category constructors
 */
export function RemoveImport(props: RemoveImportProps) {
  const { line } = props
  const removing = useAtomValue(removeImportOf(line.id)).waiting
  const remove = useAtomSet(removeImportOf(line.id))
  const say = useAtomValue(readerWording).say(removalNotes)
  const setAsked = useAtomSet(removalAskedOf(line.id))
  // The dialog keeps the line it was opened with, in its words and in the press, when the list is read again behind it:
  // the server refuses a removal that names an older change, so nobody removes decisions they were not told of.
  const asked = useAtomValue(removalAskedOf(line.id))
  if (!removeOffered(line)) return null
  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (open) setAsked(O.some(line))
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setAsked(O.none())
      }}
    >
      <AlertDialogTrigger render={<Button variant="ghost" disabled={removing} />}>
        Remove<span className="sr-only"> {line.fileName}</span>
      </AlertDialogTrigger>
      {O.match(asked, {
        onNone: () => null,
        onSome: (opened) => (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove {opened.fileName}?</AlertDialogTitle>
              <AlertDialogDescription>
                This deletes the {count(opened.rowCount, "row")} it loaded from this file and any decisions made on
                them. {say(removalNote(opened.history))}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose value="cancel">Keep</AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                variant="default"
                data-agent-confirm={`Deletes ${opened.fileName} and the decisions made on its rows`}
                // The card goes at once; a refusal puts it back and says why, and the server's yes is said the moment it
                // comes. An address that names it is left first (`removeImportOf`).
                action={() => {
                  remove(opened)
                }}
              >
                Remove
              </AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        )
      })}
    </AlertDialog>
  )
}
