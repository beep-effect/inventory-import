/**
 * An upload control on ui-sdk's File Input, with each file's upload, preview and progress kept here.
 *
 * **Details**
 *
 * File Input owns picking, dropping, pasting and the checks (`accept`, `maxFiles`, `maxSize`, `minSize`, `validate`),
 * and holds the files. This file adds what File Input leaves to the app: `onUpload`, run for the files a change
 * added, each file's progress and outcome, image previews, and a refusal shown on the drop zone for two seconds.
 * Progress reports are drawn in the next animation frame. The instance finalizer releases preview URLs, timers and
 * waiting frames.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { CommitDetails } from "@ui-sdk/core"
import type {
  FileInputController,
  FileInputValueChangeDetails,
  FileInputValueChangeReason,
  FileRejection
} from "@ui-sdk/react/file-input"
import {
  FileInputDropzone as FileInputDropzonePart,
  FileInputItem as FileInputItemPart,
  FileInputItemRemove as FileInputItemRemovePart,
  FileInputList as FileInputListPart,
  FileInput as FileInputPart,
  FileInputTrigger as FileInputTriggerPart,
  createFileInputController,
  formatFileSize
} from "@ui-sdk/react/file-input"
import { cn } from "cn"
import {
  FileArchiveIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileCogIcon,
  FileIcon,
  FileTextIcon,
  FileVideoIcon
} from "lucide-react"
import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { nativeParts } from "@inventory/ui/NativeParts.data"
import { controlParts } from "@inventory/ui/components/ControlParts.data"
import { Button } from "@inventory/ui/components/button"
import { useDirection } from "@inventory/ui/components/direction"

import { $I } from "../internal/identity.ts"

const FileUploadTriggerHost = nativeParts.FileUploadTrigger.bind({ FileUploadTrigger: FileInputTriggerPart })
const FileUploadItemDeleteHost = nativeParts.FileUploadItemDelete.bind({
  FileUploadItemDelete: FileInputItemRemovePart
})

type Direction = "ltr" | "rtl"

function getFileIcon(file: File) {
  const type = file.type
  const extension = Str.toLowerCase(A.lastNonEmpty(Str.split(file.name, ".")))

  if (pipe(type, Str.startsWith("video/"))) {
    return <FileVideoIcon />
  }

  if (pipe(type, Str.startsWith("audio/"))) {
    return <FileAudioIcon />
  }

  if (pipe(type, Str.startsWith("text/")) || A.contains(["txt", "md", "rtf", "pdf"], extension)) {
    return <FileTextIcon />
  }

  if (
    A.contains(
      ["html", "css", "js", "jsx", "ts", "tsx", "json", "xml", "php", "py", "rb", "java", "c", "cpp", "cs"],
      extension
    )
  ) {
    return <FileCodeIcon />
  }

  if (A.contains(["zip", "rar", "7z", "tar", "gz", "bz2"], extension)) {
    return <FileArchiveIcon />
  }

  if (A.contains(["exe", "msi", "app", "apk", "deb", "rpm"], extension) || pipe(type, Str.startsWith("application/"))) {
    return <FileCogIcon />
  }

  return <FileIcon />
}

const AnyFile = S.instanceOf(File)

/**
 * One file's upload as tagged cases, each made by its case: only a failed file holds a message, so an upload that
 * starts again or succeeds carries no earlier failure. A file whose upload never started is idle.
 */
const FileState = LiteralKit(["idle", "uploading", "success", "error"]).toTaggedUnion("status")({
  idle: { file: AnyFile, progress: S.Finite },
  uploading: { file: AnyFile, progress: S.Finite },
  success: { file: AnyFile, progress: S.Finite },
  error: { file: AnyFile, progress: S.Finite, error: S.String }
})
type FileState = typeof FileState.Type

// How an item's progress is drawn, as a LiteralKit (see `FileUploadItemProgress`).
const ProgressVariant = LiteralKit(["linear", "circular", "fill"])

/** The upload state of one file, found by reference, or none when its upload never started. */
const stateOf: {
  (file: File): (files: ReadonlyArray<FileState>) => O.Option<FileState>
  (files: ReadonlyArray<FileState>, file: File): O.Option<FileState>
} = dual(2, (files: ReadonlyArray<FileState>, file: File): O.Option<FileState> =>
  A.findFirst(files, (fileState) => fileState.file === file)
)

