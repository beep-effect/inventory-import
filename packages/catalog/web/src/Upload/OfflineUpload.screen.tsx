/**
 * Choose a spreadsheet for this device without mounting the shared imports or sample loaders.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { maxFileBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"

import { UploadPicker } from "./UploadPicker.component.tsx"

/**
 * The shell owns progress and refusals as well as the chosen file.
 *
 * @category models
 */
export interface OfflineUploadProps {
  readonly choose: (file: File) => void
  readonly busy: boolean
  readonly editable: boolean
  /** True where the person came here by a press that is gone from the page, so that the keyboard goes on from here. */
  readonly focused: boolean
  /** The keyboard has arrived, so that a later visit of this step does not take it once more. */
  readonly onFocused: () => void
  readonly onProblem: (message: string) => void
  /** What becomes of the file once it is chosen, said beside the picker where there is something to say. */
  readonly note: O.Option<string>
}

const megabytes = (bytes: number) => `${bytes / (1024 * 1024)} MB`
const limits = `.csv up to ${megabytes(maxFileBytes.csv)} or .xlsx up to ${megabytes(maxFileBytes.xlsx)}`

/**
 * The Upload step for a file that stays on this device.
 *
 * @category constructors
 */
export function OfflineUpload(props: OfflineUploadProps) {
  return (
    <div data-upload-step="" className="relative h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col pb-8">
        <PageHeader>
          <PageHeaderContent>
            <PageHeaderTitle>Import items</PageHeaderTitle>
            <PageHeaderLine>{limits}</PageHeaderLine>
          </PageHeaderContent>
        </PageHeader>
        <div className="flex flex-col gap-4 px-4 sm:px-9">
          {O.isSome(props.note) ? <p className="text-sm">{props.note.value}</p> : null}
          <UploadPicker
            pageTakesFiles={false}
            lead
            focused={props.focused}
            onFocused={props.onFocused}
            canImport={props.editable && !props.busy}
            onFile={props.choose}
            onProblem={(problem) => O.map(problem, props.onProblem)}
          />
        </div>
      </div>
    </div>
  )
}
