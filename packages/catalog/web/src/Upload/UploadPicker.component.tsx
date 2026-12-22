/** The file drop target shared by the online and device-only Upload steps.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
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

/** The enabled state and destination of a single file.
 *
 * @category models
 */
export interface UploadPickerProps {
  readonly canImport: boolean
  readonly lead: boolean
  readonly csvOnly?: boolean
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
      accept={props.csvOnly === true ? ".csv" : pickable}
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
      onReject={(rejected) =>
        O.map(A.head(rejected), ({ file, reasons }) =>
          props.onProblem(
            O.some(
              props.csvOnly === true
                ? "Choose one .csv file for offline review."
                : rejectedSentence({ fileName: file.name, reasons })
            )
          )
        )
      }
    >
      <FileUploadDropzone className="min-h-40">
        {/* Nobody drags a file on a phone. */}
        <span className="text-center text-sm text-muted-foreground max-md:hidden">
          {props.csvOnly === true ? "Drop a CSV file here" : "Drop a file here, or anywhere on this page"}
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