/** The upload state of one file, idle when its upload never started. */
const stateOrIdle: {
  (file: File): (files: ReadonlyArray<FileState>) => FileState
  (files: ReadonlyArray<FileState>, file: File): FileState
} = dual(2, (files: ReadonlyArray<FileState>, file: File): FileState =>
  O.getOrElse(stateOf(files, file), () => FileState.cases.idle.make({ file, progress: 0 }))
)

/** `files` with one file's state put in, at its place or at the end. */
const withFileState: {
  (next: FileState): (files: ReadonlyArray<FileState>) => ReadonlyArray<FileState>
  (files: ReadonlyArray<FileState>, next: FileState): ReadonlyArray<FileState>
} = dual(2, (files: ReadonlyArray<FileState>, next: FileState): ReadonlyArray<FileState> =>
  A.some(files, (fileState) => fileState.file === next.file)
    ? A.map(files, (fileState) => (fileState.file === next.file ? next : fileState))
    : [...files, next]
)

/**
 * The screen's `onUpload` threw. Kept whole for the log; each file reads the kit's sentence, never the error's own
 * text, which can hold a provider's message or a path. A message the screen hands `onError` is its own words and is
 * shown as it is.
 */
class UploadThrew extends S.TaggedError<UploadThrew, { readonly brand: unique symbol }>($I.id("UploadThrew"))(
  "UploadThrew",
  { cause: S.Defect({ includeStack: true }).annotateKey({ description: "What the screen's upload threw" }) },
  { description: "The upload the screen gave threw before it reported each file" }
) {}

/** What each file reads when the screen's upload threw. */
const notUploaded = "This file was not uploaded. Try again."

/** What an upload is handed to report each file's progress and outcome. */
interface UploadReports {
  readonly onProgress: {
    (progress: number): (file: File) => void
    (file: File, progress: number): void
  }
  readonly onSuccess: (file: File) => void
  readonly onError: {
    (error: { readonly message: string }): (file: File) => void
    (file: File, error: { readonly message: string }): void
  }
}

type FileUploadProps = Omit<
  React.ComponentProps<typeof FileInputPart>,
  "className" | "children" | "controller" | "dir" | "value" | "defaultValue"
> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly value?: File[]
  readonly defaultValue?: File[]
  /** Runs with the files a change added, after `onValueChange`, unless it was cancelled. */
  readonly onAccept?: (files: File[]) => void
  /** Runs once for each file a change added, after `onAccept`. */
  readonly onFileAccept?: (file: File) => void
  /** Uploads the files a change added, in the next frame; it may finish inline or return an Effect. */
  readonly onUpload?: {
    (options: UploadReports): (files: File[]) => Effect.Effect<void, string> | void
    (files: File[], options: UploadReports): Effect.Effect<void, string> | void
  }
  /** What a screen reader calls the upload; "File upload" by default. */
  readonly label?: string
  /** Shows the drop zone as refused, as a refused file does for two seconds. */
  readonly invalid?: boolean
  readonly dir?: Direction
}

/** What one draw of `FileUpload` was given that its handlers read when they run. */
interface Drawn {
  readonly controlled: boolean
  readonly onValueChange: FileUploadProps["onValueChange"]
  readonly onReject: FileUploadProps["onReject"]
  readonly onAccept: FileUploadProps["onAccept"]
  readonly onFileAccept: FileUploadProps["onFileAccept"]
  readonly onUpload: FileUploadProps["onUpload"]
}

const notDrawnYet: Drawn = {
  controlled: false,
  onValueChange: undefined,
  onReject: undefined,
  onAccept: undefined,
  onFileAccept: undefined,
  onUpload: undefined
}

/** One `FileUpload` on screen: its atoms and handlers, made once. */
interface Instance {
  /** Each file's upload, for the files whose upload started. */
  readonly uploads: Atom.Writable<ReadonlyArray<FileState>>
  /** The files an uncontrolled upload holds, once a change was taken. */
  readonly held: Atom.Writable<O.Option<File[]>>
  /** Whether a refusal is being shown, for two seconds after it. */
  readonly flashing: Atom.Writable<boolean>
  readonly controller: FileInputController
  readonly draw: (drawn: Drawn) => void
  /** Takes a change File Input reports: the screen's callbacks, then the upload of what it added. */
  readonly change: (change: { readonly files: File[]; readonly details: FileInputValueChangeDetails }) => void
  /** Takes the files File Input refused: the screen's callback, then the refusal shown. */
  readonly reject: (refusal: {
    readonly rejected: FileRejection[]
    readonly details: CommitDetails<FileInputValueChangeReason>
  }) => void
  /** The object URL of an image's preview, made the first time it is asked for. */
  readonly previewUrlOf: (file: File) => string
  /** Marks the upload as on screen while its label is: an upload never starts for a picker that left. */
  readonly onScreen: React.RefCallback<HTMLDivElement>
  /** Lets go what the instance made: its URLs, the refusal's timer and any waiting frame. */
  readonly release: () => void
}

