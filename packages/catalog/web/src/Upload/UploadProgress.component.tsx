/**
 * Show the chosen file and its progress. Cancel stays available while the upload can still stop.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Button } from "@inventory/ui/components/button"
import { Progress } from "@inventory/ui/components/progress"

import { FileNotKeptLine } from "./FileNotKeptLine.component.tsx"
import { fileNameOf, progressOf } from "./Upload.rules.ts"
import * as UploadState from "./Upload.state.ts"
import { line } from "./UploadProgress.rules.ts"

/**
 * The progress and actions displayed while a file is uploading.
 *
 * @category models
 */
export type UploadProgressProps = {
  readonly state: UploadState.State
  readonly onCancel: () => void
  /** The browser would not keep the chosen file: said beside its name for as long as it is true. */
  readonly notKept: boolean
}

/**
 * The file on its way in: its name, how far it is, and Cancel while cancelling still stops something.
 *
 * @category constructors
 */
export function UploadProgress(props: UploadProgressProps) {
  const { state } = props
  const { done, total } = progressOf({ state })
  const fileName = fileNameOf(state)
  const stoppable = UploadState.isStoppable(state)
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <div role="status" className="flex w-full flex-col gap-1.5">
        <span className="truncate text-sm font-medium">{fileName}</span>
        <Progress
          value={O.match(total, {
            onNone: () => null,
            onSome: (total) => (total === 0 ? null : Math.round((done / total) * 100))
          })}
          aria-label={`Progress of ${fileName}`}
        />
        <span className="text-sm text-muted-foreground tabular-nums">{line(state)}</span>
        {props.notKept ? <FileNotKeptLine /> : null}
      </div>
      <Button variant="outline" size="sm" disabled={!stoppable} onClick={props.onCancel}>
        Cancel
      </Button>
    </div>
  )
}
