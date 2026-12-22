/**
 * Where the file goes in: the upload box, the upload under way with its Cancel in the box's place, or, for a viewer,
 * why there is none.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { member } from "@inventory/client/Member.atoms"

import { cancelUpload } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { UploadPicker } from "./UploadPicker.component.tsx"
import { uploadState } from "./UploadProgress.atoms.ts"
import { UploadProgress } from "./UploadProgress.component.tsx"

/**
 * Whether the reader may import or only look, whether Choose file is the screen's filled button, whether the file
 * could not be kept in this browser, and what a chosen file and a refused one do.
 *
 * @category models
 */
export type UploadBoxProps = {
  readonly canImport: boolean
  readonly viewOnly: boolean
  readonly lead: boolean
  readonly notKept: boolean
  readonly onFile: (file: File) => void
  readonly onProblem: (problem: O.Option<string>) => void
}

/**
 * A viewer is told why, where the control would be: a dimmed button that does nothing explains nothing.
 */
function ViewerNote() {
  const signedIn = useAtomValue(member)
  return (
    <div
      role="note"
      // A plain frame, not the upload box's dashes: dashes say "drop a file here".
      className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-lg border bg-muted/40 p-6 text-center"
    >
      <p className="text-sm font-medium">Importing needs an editor</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {O.match(signedIn, {
          onNone: () =>
            "You are a viewer, so you can open what is here and cannot load a file. An admin changes roles under People.",
          onSome: (actor) =>
            `You are a viewer in ${actor.organizationName}, so you can open what is here and cannot load a file. An admin changes roles under People.`
        })}
      </p>
    </div>
  )
}

/**
 * The viewer's note, the upload under way, or the upload box.
 *
 * @category constructors
 */
export function UploadBox(props: UploadBoxProps) {
  const state = useAtomValue(uploadState)
  const cancel = useAtomSet(cancelUpload)
  if (props.viewOnly) return <ViewerNote />
  if (!UploadState.isBusy(state)) return <UploadPicker {...props} />
  // While a file is read and saved the upload box is switched off (it takes no second file), and a switched off box
  // takes no pointer at all: Cancel inside it could not be pressed. The progress and its Cancel stand in the box's
  // place instead, outside it.
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6">
      <UploadProgress state={state} onCancel={() => cancel()} notKept={props.notKept} />
    </div>
  )
}