function makeInstance(registry: AtomRegistry.AtomRegistry): Instance {
  const uploads = Atom.make<ReadonlyArray<FileState>>([]).pipe(Atom.setIdleTTL("1 second"))
  const held = Atom.make<O.Option<File[]>>(O.none()).pipe(Atom.setIdleTTL("1 second"))
  const flashing = Atom.make(false).pipe(Atom.setIdleTTL("1 second"))
  const controller = createFileInputController()
  const drawn = MutableRef.make<Drawn>(notDrawnYet)
  const shown = MutableRef.make(false)
  const urlCache = new WeakMap<File, string>()
  const madeUrls = MutableHashSet.empty<string>()
  const flashResets = MutableHashSet.empty<Fiber.Fiber<void>>()
  // The latest progress each file reported, drawn in the next frame; one file's report never drops another's.
  const reported = MutableHashMap.empty<File, number>()
  // The frames that start an accepted batch's upload, cancelled when the instance is let go.
  const uploadFrames = MutableHashSet.empty<number>()
  let frame = 0
  // Set by `release`: a report after it schedules nothing.
  let released = false

  const put = (next: FileState): void => {
    registry.set(uploads, withFileState(registry.get(uploads), next))
  }

  const revokeUrlOf = (file: File): void => {
    const cachedUrl = urlCache.get(file)
    if (cachedUrl !== undefined && Str.isNonEmpty(cachedUrl)) {
      URL.revokeObjectURL(cachedUrl)
      urlCache.delete(file)
      MutableHashSet.remove(madeUrls, cachedUrl)
    }
  }

  const forget = (files: ReadonlyArray<File>): void => {
    if (A.isReadonlyArrayEmpty(files)) return
    for (const file of files) {
      revokeUrlOf(file)
      MutableHashMap.remove(reported, file)
    }
    registry.set(
      uploads,
      A.filter(registry.get(uploads), (fileState) => !A.contains(files, fileState.file))
    )
  }

  // Progress counts only while the file is on its way: a report that lands after it succeeded or failed changes
  // nothing.
  const progressed = (report: { readonly file: File; readonly progress: number }): void => {
    const known = stateOf(registry.get(uploads), report.file)
    if (O.exists(known, FileState.guards.uploading)) {
      put(FileState.cases.uploading.make({ file: report.file, progress: report.progress }))
    }
  }

  const onProgress: UploadReports["onProgress"] = dual(2, (file: File, progress: number): void => {
    // A report that is not a number of percent (NaN, Infinity) says nothing of how far the file is, and is not drawn.
    if (released || !Number.isFinite(progress)) return
    MutableHashMap.set(reported, file, Num.clamp(progress + 0, { minimum: 0, maximum: 100 }))
    if (frame !== 0) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const drawnNow = A.fromIterable(reported)
      MutableHashMap.clear(reported)
      for (const [reportedFile, percent] of drawnNow) {
        progressed({ file: reportedFile, progress: percent })
      }
    })
  })

  const failed = (failure: { readonly file: File; readonly message: string }): void => {
    const progress = O.match(stateOf(registry.get(uploads), failure.file), {
      onNone: () => 0,
      onSome: (fileState) => fileState.progress
    })
    put(FileState.cases.error.make({ file: failure.file, progress, error: failure.message }))
  }

  // A refused upload marks every file with its failure.
  const onFilesUpload = Effect.fnUntraced(
    function* (files: File[]): Effect.fn.Return<void, string> {
      for (const file of files) {
        MutableHashMap.remove(reported, file)
        put(FileState.cases.uploading.make({ file, progress: 0 }))
      }

      const onUpload = MutableRef.get(drawn).onUpload
      if (onUpload !== undefined) {
        const upload = yield* Effect.try({
          try: () =>
            onUpload(files, {
              onProgress,
              onSuccess: (file) => put(FileState.cases.success.make({ file, progress: 100 })),
              onError: dual(2, (file: File, error: { readonly message: string }): void =>
                failed({ file, message: error.message })
              )
            }),
          catch: (cause) => UploadThrew.make({ cause })
        }).pipe(
          Effect.catchTag("UploadThrew", () =>
            Effect.logWarning(notUploaded).pipe(
              Effect.annotateLogs("error.type", "UploadThrew"),
              Effect.andThen(Effect.fail(notUploaded))
            )
          )
        )
        if (upload !== undefined) yield* upload
      } else {
        for (const file of files) {
          put(FileState.cases.success.make({ file, progress: 100 }))
        }
      }
    },
    (effect, files) =>
      effect.pipe(
        Effect.catch((message) =>
          Effect.sync(() => {
            for (const file of files) failed({ file, message })
          })
        )
      )
  )

  const change: Instance["change"] = ({ files, details }) => {
    const latest = MutableRef.get(drawn)
    latest.onValueChange?.(files, details)
    if (details.canceled) return
    if (!latest.controlled) registry.set(held, O.some(files))
    forget(details.removed)
    const added = A.fromIterable(details.added)
    if (A.isReadonlyArrayEmpty(added)) return
    latest.onAccept?.(added)
    for (const file of added) latest.onFileAccept?.(file)
    if (latest.onUpload === undefined) return
    // The upload starts in the next frame only if the upload is still on screen: an `onAccept` that closed it took
    // it away, and nothing is sent for a picker the person no longer sees.
    const start = requestAnimationFrame(() => {
      MutableHashSet.remove(uploadFrames, start)
      if (released || !MutableRef.get(shown)) return
      pageRuntime().runFork(onFilesUpload(added))
    })
    MutableHashSet.add(uploadFrames, start)
  }

  const stopFlashes = (): void => {
    for (const reset of flashResets) pageRuntime().runFork(Fiber.interrupt(reset))
    MutableHashSet.clear(flashResets)
  }

  const reject: Instance["reject"] = ({ rejected, details }) => {
    MutableRef.get(drawn).onReject?.(rejected, details)
    if (released) return
    // The refusal shows for two seconds after the latest one; an earlier timer never ends a later refusal early.
    stopFlashes()
    registry.set(flashing, true)
    const reset: Fiber.Fiber<void> = pageRuntime().runFork(
      Duration.seconds(2).pipe(
        Effect.sleep,
        Effect.andThen(
          Effect.sync(() => {
            MutableHashSet.remove(flashResets, reset)
            registry.set(flashing, false)
          })
        )
      )
    )
    MutableHashSet.add(flashResets, reset)
  }

  const previewUrlOf = (file: File): string => {
    const cached = urlCache.get(file)
    if (cached !== undefined && Str.isNonEmpty(cached)) return cached
    const url = URL.createObjectURL(file)
    urlCache.set(file, url)
    MutableHashSet.add(madeUrls, url)
    return url
  }

  const release = (): void => {
    released = true
    for (const start of uploadFrames) cancelAnimationFrame(start)
    MutableHashSet.clear(uploadFrames)
    stopFlashes()
    if (frame !== 0) cancelAnimationFrame(frame)
    frame = 0
    for (const url of madeUrls) URL.revokeObjectURL(url)
    MutableHashSet.clear(madeUrls)
  }

  return {
    uploads,
    held,
    flashing,
    controller,
    draw: (next) => MutableRef.set(drawn, next),
    change,
    reject,
    previewUrlOf,
    onScreen: (element) => {
      if (element === null) return undefined
      MutableRef.set(shown, true)
      return () => {
        MutableRef.set(shown, false)
      }
    },
    release
  }
}

