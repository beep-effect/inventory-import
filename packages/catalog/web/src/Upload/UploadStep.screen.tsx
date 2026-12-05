/**
 * This step lets the person pick a file, drop one or open a sample, and shows uploads already on their way.
 * Send all three choices through the same upload checks.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import * as React from "react"

import { inputInPicker } from "@beep/browser/Dom"

import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { request } from "@inventory/client/Http.browser"
import { member } from "@inventory/client/Member.atoms"
import { sayError } from "@inventory/client/SayError.rules"
import { useSavedProgress } from "@inventory/review/SavedProgress/SavedProgress.hook"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { FileUpload, FileUploadDropzone } from "@inventory/ui/components/file-upload"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"

import { PastImportsShort } from "../Activity/PastImports.component.tsx"
import { catalogRuntime } from "../Catalog.runtime.ts"
import { resultOf } from "../Catalog/Drawn.rules.ts"
import { NewerVersion } from "../Catalog/NewerVersion.component.tsx"
import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { openImports as openImportsRead } from "../Import/Imports.atoms.ts"
import { ImportStep } from "../Import/values/ImportStep.value.ts"
import { OpenImport } from "./OpenImport.component.tsx"
import { cancelUpload, fileOverPage, startUpload, uploadProblem } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { uploadState } from "./UploadProgress.atoms.ts"
import { UploadProgress } from "./UploadProgress.component.tsx"
import { UploadEnd } from "./values/UploadEnd.value.ts"
import { UploadFailureStep } from "./values/UploadFailureStep.value.ts"

/**
 * What the picker offers: the spreadsheets the reader takes, and the ones it recognises to say how to convert them
 * (an old .xls, an .ods), so those still get their own sentence. Anything else is refused before it is read.
 */
const pickable = ".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.xlsb,.ods"

