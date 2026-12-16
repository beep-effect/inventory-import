/**
 * This step lets the person pick a file, drop one or open a sample, and shows uploads already on their way.
 * Send all three choices through the same upload checks.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { member } from "@inventory/client/Member.atoms"
import { useSavedProgress } from "@inventory/review/SavedProgress/SavedProgress.hook"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"

import { PastImportsShort } from "../Activity/PastImports.component.tsx"
import { catalogRuntime } from "../Catalog.runtime.ts"
import { resultOf } from "../Catalog/Drawn.rules.ts"
import { NewerVersion } from "../Catalog/NewerVersion.component.tsx"
import { openImports as openImportsRead } from "../Import/Imports.atoms.ts"
import { DemoSampleScope, demoSampleReady } from "./DemoSample.runtime.ts"
import { startUpload, uploadProblem } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { UploadBox } from "./UploadBox.component.tsx"
import { UploadDrop } from "./UploadDrop.component.tsx"
import { UploadOpenError, UploadOpenList, UploadOpenStopped } from "./UploadOpen.component.tsx"
import { UploadProblems } from "./UploadProblems.component.tsx"
import { uploadState } from "./UploadProgress.atoms.ts"
import { UploadSamples } from "./UploadSamples.component.tsx"
import { continueOffered, stoppedOf } from "./UploadStep.rules.ts"
import { sendFile, takeSample } from "./UploadStep.runtime.ts"

function DemoSample() {
  const receive = useAtomValue(DemoSampleScope.use())
  useAtomSubscribe(demoSampleReady, receive, { immediate: true })
  return null
}

/**
 * The permissions that control the upload stage and its read-only view.
 *
 * @category models
 */
export type UploadStepProps = { readonly canImport: boolean; readonly viewOnly: boolean }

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
  const views = O.match(openImports.data, { onNone: A.empty, onSome: (data) => data.views })
  const busy = UploadState.isBusy(state)
  const send = (file: File) => sendFile({ progress, start, file })
  // A file whose upload stopped with the page. Not offered once an import of it exists.
  const stopped = stoppedOf(progress.saved)
  // One filled button on the screen: Continue when a file stopped, else the first open import, else Choose file.
  const offered = continueOffered({ stopped, views, busy, canImport: props.canImport })
  const outdated = UploadState.State.guards.Outdated(state)
  const resume = () =>
    O.map(stopped, ({ file: stopped }) => {
      progress.file((file) =>
        O.match(file, {
          onSome: send,
          onNone: () => {
            progress.clear()
            sayProblem(O.some(`${stopped.name} is no longer kept in this browser. Choose it again.`))
          }
        })
      )
    })
  const takes = props.canImport && !busy
  return (
    <div
      data-upload-step=""
      // The page hands a dropped file to the step only while it takes one (not a viewer, not an upload under way).
      data-takes-files={takes ? "" : undefined}
      className="relative h-full overflow-y-auto"
    >
      {props.canImport && !props.viewOnly && O.isSome(scope) ? (
        <DemoSampleScope.Provider key={progressKey(scope.value)} value={{ scope: scope.value, progress, start }}>
          <DemoSample />
        </DemoSampleScope.Provider>
      ) : null}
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
            views={views}
            older={O.map(openImports.data, (open) => open.older)}
            offered={offered}
            canImport={props.canImport}
          />
          <UploadBox
            canImport={props.canImport}
            viewOnly={props.viewOnly}
            lead={A.isReadonlyArrayEmpty(views) && !offered}
            notKept={progress.notKept}
            onFile={send}
            onProblem={sayProblem}
          />
          <UploadSamples
            viewOnly={props.viewOnly}
            takes={takes}
            onTake={(sample) => takeSample({ sample, send, sayProblem })}
          />
          <UploadProblems />
        </div>
        <PastImportsShort />
      </div>
      <UploadDrop takes={takes} />
    </div>
  )
}
