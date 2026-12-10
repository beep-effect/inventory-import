/**
 * The Take back button and the confirm that says what a take-back removes, puts back and keeps.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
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

import { takeBackImport } from "../Import/Imports.atoms.ts"
import { ChangedList } from "./ChangedList.component.tsx"
import { items, undoesSentence } from "./ResultStep.rules.ts"

/**
 * The import to take back, whether its take-back is ready, and what to do when the person confirms.
 *
 * @category models
 */
export type ResultTakeBackProps = {
  readonly view: ImportView
  readonly ready: boolean
  readonly onTakeBack: () => void
}

/**
 * Take back this import: the confirm names what it removes and puts back, lists the items it keeps because someone
 * changed them, and says the review's decisions are kept.
 *
 * @category constructors
 */
export function ResultTakeBack(props: ResultTakeBackProps) {
  const { changed, changedCount, removable, restorable } = props.view.takeBack
  const takingBack = useAtomValue(takeBackImport).waiting
  const disabled = takingBack || !props.ready
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="outline" disabled={disabled} />}>
        {takingBack ? "Taking back" : "Take back this import"}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Take back this import?</AlertDialogTitle>
          <AlertDialogDescription render={<div />}>
            <div className="flex flex-col gap-2">
              <p>
                This {undoesSentence(props.view)}.
                {changedCount === 0
                  ? null
                  : ` It keeps the ${changedCount === 1 ? "item" : `${changedCount} items`} someone changed since:`}
              </p>
              {changedCount === 0 ? null : <ChangedList items={changed} count={changedCount} />}
              <p>Your decisions in the review are kept, so you can review the file again and confirm it.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose value="cancel">Keep the items</AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            variant="default"
            disabled={disabled}
            data-agent-confirm="Takes back this import: removes the items it created and puts back the ones it changed"
            action={() => {
              props.onTakeBack()
            }}
          >
            {restorable === 0 ? `Take back ${items(removable)}` : "Take back this import"}
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
