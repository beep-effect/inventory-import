/**
 * This step lets the person pick a file, drop one or open a sample, and shows uploads already on their way.
 * Send all three choices through the same upload checks.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { data, droppedFiles, inputInPicker, query } from "@beep/browser/Dom.browser"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { fileProblemTitle } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { request } from "@inventory/client/Http.browser"
import { member, ofMember } from "@inventory/client/Member.atoms"
import { fileNotKept, sayError } from "@inventory/client/SayError.rules"
import { useSavedProgress } from "@inventory/review/SavedProgress/SavedProgress.hook"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"
import { when, whenShort } from "@inventory/ui/Dates.rules"
import { ListTable } from "@inventory/ui/ListTable.component"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"
import { FileUpload, FileUploadDropzone } from "@inventory/ui/components/file-upload"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"
import { Progress } from "@inventory/ui/components/progress"

import { pastImportRows, pastImportShortColumnList } from "./Activity/PastImports.atoms.ts"
import { catalogRuntime } from "./Catalog.runtime.ts"
import { resultOf } from "./Catalog/Drawn.rules.ts"
import { NewerVersion } from "./Catalog/NewerVersion.component.tsx"
import { importAddress } from "./Import/ImportAddress.rules.ts"
import { leftToDecide } from "./Import/ImportWords.rules.ts"
import { giveView, openImports as openImportsRead, pastImports, removeImportOf } from "./Import/Imports.atoms.ts"
import { ImportStep } from "./Import/values/ImportStep.value.ts"
import { UploadEnd, cancelUpload, startUpload, uploadState } from "./Upload/Upload.atoms.ts"
import {
  RowEstimate,
  UploadFailureStep,
  UploadState,
  fileNameOf,
  isBusy,
  isStoppable,
  progressOf
} from "./Upload/Upload.state.ts"

/**
 * What the picker offers: the spreadsheets the reader takes, and the ones it recognises to say how to convert them
 * (an old .xls, an .ods), so those still get their own sentence. Anything else is refused before it is read.
 */
const pickable = ".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.xlsb,.ods"

const samples = [
  { name: "items_messy.csv", href: "/samples/items_messy.csv" },
  { name: "items_clean.csv", href: "/samples/items_clean.csv" }
] as const

const whole = new Intl.NumberFormat()
/** A number with its noun: "1 row", "1,200 rows". */
const count: {
  (noun: string): (n: number) => string
  (n: number, noun: string): string
} = dual(2, (n: number, noun: string): string => `${whole.format(n)} ${noun}${n === 1 ? "" : "s"}`)

/** Where an upload stands, in words and numbers: "Reading 12,400 of about 50,000 rows". */
const line = (state: UploadState): string => {
  const { done, total } = progressOf({ state })
  return UploadState.matchOrElse(
    state,
    {
      Reading: ({ rows }) =>
        O.match(total, {
          onNone: () => "Reading",
          onSome: (total) =>
            `Reading ${whole.format(done)} of ${RowEstimate.guards.counted(rows) ? "" : "about "}${whole.format(total)} rows`
        }),
      Saving: ({ rows }) => `Saving ${whole.format(done)} of ${whole.format(rows)} rows`,
      Preparing: () => "Preparing the review",
      Cancelling: () => "Cancelling"
    },
    () => ""
  )
}

/** The file on its way in: its name, how far it is, and Cancel while cancelling still stops something. */
function UploadProgress(props: {
  readonly state: UploadState
  readonly onCancel: () => void
  /** The browser would not keep the chosen file: said beside its name for as long as it is true. */
  readonly notKept: boolean
}) {
  const { state } = props
  const { done, total } = progressOf({ state })
  const fileName = fileNameOf(state)
  const stoppable = isStoppable(state)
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

/** The line for a chosen file the browser would not keep: `sayError`'s own words for it, not an error's colour. */
function FileNotKeptLine() {
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {fileNotKept.title}. {fileNotKept.sentence}
    </p>
  )
}

const carriesFiles = (event: DragEvent): boolean =>
  O.exists(O.fromNullishOr(event.dataTransfer), (transfer) => A.contains(transfer.types, "Files"))

/**
 * The Upload step's frame while it is on the page (`data-upload-step`), found at the moment of a drop: the page hands
 * it a file only then, and only while it says it takes one (`data-takes-files`). A file dropped anywhere on the page
 * goes in through the upload's own input, so it meets the same checks as a chosen one: one way in.
 */
const stepOnPage = (): O.Option<HTMLElement> => query({ selector: "[data-upload-step]", root: document })

