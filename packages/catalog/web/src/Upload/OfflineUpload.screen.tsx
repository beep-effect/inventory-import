/**
 * Choose a CSV for this device without mounting the shared imports or sample loaders.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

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
  readonly onProblem: (message: string) => void
}

/**
 * The Upload step for a local CSV.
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
            <PageHeaderLine>.csv only</PageHeaderLine>
          </PageHeaderContent>
        </PageHeader>
        <div className="flex flex-col gap-4 px-4 sm:px-9">
          <UploadPicker
            csvOnly
            lead
            canImport={props.editable && !props.busy}
            onFile={props.choose}
            onProblem={(problem) => O.map(problem, props.onProblem)}
          />
        </div>
      </div>
    </div>
  )
}
