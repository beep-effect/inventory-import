/**
 * An unfinished import shows its remaining rows and who loaded it. Only an editor can remove it.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { when, whenShort } from "@inventory/ui/Dates.rules"
import { navigate } from "@inventory/ui/Route.browser"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { leftToDecide } from "../Import/ImportWords.rules.ts"
import { giveView, removeImportOf } from "../Import/Imports.atoms.ts"
import { count } from "./UploadProgress.rules.ts"

/**
 * The open import and permissions used to present its resume action.
 *
 * @category models
 */
export type OpenImportProps = { readonly view: ImportView; readonly lead: boolean; readonly canImport: boolean }

/**
 * A file somebody loaded and nobody has confirmed: continue its review, or remove it. Removing asks first, because
 * the decisions made on it go with it. One that has already created items (confirmed once, then opened again) has
 * no Remove: the server keeps it with what it wrote.
 *
 * @category constructors
 */
export function OpenImport(props: OpenImportProps) {
  const { view } = props
  const registry = useAtomValue(registryOf)
  const giveNext = useAtomSet(giveView)
  const removing = useAtomValue(removeImportOf(view.id)).waiting
  const remove = useAtomSet(removeImportOf(view.id))
  return (
    <Item variant="outline" className="flex-wrap">
      <ItemContent className="min-w-56">
        <ItemTitle className="max-w-full">
          <span className="truncate">{view.fileName}</span>
        </ItemTitle>
        {/* Two descriptions, the same on a desk and a phone: what is left to do, then who loaded it and when. The
            first wraps where the card is narrow, so both of its counts are read on a phone; the second stays one
            line, since a wrapping one ended in a dot or split a name. A viewer is not told the rows need them. */}
        <ItemDescription>{leftToDecide(view.progress)}</ItemDescription>
        <ItemDescription>
          <span className="block truncate" title={when(view.createdAt)}>
            {view.startedBy} · {whenShort(view.createdAt, apiNow(registry))}
          </span>
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {props.canImport && A.isReadonlyArrayEmpty(view.createdRows) ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" disabled={removing}>
                Remove<span className="sr-only"> {view.fileName}</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove {view.fileName}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This deletes the {count(view.rowCount, "row")} it loaded from this file and any decisions made on
                  them. Nothing from it was imported, and the file itself is untouched.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep</AlertDialogCancel>
                <AlertDialogAction
                  // The card goes at once; a refusal puts it back and says why, and the server's yes is said the
                  // moment it comes. An address that names it is left first (`removeImportOf`).
                  onClick={() => remove(view)}
                >
                  Remove
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
        <Button
          // A viewer can look and cannot decide: for them it is not the screen's filled button, and it says "Open".
          variant={props.lead && props.canImport ? "default" : "outline"}
          onClick={() => {
            giveNext(view)
            navigate(importAddress(view.id, "review"), { replace: false })
          }}
        >
          {props.canImport ? "Continue" : "Open"}
          <span className="sr-only"> {view.fileName}</span>
        </Button>
      </ItemActions>
    </Item>
  )
}