const giveStep: {
  (files: ReadonlyArray<File>): (step: HTMLElement) => void
  (step: HTMLElement, files: ReadonlyArray<File>): void
} = dual(2, (step: HTMLElement, files: ReadonlyArray<File>): void => {
  const input = query<HTMLInputElement>({ selector: 'input[type="file"]', root: step })
  if (O.isNone(input) || A.isReadonlyArrayEmpty(files)) return
  const transfer = new DataTransfer()
  for (const file of files) transfer.items.add(file)
  input.value.files = transfer.files
  input.value.dispatchEvent(new Event("change", { bubbles: true }))
})

/**
 * Whether a file is being dragged over the page, and the page's one way to take a dropped file. dragenter and
 * dragleave fire for every element the pointer crosses: the page is left when they balance.
 *
 * The whole page takes a dropped file, not only the dashed box: a file let go beside the box would otherwise make the
 * browser open it and leave the app. One `drop` listener cancels the drop, hands the files to the step and only then
 * lowers the flag, and it stays the same listener for as long as the step is on screen. Two listeners did this once:
 * the first lowered the flag, the step drew again in the gap the browser leaves between listeners, and the second,
 * the one that cancels, was taken off the window before it ran. While the step takes no file (a viewer, an upload
 * under way) the drop is swallowed, so the page stays, and nothing is read. The dashed box takes a file dropped on it
 * itself.
 */
const fileOverPage: Atom.Atom<boolean> = Atom.readable((get) => {
  let depth = 0
  const enter = (event: DragEvent) => {
    if (!carriesFiles(event)) return
    depth += 1
    get.setSelf(true)
  }
  const leave = (event: DragEvent) => {
    if (!carriesFiles(event)) return
    depth = Math.max(0, depth - 1)
    if (depth === 0) get.setSelf(false)
  }
  // Without this the browser refuses the drop and opens the file instead.
  const hold = (event: DragEvent) => {
    if (carriesFiles(event)) event.preventDefault()
  }
  const drop = (event: DragEvent) => {
    if (!carriesFiles(event)) return
    const step = stepOnPage()
    if (!event.defaultPrevented && O.isSome(step)) {
      event.preventDefault()
      if (O.isSome(data("takesFiles")(step.value)))
        giveStep(step.value, O.match(droppedFiles(event), { onNone: A.empty, onSome: A.fromIterable }))
    }
    depth = 0
    get.setSelf(false)
  }
  window.addEventListener("dragenter", enter)
  window.addEventListener("dragleave", leave)
  window.addEventListener("dragover", hold)
  window.addEventListener("drop", drop)
  get.addFinalizer(() => {
    window.removeEventListener("dragenter", enter)
    window.removeEventListener("dragleave", leave)
    window.removeEventListener("dragover", hold)
    window.removeEventListener("drop", drop)
  })
  return false
})

/**
 * A file somebody loaded and nobody has confirmed: continue its review, or remove it. Removing asks first, because
 * the decisions made on it go with it. One that has already created items (confirmed once, then opened again) has
 * no Remove: the server keeps it with what it wrote.
 */