/**
 * One `FileUpload` on screen, made for its `useId` (a new one for each mount), and let go a second after nothing
 * reads it: long enough that the time between a draw and its commit never makes it anew. Its finalizer lets go the
 * URLs, timers and frames it made.
 */
const fileUploadInstance = Atom.family((_id: string) =>
  Atom.readable((get): Instance => {
    const instance = makeInstance(get.registry)
    get.addFinalizer(instance.release)
    return instance
  }).pipe(Atom.setIdleTTL("1 second"))
)

/** What a part drawn outside an upload reads: no uploads. */
const noUploads = Atom.make<ReadonlyArray<FileState>>([]).pipe(Atom.keepAlive)

/** What the root was drawn with, for its parts. */
interface RootScope {
  readonly instance: Instance
  readonly files: ReadonlyArray<File>
  readonly invalid: boolean
  readonly disabled: boolean
  readonly dir: Direction
}

/** What an item was drawn with, for its parts. */
interface ItemScope {
  readonly fileState: FileState
  readonly nameId: string
  readonly sizeId: string
  readonly messageId: string
}

const RootContext = React.createContext<O.Option<RootScope>>(O.none())
const ItemContext = React.createContext<O.Option<ItemScope>>(O.none())

// The parts read what the root and an item were drawn with, in the draw; an atom would need it written during the
// draw.
function useRoot(): O.Option<RootScope> {
  // oxlint-disable-next-line no-restricted-properties -- the reason given above
  return React.useContext(RootContext)
}

