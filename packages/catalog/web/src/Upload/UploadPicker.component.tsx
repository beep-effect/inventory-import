/** The file drop target shared by the online and device-only Upload steps.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

import * as React from "react"

import { inputInPicker } from "@beep/browser/Dom"

import { Button } from "@inventory/ui/components/button"
import { FileUpload, FileUploadDropzone } from "@inventory/ui/components/file-upload"

import { rejectedSentence } from "./UploadStep.rules.ts"

/**
 * What the picker offers: the spreadsheets the reader takes, and the ones it recognises to say how to convert them
 * (an old .xls, an .ods), so those still get their own sentence. Anything else is refused before it is read.
 */
const pickable = ".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.xlsb,.ods"

/** The box whose button had the focus when it went. A box of another page is another element, and gets nothing back. */
const leftFocus = MutableRef.make(O.none<Element>())

// The button that appears anew gets back the focus the one before it had, unless something else has it since. The
// waiting button between the two cannot have it, and says nothing of it.
const keepFocus = (button: HTMLButtonElement) => {
  if (button.disabled) return () => undefined
  const box = O.fromNullOr(button.parentElement)
  const isBack = leftFocus.pipe(
    MutableRef.get,
    O.exists((left) => left === button.parentElement)
  )
  if (isBack && document.activeElement === document.body) button.focus()
  return () => {
    MutableRef.set(
      leftFocus,
      O.filter(box, () => document.activeElement === button)
    )
  }
}

/** The enabled state and destination of a single file.
 *
 * @category models
 */
export interface UploadPickerProps {
  readonly canImport: boolean
  readonly lead: boolean
  /** True where the button takes the keyboard's focus as it appears. */
  readonly focused?: boolean
  /** Runs whenever the button has the keyboard's focus. */
  readonly onFocused?: () => void
  /** False where only the box itself takes a dropped file. */
  readonly pageTakesFiles?: boolean
  readonly onFile: (file: File) => void
  readonly onProblem: (problem: O.Option<string>) => void
}

/** Choose a spreadsheet without starting an upload until the caller accepts it.
 *
 * @category constructors
 */
export function UploadPicker(props: UploadPickerProps) {
  const picker = React.useRef<HTMLDivElement>(null)
  return (
    <FileUpload
      ref={picker}
      label="Items file"
      accept={pickable}
      maxFiles={1}
      value={[]}
      disabled={!props.canImport}
      // The words stay in the page's live region. An accepted file may still be refused once it is read, and the
      // page tells what became of it, so only a file that is turned away here is spoken of.
      announcement={({ rejected }) => (A.isReadonlyArrayNonEmpty(rejected) ? "File not accepted." : null)}
      // onAccept, not onValueChange: the kit calls onValueChange twice for one controlled choice, which staged
      // every chosen file twice.
      onAccept={(files) =>
        O.map(A.head(files), (file) => {
          props.onProblem(O.none())
          props.onFile(file)
        })
      }
      onReject={(rejected) =>
        O.map(A.head(rejected), ({ file, reasons }) =>
          props.onProblem(O.some(rejectedSentence({ fileName: file.name, reasons })))
        )
      }
    >
      <FileUploadDropzone className="min-h-40">
        {/* Nobody drags a file on a phone. */}
        <span className="text-center text-sm text-muted-foreground max-md:hidden">
          {props.pageTakesFiles === false ? "Drop a file here" : "Drop a file here, or anywhere on this page"}
        </span>
        {/* A plain button that opens the picker: wrapped in the upload's own trigger it stops being counted
            as the screen's one filled button. */}
        <Button
          ref={keepFocus}
          // A button that is still disabled cannot take the focus, so it appears anew once it can. It does so for
          // nothing else, or the focus would be lost again once it has arrived.
          key={props.canImport ? "ready" : "waiting"}
          variant={props.lead ? "default" : "outline"}
          disabled={!props.canImport}
          autoFocus={props.focused === true && props.canImport}
          onFocus={props.onFocused}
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