function OpenImport(props: { readonly view: ImportView; readonly lead: boolean; readonly canImport: boolean }) {
  const { view } = props
  const registry = useAtomValue(registryOf)
  const giveNext = useAtomSet(giveView)
  const removing = useAtomValue(removeImportOf(view.id)).waiting
  const remove = useAtomSet(removeImportOf(view.id))
  return (
    <Item variant="outline" className="flex-wrap">
      <ItemContent className="min-w-56">
        <ItemTitle className="max-w-full">
          <span className="truncate">{view.fileName}</span>
        </ItemTitle>
        {/* Two descriptions, the same on a desk and a phone: what is left to do, then who loaded it and when. The
            first wraps where the card is narrow, so both of its counts are read on a phone; the second stays one
            line, since a wrapping one ended in a dot or split a name. A viewer is not told the rows need them. */}
        <ItemDescription>{leftToDecide(view.progress)}</ItemDescription>
        <ItemDescription>
          <span className="block truncate" title={when(view.createdAt)}>
            {view.startedBy} · {whenShort(view.createdAt, apiNow(registry))}
          </span>
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {props.canImport && A.isReadonlyArrayEmpty(view.createdRows) ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" disabled={removing}>
                Remove<span className="sr-only"> {view.fileName}</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove {view.fileName}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This deletes the {count(view.rowCount, "row")} it loaded from this file and any decisions made on
                  them. Nothing from it was imported, and the file itself is untouched.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep</AlertDialogCancel>
                <AlertDialogAction
                  // The card goes at once; a refusal puts it back and says why, and the server's yes is said the
                  // moment it comes. An address that names it is left first (`removeImportOf`).
                  onClick={() => remove(view)}
                >
                  Remove
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
        <Button
          // A viewer can look and cannot decide: for them it is not the screen's filled button, and it says "Open".
          variant={props.lead && props.canImport ? "default" : "outline"}
          onClick={() => {
            giveNext(view)
            navigate(importAddress(view.id, "review"), { replace: false })
          }}
        >
          {props.canImport ? "Continue" : "Open"}
          <span className="sr-only"> {view.fileName}</span>
        </Button>
      </ItemActions>
    </Item>
  )
}

/**
 * The files imported before, last confirmed first, each a link to its result: what it imported, what it left out,
 * the take-back. Shown once there is one; a failure to list them says so instead of looking like none.
 */
function PastImports() {
  const pastRead = useAtomValue(pastImports)
  const past = resultOf(pastRead)
  const askPastAgain = useAtomRefresh(pastImports)
  if (O.isSome(past.error)) {
    return (
      <div className="px-4 pt-6 sm:px-9">
        <Alert>
          <AlertTitle>Past imports could not be listed</AlertTitle>
          <AlertDescription>
            <p>
              They are safe.{" "}
              {O.match(past.error, {
                onNone: () => "Past imports could not be listed.",
                onSome: (error) => sayError(error, { fields: {} }).sentence
              })}
            </p>
            <Button variant="outline" size="sm" onClick={askPastAgain}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    )
  }
  const listed = O.match(
    O.map(past.data, (data) => data.imports),
    { onNone: A.empty, onSome: (imports) => imports }
  )
  if (A.isReadonlyArrayEmpty(listed)) return null
  const older = O.map(past.data, (data) => data.older)
  return (
    <section aria-labelledby="past-imports" className="flex flex-col pt-6">
      <h2 id="past-imports" className="px-4 pb-2 text-sm font-medium sm:px-9">
        Imported before
      </h2>
      <ListTable
        caption="Files imported before"
        searchLabel="Search past imports"
        columns={pastImportShortColumnList}
        rows={pastImportRows}
        rowKey={(entry) => entry.id}
        empty="No file has been imported yet."
        maxWidth={672}
      />
      {O.match(older, {
        onNone: () => null,
        onSome: (older) =>
          older === 0 ? null : (
            <p className="px-4 text-sm text-muted-foreground sm:px-9">
              {whole.format(older)} older {older === 1 ? "import is" : "imports are"} listed under Activity, Imports.
            </p>
          )
      })}
    </section>
  )
}

/** A sentence for a file the screen itself could not take (a sample that would not load, a file no longer kept). */
export const uploadProblem = ofMember(() => O.none<string>())

/**
 * The first screen: choose or drop a file, or take the sample list, which goes through the same code. The chosen
 * file is kept in this browser until the server has it all (`useSavedProgress`): a reload or a closed tab in the
 * middle of an upload offers Continue, which reads the same file again, instead of asking for it again.
 */
export function UploadStep(props: { readonly canImport: boolean; readonly viewOnly: boolean }) {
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
  const views = O.match(
    O.map(open, (data) => data.views),
    { onNone: A.empty, onSome: (views) => views }
  )
  const busy = isBusy(state)

  // Keeps the file until the upload ends: arrived or cancelled, nothing is left to continue; a file that cannot be
  // staged (its own problem) is not worth reading again; a save that failed (the network) can be continued.
  const { keepFile, save, clear } = progress
  const send = (file: File) => {
    keepFile(file)
    save({
      step: "upload",
      file: O.some(
        StoredFile.make({
          name: file.name,
          size: ByteSize.bytes(file.size),
          lastModified: DateTime.makeUnsafe(file.lastModified),
          sheet: O.none()
        })
      ),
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
          Failed: ({ step }) => {
            if (UploadFailureStep.is.read(step)) clear()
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

  const failed = O.liftPredicate(UploadState.guards.Failed)(state)
  const outdated = UploadState.guards.Outdated(state)
  const refused = O.map(O.liftPredicate(UploadState.guards.Refused)(state), (state) => state.problem)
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
          {O.match(
            O.filter(stopped, () => offered && !outdated),
            {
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
            }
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
                  {whole.format(open.older)} older {open.older === 1 ? "file is" : "files are"} not shown.{" "}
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
          {O.match(
            O.orElse(problem, () => O.map(failed, (failure) => failure.message)),
            {
              onNone: () => null,
              onSome: (message) => (
                <Alert variant="destructive">
                  <AlertTitle>
                    {O.exists(failed, (failure) => UploadFailureStep.is.save(failure.step))
                      ? "The file was not saved"
                      : "The file was not read"}
                  </AlertTitle>
                  <AlertDescription>{message}</AlertDescription>
                </Alert>
              )
            }
          )}
        </div>
        <PastImports />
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
