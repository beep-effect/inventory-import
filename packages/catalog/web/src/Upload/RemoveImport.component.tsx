/**
 * The Remove button of an open import, with the question it asks first. One whose confirm wrote has none until that is
 * taken back: the server keeps it with what it wrote.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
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

import { removeImportOf } from "../Import/Imports.atoms.ts"
import { removalNotes } from "./RemovalNote.catalog.ts"
import { count } from "./UploadProgress.rules.ts"
import { removalNote, removeOffered } from "./UploadStep.rules.ts"

/**
 * The import whose Remove this is.
 *
 * @category models
 */
export type RemoveImportProps = { readonly view: ImportView }

/**
 * Removes an import after asking: the decisions made on it go with it. Draws nothing where `removeOffered` says no: while
 * items it created are stored, or a confirm of it created or replaced items and was not taken back since.
 *
 * @category constructors
 */
export function RemoveImport(props: RemoveImportProps) {
  const { view } = props
  const removing = useAtomValue(removeImportOf(view.id)).waiting
  const remove = useAtomSet(removeImportOf(view.id))
  const say = useAtomValue(readerWording).say(removalNotes)
  if (!removeOffered(view)) return null
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" disabled={removing} />}>
        Remove<span className="sr-only"> {view.fileName}</span>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {view.fileName}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the {count(view.rowCount, "row")} it loaded from this file and any decisions made on them.{" "}
            {say(removalNote(view.history))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose value="cancel">Keep</AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            variant="default"
            data-agent-confirm={`Deletes ${view.fileName} and the decisions made on its rows`}
            // The card goes at once; a refusal puts it back and says why, and the server's yes is said the moment it
            // comes. An address that names it is left first (`removeImportOf`).
            action={() => {
              remove(view)
            }}
          >
            Remove
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
