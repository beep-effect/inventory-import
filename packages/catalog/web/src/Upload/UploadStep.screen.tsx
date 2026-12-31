/**
 * This step lets the person pick a file, drop one or open a sample, and shows uploads already on their way.
 * Send all three choices through the same upload checks.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import type * as React from "react"

import { member } from "@inventory/client/Member.atoms"
import { useSavedProgress } from "@inventory/review/SavedProgress/SavedProgress.hook"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"

import { PastImportsShort } from "../Activity/PastImports.component.tsx"
import { catalogRuntime } from "../Catalog.runtime.ts"
import { resultOf } from "../Catalog/Drawn.rules.ts"
import { NewerVersion } from "../Catalog/NewerVersion.component.tsx"
import { openImports as openImportsRead } from "../Import/Imports.atoms.ts"
import { DemoSample } from "./DemoSample.component.tsx"
import { startUpload, uploadProblem } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { UploadBox } from "./UploadBox.component.tsx"
import { UploadDrop } from "./UploadDrop.component.tsx"
import { UploadOpenError, UploadOpenList, UploadOpenStopped } from "./UploadOpen.component.tsx"
import { UploadProblems } from "./UploadProblems.component.tsx"
import { uploadState } from "./UploadProgress.atoms.ts"
import { UploadSamples } from "./UploadSamples.component.tsx"
import { continueOffered, stoppedOf } from "./UploadStep.rules.ts"
import { continueFile, sendFile, takeSample } from "./UploadStep.runtime.ts"

/**
 * The permissions that control the upload stage and its read-only view.
 *
 * @category models
 */
export type UploadStepProps = {
  readonly canImport: boolean
  readonly viewOnly: boolean
  /** The app's way to import without a connection, drawn under the file box. */
  readonly offlineOffer: React.ReactNode
}

/**
 * The first screen: choose or drop a file, or take the sample list, which goes through the same code. The chosen
 * file is kept in this browser until the server has it all (`useSavedProgress`): a reload or a closed tab in the
 * middle of an upload offers Continue, which reads the same file again, instead of asking for it again.
 *
 * @category constructors
 */
export function UploadStep(props: UploadStepProps) {
  const state = useAtomValue(uploadState)
  const start = useAtomSet(startUpload)
  const signedIn = useAtomValue(member)
  const scope = O.map(signedIn, (actor) => ({
    organizationId: actor.organizationId,
    memberId: actor.id,
    screen: "upload"
  }))
  const progress = useSavedProgress(scope, catalogRuntime())
  const sayProblem = useAtomSet(uploadProblem)
  // Every file somebody loaded and has not confirmed, each on its own: coming back resumes one or removes it.
  const imports = useAtomValue(openImportsRead)
  const openImports = resultOf(imports)
  const lines = O.match(openImports.data, { onNone: A.empty, onSome: (data) => data.imports })
  const busy = UploadState.isBusy(state)
  const read = (chosen: { readonly file: File; readonly sheet: O.Option<string> }) => {
    // What was said of an earlier file goes, so that it cannot stand in for the reason this one fails.
    sayProblem(O.none())
    sendFile({ progress, start, ...chosen })
  }
  const send = (file: File) => read({ file, sheet: O.none() })
  // A file whose upload stopped with the page. Not offered once an import of it exists.
  const stopped = stoppedOf(progress.saved)
  // One filled button on the screen: Continue when a file stopped, else the first open import, else Choose file.
  // A refused workbook that asks for another sheet is kept as well, and its own question stands in Continue's place.
  const offered = continueOffered({
    stopped,
    lines,
    busy: busy || UploadState.asksSheet(state),
    canImport: props.canImport
  })
  const outdated = UploadState.State.guards.Outdated(state)
  const resume = () => {
    sayProblem(O.none())
    return O.map(stopped, ({ file }) => continueFile({ progress, start, stopped: file, sayProblem }))
  }
  const takes = props.canImport && !busy
  return (
    <div
      data-upload-step=""
      // The page hands a dropped file to the step only while it takes one (not a viewer, not an upload under way).
      data-takes-files={takes ? "" : undefined}
      className="relative h-full overflow-y-auto"
    >
      <DemoSample
        canImport={props.canImport}
        viewOnly={props.viewOnly}
        scope={scope}
        progress={progress}
        start={start}
      />
      <div className="mx-auto flex w-full max-w-2xl flex-col pb-8">
        <PageHeader>
          <PageHeaderContent>
            <PageHeaderTitle>Import items</PageHeaderTitle>
            <PageHeaderLine>.csv or .xlsx</PageHeaderLine>
          </PageHeaderContent>
        </PageHeader>
        <div className="flex flex-col gap-4 px-4 sm:px-9">
          <UploadOpenError error={openImports.error} />
          {/* The page is older than the server: the person reloads when ready; the page never reloads by itself. In
              the place of the offer to continue, which would only fail the same way until the page is reloaded. */}
          {outdated ? <NewerVersion /> : null}
          {stopped.pipe(
            O.filter(() => offered && !outdated),
            O.match({
              onNone: () => null,
              onSome: ({ file }) => (
                <UploadOpenStopped name={file.name} onStartAgain={progress.clear} onContinue={resume} />
              )
            })
          )}
          <UploadOpenList
            lines={lines}
            older={O.map(openImports.data, (open) => open.older)}
            offered={offered}
            canImport={props.canImport}
          />
          <UploadBox
            canImport={props.canImport}
            viewOnly={props.viewOnly}
            lead={A.isReadonlyArrayEmpty(lines) && !offered}
            notKept={progress.notKept}
            onFile={send}
            onProblem={sayProblem}
          />
          {props.offlineOffer}
          <UploadSamples
            viewOnly={props.viewOnly}
            takes={takes}
            onTake={(sample) => takeSample({ sample, send, sayProblem })}
          />
          <UploadProblems canImport={props.canImport} onRead={read} />
        </div>
        <PastImportsShort />
      </div>
      <UploadDrop takes={takes} />
    </div>
  )
}