function useItem(): O.Option<ItemScope> {
  // oxlint-disable-next-line no-restricted-properties -- the reason given in useRoot
  return React.useContext(ItemContext)
}

/** Each file's upload, read from the atom of the upload around. */
function useUploads(root: O.Option<RootScope>): ReadonlyArray<FileState> {
  return useAtomValue(O.match(root, { onNone: () => noUploads, onSome: (scope) => scope.instance.uploads }))
}

function FileUpload(props: FileUploadProps) {
  const {
    value: valueProp,
    defaultValue,
    onValueChange,
    onReject,
    onAccept,
    onFileAccept,
    onUpload,
    label,
    invalid = false,
    disabled = false,
    dir: dirProp,
    className,
    children,
    ...rootProps
  } = props

  const id = React.useId()
  const labelId = `${id}-label`
  const dir = useDirection(dirProp)
  const instance = useAtomValue(fileUploadInstance(id))
  const held = useAtomValue(instance.held)
  const flashing = useAtomValue(instance.flashing)
  const value = valueProp ?? O.getOrElse(held, () => defaultValue ?? [])
  instance.draw({ controlled: valueProp !== undefined, onValueChange, onReject, onAccept, onFileAccept, onUpload })

  const shownInvalid = invalid || flashing

  return (
    <RootContext.Provider value={O.some({ instance, files: value, invalid: shownInvalid, disabled, dir })}>
      <FileInputPart
        role="group"
        aria-labelledby={labelId}
        data-invalid={shownInvalid ? "" : undefined}
        dir={dir}
        {...rootProps}
        value={value}
        onValueChange={(files, details) => instance.change({ files, details })}
        onReject={(rejected, details) => instance.reject({ rejected, details })}
        controller={instance.controller}
        disabled={disabled}
        className={cn(controlParts.FileUpload.className, className)}
      >
        {children}
        <div id={labelId} ref={instance.onScreen} className="sr-only">
          {label ?? "File upload"}
        </div>
      </FileInputPart>
    </RootContext.Provider>
  )
}

function FileUploadDropzone({
  className,
  onClick: onClickProp,
  ...props
}: Omit<React.ComponentProps<typeof FileInputDropzonePart>, "className"> & { readonly className?: string }) {
  const root = useRoot()
  return (
    <FileInputDropzonePart
      data-invalid={O.exists(root, (scope) => scope.invalid) ? "" : undefined}
      {...props}
      className={cn(controlParts.FileUploadDropzone.className, className)}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        // A click anywhere on the zone opens the picker, but one on the zone's own trigger, which opens it itself.
        const target = event.target
        const fromTrigger = target instanceof Element && target.closest('[data-slot="file-input-trigger"]') !== null
        if (!fromTrigger) O.map(root, (scope) => scope.instance.controller.open())
      }}
    />
  )
}

function FileUploadTrigger(props: React.ComponentProps<typeof FileInputTriggerPart>) {
  return <FileUploadTriggerHost {...props} />
}

function FileUploadList({
  className,
  orientation = "vertical",
  ...props
}: Omit<React.ComponentProps<typeof FileInputListPart>, "className"> & {
  readonly className?: string
  readonly orientation?: "horizontal" | "vertical"
}) {
  return (
    <FileInputListPart
      data-orientation={orientation}
      {...props}
      className={cn(
        controlParts.FileUploadList.className,
        orientation === "horizontal" && "flex-row overflow-x-auto p-1.5",
        className
      )}
    />
  )
}

/** What a screen reader hears of a file's upload. */
const statusText = (fileState: FileState): string =>
  FileState.match(fileState, {
    error: (failure) => `Error: ${failure.error}`,
    uploading: (uploading) => `Uploading: ${uploading.progress}% complete`,
    success: () => "Upload complete",
    idle: () => "Ready to upload"
  })

