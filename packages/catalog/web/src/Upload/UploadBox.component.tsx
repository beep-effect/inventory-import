/**
 * Where the file goes in: the upload box, the upload under way with its Cancel in the box's place, or, for a viewer,
 * why there is none.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as React from "react"

import { inputInPicker } from "@beep/browser/Dom"

import { member } from "@inventory/client/Member.atoms"
import { Button } from "@inventory/ui/components/button"
import { FileUpload, FileUploadDropzone } from "@inventory/ui/components/file-upload"

import { cancelUpload } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { uploadState } from "./UploadProgress.atoms.ts"
import { UploadProgress } from "./UploadProgress.component.tsx"
import { rejectedSentence } from "./UploadStep.rules.ts"

/**
 * What the picker offers: the spreadsheets the reader takes, and the ones it recognises to say how to convert them
 * (an old .xls, an .ods), so those still get their own sentence. Anything else is refused before it is read.
 */
const pickable = ".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.xlsb,.ods"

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
 * The upload box: drop a file or choose one.
 *
 * @category models
 */
type PickerProps = Omit<UploadBoxProps, "viewOnly" | "notKept">

function Picker(props: PickerProps) {
  const picker = React.useRef<HTMLDivElement>(null)
  return (
    <FileUpload
      ref={picker}
      label="Items file"
      accept={pickable}
      maxFiles={1}
      value={[]}
      disabled={!props.canImport}
      // onAccept, not onValueChange: the kit calls onValueChange twice for one controlled choice, which staged
      // every chosen file twice.
      onAccept={(files) =>
        O.map(A.head(files), (file) => {
          props.onProblem(O.none())
          props.onFile(file)
        })
      }
      onFileReject={dual(2, (file: File, why: string): void =>
        props.onProblem(O.some(rejectedSentence({ fileName: file.name, why })))
      )}
    >
      <FileUploadDropzone className="min-h-40">
        {/* Nobody drags a file on a phone. */}
        <span className="text-center text-sm text-muted-foreground max-md:hidden">
          Drop a file here, or anywhere on this page
        </span>
        {/* A plain button that opens the picker: wrapped in the upload's own trigger it stops being counted
            as the screen's one filled button. */}
        <Button
          variant={props.lead ? "default" : "outline"}
          disabled={!props.canImport}
          onClick={(event) => {
            event.stopPropagation()
            O.map(inputInPicker(picker), (input) => input.click())
          }}
        >
          Choose file
        </Button>
      </FileUploadDropzone>
    </FileUpload>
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
  if (!UploadState.isBusy(state)) return <Picker {...props} />
  // While a file is read and saved the upload box is switched off (it takes no second file), and a switched off box
  // takes no pointer at all: Cancel inside it could not be pressed. The progress and its Cancel stand in the box's
  // place instead, outside it.
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6">
      <UploadProgress state={state} onCancel={() => cancel()} notKept={props.notKept} />
    </div>
  )
}