const samples = [
  { name: "items_messy.csv", href: "/samples/items_messy.csv" },
  { name: "items_clean.csv", href: "/samples/items_clean.csv" }
] as const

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
  const startOne = useAtomSet(startUpload)
  const cancel = useAtomSet(cancelUpload)
  const signedIn = useAtomValue(member)
  const progress = useSavedProgress(
    O.map(signedIn, (actor) => ({ organizationId: actor.organizationId, memberId: actor.id, screen: "upload" })),
    catalogRuntime()
  )
  const [problem, setProblem] = useAtom(uploadProblem)
  const picker = React.useRef<HTMLDivElement>(null)
  // Every file somebody loaded and has not confirmed, each on its own: coming back resumes one or removes it.
  const openRead = useAtomValue(openImportsRead)
  const openImports = resultOf(openRead)
  const askOpenAgain = useAtomRefresh(openImportsRead)
  const open = openImports.data
  const views = open.pipe(
    O.map((data) => data.views),
    O.match({ onNone: A.empty, onSome: (views) => views })
  )
  const busy = UploadState.isBusy(state)

  // Keeps the file until the upload ends: arrived or cancelled, nothing is left to continue; a file that cannot be
  // staged (its own problem) or a save the server refused for good is not worth sending again; a save that failed
  // (the network, a server error) can be continued.
  const { keepFile, save, clear } = progress
  const send = (file: File) => {
    keepFile(file)
    save({
      step: "upload",
      file: S.decodeOption(StoredFile)({
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        sheet: null
      }),
      review: O.none()
    })
    startOne({
      file,
      sheet: O.none(),
      // A save that failed keeps the file, for Continue; any other ending lets it go.
      onEnd: (end) =>
        UploadEnd.match(end, {
          Arrived: () => clear(),
          Cancelled: () => clear(),
          Refused: () => clear(),
          // Refused for good by the server: Continue would only be refused again.
          Rejected: () => clear(),
          Failed: ({ step }) => {
            if (UploadFailureStep.is.Read(step)) clear()
          },
          // Kept: after the reload, Continue reads it again from this browser.
          Outdated: () => {}
        })
    })
  }
  // A file whose upload stopped with the page. Not offered once an import of it exists: a reload while the server
  // was preparing it still finished it, and it is in the list above.
  const stopped = O.flatMap(progress.saved, (saved) =>
    ImportStep.is.upload(saved.step) ? O.map(saved.file, (file) => ({ file, savedAt: saved.savedAt })) : O.none()
  )
  const landed = O.exists(stopped, ({ file, savedAt }) =>
    A.some(views, (view) => view.fileName === file.name && DateTime.isGreaterThanOrEqualTo(view.createdAt, savedAt))
  )
  // One filled button on the screen: Continue when a file stopped, else the first open import, else Choose file.
  const offered = O.isSome(stopped) && !landed && !busy && props.canImport
  const resume = () =>
    O.map(stopped, ({ file: stopped }) => {
      progress.file((file) =>
        O.match(file, {
          onSome: send,
          onNone: () => {
            clear()
            setProblem(O.some(`${stopped.name} is no longer kept in this browser. Choose it again.`))
          }
        })
      )
    })

  const takeSample = (sample: (typeof samples)[number]) => {
    setProblem(O.none())
    // An answer that is not the file, or no answer at all, says the same: the link beside it still works.
    const unloaded = () => {
      setProblem(
        O.some(`The sample ${sample.name} could not be loaded. Download it with the link beside it and choose it.`)
      )
    }
    catalogRuntime().runFork(
      request(sample.href).pipe(
        Effect.flatMap((response) =>
          response.ok
            ? Effect.map(
                HttpClientResponse.fromWeb(HttpClientRequest.get(sample.href), response).arrayBuffer,
                (bytes) => send(new File([bytes], sample.name))
              )
            : Effect.sync(unloaded)
        ),
        Effect.catch(() => Effect.sync(unloaded))
      )
    )
  }

  const fileInput = () => inputInPicker(picker)
  const dragging = useAtomValue(fileOverPage) && props.canImport && !busy

  const failed = O.liftPredicate(UploadState.State.guards.Failed)(state)
  const outdated = UploadState.State.guards.Outdated(state)
  const refused = O.map(O.liftPredicate(UploadState.State.guards.Refused)(state), (state) => state.problem)
  return (
    <div
      data-upload-step=""
      // The page hands a dropped file to the step only while it takes one (not a viewer, not an upload under way).
      data-takes-files={props.canImport && !busy ? "" : undefined}
      className="relative h-full overflow-y-auto"
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col pb-8">
        <PageHeader>
          <PageHeaderContent>
            <PageHeaderTitle>Import items</PageHeaderTitle>
            <PageHeaderLine>.csv or .xlsx</PageHeaderLine>
          </PageHeaderContent>
        </PageHeader>
        <div className="flex flex-col gap-4 px-4 sm:px-9">
          {O.isSome(openImports.error) ? (
            // Not knowing is not the same as none: without this the screen would look as if no file were waiting.
            <Alert>
              <AlertTitle>Files loaded earlier could not be listed</AlertTitle>
              <AlertDescription>
                <p>
                  They are safe.{" "}
                  {O.match(openImports.error, {
                    onNone: () => "Files loaded earlier could not be listed.",
                    onSome: (error) => sayError(error, { fields: {} }).sentence
                  })}
                </p>
                <Button variant="outline" size="sm" onClick={askOpenAgain}>
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}
          {outdated ? (
            // The page is older than the server: the person reloads when ready; the page never reloads by itself. In
            // the place of the offer to continue, which would only fail the same way until the page is reloaded.
            <NewerVersion />
          ) : null}
          {stopped.pipe(
            O.filter(() => offered && !outdated),
            O.match({
              onNone: () => null,
              onSome: ({ file: stopped }) => (
                <Item variant="outline" className="flex-wrap">
                  <ItemContent className="min-w-56">
                    <ItemTitle className="max-w-full">
                      <span className="truncate">{stopped.name}</span>
                    </ItemTitle>
                    <ItemDescription>
                      Stopped before it was saved. Continue reads it again from this browser.
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button variant="ghost" onClick={clear}>
                      Start again
                    </Button>
                    <Button onClick={resume}>
                      Continue<span className="sr-only"> {stopped.name}</span>
                    </Button>
                  </ItemActions>
                </Item>
              )
            })
          )}
          {A.isReadonlyArrayEmpty(views) ? null : (
            <ul aria-label="Files not imported yet" className="flex flex-col gap-2">
              {A.map(views, (view, index) => (
                <li key={view.id}>
                  <OpenImport view={view} lead={index === 0 && !offered} canImport={props.canImport} />
                </li>
              ))}
            </ul>
          )}
          {O.match(open, {
            onNone: () => null,
            onSome: (open) =>
              open.older === 0 ? null : (
                <p className="text-sm text-muted-foreground">
                  {wholeNumber.format(open.older)} older {open.older === 1 ? "file is" : "files are"} not shown.{" "}
                  {props.canImport
                    ? `Remove or import one above to see ${open.older === 1 ? "it" : "them"}.`
                    : `${open.older === 1 ? "It appears" : "They appear"} once an editor removes or imports one above.`}
                </p>
              )
          })}
          {props.viewOnly ? (
            // A viewer is told why, where the control would be: a dimmed button that does nothing explains nothing.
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
          ) : busy ? (
            // While a file is read and saved the upload box is switched off (it takes no second file), and a switched
            // off box takes no pointer at all: Cancel inside it could not be pressed. The progress and its Cancel
            // stand in the box's place instead, outside it.
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6">
              <UploadProgress state={state} onCancel={() => cancel()} notKept={progress.notKept} />
            </div>
          ) : (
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
                  setProblem(O.none())
                  send(file)
                })
              }
              // The kit's own words ("File type not accepted") are not the person's: say what the file is not.
              onFileReject={dual(2, (file: File, why: string): void =>
                setProblem(
                  O.some(
                    why === "File type not accepted"
                      ? `"${file.name}" is not a spreadsheet. Choose a .csv or .xlsx file.`
                      : why
                  )
                )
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
                  variant={A.isReadonlyArrayEmpty(views) && !offered ? "default" : "outline"}
                  disabled={!props.canImport}
                  onClick={(event) => {
                    event.stopPropagation()
                    O.map(fileInput(), (input) => input.click())
                  }}
                >
                  Choose file
                </Button>
              </FileUploadDropzone>
            </FileUpload>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <span className="text-muted-foreground max-sm:w-full">Sample files</span>
            {A.map(samples, (sample) => (
              <span key={sample.name} className="flex items-center gap-2">
                {props.viewOnly ? null : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!props.canImport || busy}
                    onClick={() => takeSample(sample)}
                  >
                    Use {sample.name}
                  </Button>
                )}
                <Button variant="link" size="sm" asChild>
                  <a href={sample.href} download>
                    Download
                    {/* With no "Use" button beside it, the link has to name its file itself. */}
                    <span className={props.viewOnly ? undefined : "sr-only"}> {sample.name}</span>
                  </a>
                </Button>
              </span>
            ))}
          </div>

          {O.match(refused, {
            onNone: () => null,
            onSome: (refused) => (
              // The file's own problem, as data: what is wrong with it, then what to do. Nothing was saved.
              <Alert variant="destructive" aria-live="polite">
                <AlertTitle>{fileProblemTitle(refused.kind, "items")}</AlertTitle>
                <AlertDescription>
                  <p>{refused.problem}</p>
                  <p>{refused.todo}</p>
                </AlertDescription>
              </Alert>
            )
          })}
          {problem.pipe(
            O.orElse(() => O.map(failed, (failure) => failure.message)),
            O.match({
              onNone: () => null,
              onSome: (message) => (
                <Alert variant="destructive">
                  <AlertTitle>
                    {O.exists(failed, (failure) => UploadFailureStep.is.Save(failure.step))
                      ? "The file was not saved"
                      : "The file was not read"}
                  </AlertTitle>
                  <AlertDescription>{message}</AlertDescription>
                </Alert>
              )
            })
          )}
        </div>
        <PastImportsShort />
      </div>
      {dragging ? (
        // Over the whole page while a file is held above it. It takes no pointer events: the drop lands on the page.
        <div
          aria-hidden
          className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-background/90"
        >
          <span className="text-base font-medium">Drop the file to load it</span>
        </div>
      ) : null}
    </div>
  )
}