type FileUploadItemProps = Omit<React.ComponentProps<typeof FileInputItemPart>, "className" | "children" | "file"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  /** The file, for an item outside a `FileUploadList`; inside one, the list gives each item its file. */
  readonly value?: File
}

function FileUploadItem(props: FileUploadItemProps) {
  const { value, className, children, ...itemProps } = props
  const id = React.useId()
  const nameId = `${id}-name`
  const sizeId = `${id}-size`
  const statusId = `${id}-status`
  const messageId = `${id}-message`
  const uploads = useUploads(useRoot())

  return (
    <FileInputItemPart
      aria-describedby={`${sizeId} ${statusId}`}
      {...itemProps}
      {...(value === undefined ? {} : { file: value })}
      className={cn(controlParts.FileUploadItem.className, className)}
    >
      {(state) => {
        const fileState = stateOrIdle(uploads, state.file)
        return (
          <ItemContext.Provider value={O.some({ fileState, nameId, sizeId, messageId })}>
            {children}
            <span id={statusId} className="sr-only">
              {statusText(fileState)}
            </span>
          </ItemContext.Provider>
        )
      }}
    </FileInputItemPart>
  )
}

interface FileUploadItemPreviewProps extends React.ComponentProps<"div"> {
  /** Draws the preview of the file; `fallback` draws the kit's own (an image, else the file's icon). */
  renderPreview?: {
    (fallback: () => React.ReactNode): (file: File) => React.ReactNode
    (file: File, fallback: () => React.ReactNode): React.ReactNode
  }
}

function FileUploadItemPreview(props: FileUploadItemPreviewProps) {
  const { renderPreview, children, className, ...previewProps } = props
  const root = useRoot()
  const item = useItem()

  return O.match(O.all({ root, item }), {
    onNone: () => null,
    onSome: (scope) => {
      const file = scope.item.fileState.file
      const fallback = (): React.ReactNode =>
        pipe(file.type, Str.startsWith("image/")) ? (
          <img
            src={scope.root.instance.previewUrlOf(file)}
            alt={file.name}
            className={controlParts.FileUploadItemPreview.className}
          />
        ) : (
          getFileIcon(file)
        )
      return (
        <div
          aria-labelledby={scope.item.nameId}
          data-slot="file-upload-item-preview"
          {...previewProps}
          className={cn(
            "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border bg-accent/50 [&>svg]:size-10",
            className
          )}
        >
          {renderPreview === undefined ? fallback() : renderPreview(file, fallback)}
          {children}
        </div>
      )
    }
  })
}

interface FileUploadItemMetadataProps extends React.ComponentProps<"div"> {
  size?: "default" | "sm"
}

function FileUploadItemMetadata(props: FileUploadItemMetadataProps) {
  const { size = "default", children, className, ...metadataProps } = props
  const root = useRoot()
  const item = useItem()

  return O.match(O.all({ root, item }), {
    onNone: () => null,
    onSome: (scope) => {
      const fileState = scope.item.fileState
      return (
        <div
          data-slot="file-upload-item-metadata"
          dir={scope.root.dir}
          {...metadataProps}
          className={cn(controlParts.FileUploadItemMetadata.className, className)}
        >
          {children ?? (
            <>
              <span
                id={scope.item.nameId}
                className={cn("truncate text-sm font-medium", size === "sm" && "text-[13px] leading-snug font-normal")}
              >
                {fileState.file.name}
              </span>
              <span
                id={scope.item.sizeId}
                className={cn("truncate text-xs text-muted-foreground", size === "sm" && "text-[11px] leading-snug")}
              >
                {formatFileSize(fileState.file.size)}
              </span>
              {FileState.guards.error(fileState) && (
                <span id={scope.item.messageId} className="text-xs text-destructive">
                  {fileState.error}
                </span>
              )}
            </>
          )}
        </div>
      )
    }
  })
}

interface FileUploadItemProgressProps extends React.ComponentProps<"div"> {
  variant?: "linear" | "circular" | "fill"
  size?: number
}

function FileUploadItemProgress(props: FileUploadItemProgressProps) {
  const { variant = "linear", size = 40, className, ...progressProps } = props

  return O.match(useItem(), {
    onNone: () => null,
    onSome: (item) => {
      const { progress } = item.fileState
      const shared = {
        role: "progressbar",
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": progress,
        "aria-valuetext": `${progress}%`,
        "aria-labelledby": item.nameId,
        "data-slot": "file-upload-item-progress"
      }

      return ProgressVariant.match(variant, {
        circular: () => {
          const circumference = 2 * Math.PI * ((size - 4) / 2)
          const strokeDashoffset = circumference - (progress / 100) * circumference

          return (
            <div
              {...shared}
              {...progressProps}
              className={cn(controlParts.FileUploadItemProgress.className, className)}
            >
              <svg
                className="-rotate-90 transform"
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                fill="none"
                stroke="currentColor"
              >
                <circle className="text-primary/20" strokeWidth="2" cx={size / 2} cy={size / 2} r={(size - 4) / 2} />
                <circle
                  className="text-primary transition-[stroke-dashoffset] duration-300 ease-linear"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  cx={size / 2}
                  cy={size / 2}
                  r={(size - 4) / 2}
                />
              </svg>
            </div>
          )
        },

        fill: () => (
          <div
            {...shared}
            {...progressProps}
            className={cn("absolute inset-0 bg-primary/50 transition-[clip-path] duration-300 ease-linear", className)}
            style={{ clipPath: `inset(${100 - progress}% 0% 0% 0%)` }}
          />
        ),

        linear: () => (
          <div
            {...shared}
            {...progressProps}
            className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
          >
            <div
              className="h-full w-full flex-1 bg-primary transition-transform duration-300 ease-linear"
              style={{ transform: `translateX(-${100 - progress}%)` }}
            />
          </div>
        )
      })
    }
  })
}

function FileUploadItemDelete(props: React.ComponentProps<typeof FileInputItemRemovePart>) {
  return <FileUploadItemDeleteHost {...props} />
}

function FileUploadClear(props: React.ComponentProps<typeof Button>) {
  const { onClick: onClickProp, disabled, ...clearProps } = props
  const root = useRoot()
  const cannotClear = O.match(root, {
    onNone: () => true,
    onSome: (scope) => scope.disabled || A.isReadonlyArrayEmpty(scope.files)
  })

  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled === true || cannotClear}
      {...clearProps}
      onClick={(event) => {
        onClickProp?.(event)
        if (event.defaultPrevented) return
        O.map(root, (scope) => scope.instance.controller.clear())
      }}
    />
  )
}

/** What a selector of `useFileUpload` reads: each file the upload holds, with its upload, and whether it is refused. */
interface FileUploadView {
  readonly files: ReadonlyArray<FileState>
  readonly invalid: boolean
}

/** A value of the upload around, read again when a file or its upload changes; none outside an upload. */
function useFileUpload<T>(selector: (view: FileUploadView) => T): O.Option<T> {
  const root = useRoot()
  const uploads = useUploads(root)
  return O.map(root, (scope) =>
    selector({ files: A.map(scope.files, (file) => stateOrIdle(uploads, file)), invalid: scope.invalid })
  )
}

export {
  /**
   * Choose files for upload and follow each file’s progress.
   *
   * @category constructors
   */
  FileUpload,
  /**
   * Remove all files from the upload list.
   *
   * @category constructors
   */
  FileUploadClear,
  /**
   * Add files by dropping them onto the target area.
   *
   * @category constructors
   */
  FileUploadDropzone,
  /**
   * Follow the state and available actions for a single queued file.
   *
   * @category constructors
   */
  FileUploadItem,
  /**
   * Remove the associated file from the list.
   *
   * @category constructors
   */
  FileUploadItemDelete,
  /**
   * Read the selected file’s name and size.
   *
   * @category constructors
   */
  FileUploadItemMetadata,
  /**
   * Recognize a queued file from its thumbnail or fallback.
   *
   * @category constructors
   */
  FileUploadItemPreview,
  /**
   * See how much of an individual file has uploaded.
   *
   * @category constructors
   */
  FileUploadItemProgress,
  /**
   * Review the files currently selected for upload.
   *
   * @category constructors
   */
  FileUploadList,
  /**
   * Configures file selection, validation and the callbacks that handle uploads.
   *
   * @category models
   */
  type FileUploadProps,
  /**
   * Open the file chooser from a button.
   *
   * @category constructors
   */
  FileUploadTrigger,
  /**
   * Read a selected part of the surrounding file upload’s files and their uploads.
   *
   * @category getters
   */
  useFileUpload
}
