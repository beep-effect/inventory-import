/**
 * File selection, validation, progress and previews for an upload control.
 *
 * **Details**
 *
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 4), and its native Map of
 * files to an ordered list (collections:check, 2026-11-29); no longer as its registry has it.
 * One `FileUpload` on screen is one instance, made for its `useId` (`fileUploadInstance`) and let go a second after
 * nothing reads it: its store (the files with their progress and status, the drag-over and invalid flags) is an atom
 * the instance holds mounted, and its handlers are made once with it and read, when they run, the props of the latest
 * draw (`drawn`), as upstream's refs did. What upstream's effect did with `value` and `defaultValue` after a commit,
 * and its store's remaking on a new `invalid`, is worked out from the props of the draw that reads the store
 * (`settled`), and written into the store with the next change: so the parts show the same files upstream's did after
 * its effect, a draw sooner. The object URLs the previews make, the invalid flag's timers and a progress frame are let
 * go by the instance's finalizer when the component leaves the screen.
 *
 * The rule this file protects: nothing is written into an atom while a component draws, and every part reads what the
 * root was drawn with in the same draw. `FileUploadContext` stays React context, read with one `useContext`: it carries
 * what the root and an item were drawn with (`disabled`, `dir`, `value`) down to their parts, which an atom could hold
 * only if written during that draw or after it (batch 1, `faceted.tsx`).
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
// Local change: `dual`, so `setInputFiles` can be piped (the shape rules' R3).
import { dual, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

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
import { Direction as DirectionPrimitive, Slot as SlotPrimitive } from "radix-ui"
import * as React from "react"

// Local change: run uploads on the page runtime when the file is accepted.
// Local change: the page's one runtime is @beep/browser's (goals/ui-grammar, step 7), no longer the kit's own.
import { pageRuntime } from "@beep/browser/PageRuntime"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Keep } from "@inventory/ui/components/data-grid/data-grid-state"
import { keepOne } from "@inventory/ui/components/data-grid/data-grid-state"

import { $I } from "../internal/identity.ts"

const ROOT_NAME = "FileUpload"
const DROPZONE_NAME = "FileUploadDropzone"
const TRIGGER_NAME = "FileUploadTrigger"
const LIST_NAME = "FileUploadList"
const ITEM_NAME = "FileUploadItem"
const ITEM_PREVIEW_NAME = "FileUploadItemPreview"
const ITEM_METADATA_NAME = "FileUploadItemMetadata"
const ITEM_PROGRESS_NAME = "FileUploadItemProgress"
const ITEM_DELETE_NAME = "FileUploadItemDelete"
const CLEAR_NAME = "FileUploadClear"

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B"
  const sizes = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / 1024 ** i).toFixed(i === 0 || Number.isNaN(i) ? 0 : 1)} ${sizes[i]}`
}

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

type Direction = "ltr" | "rtl"

/**
 * What a selector of `useFileUpload` reads. The files are a new list at each change, never changed in place, in the
 * order they were added, each `File` held once and found by reference.
 */
interface StoreState {
  readonly files: ReadonlyArray<FileState>
  readonly dragOver: boolean
  readonly invalid: boolean
}

/** The props the store was last made to agree with, as upstream's effect and its store's `invalid` saw them. */
interface Synced {
  readonly value: ReadonlyArray<File> | undefined
  readonly defaultValue: ReadonlyArray<File> | undefined
  readonly invalid: boolean
}

/** The store as its atom keeps it: none synced yet until the first change after the first draw. */
interface Stored extends StoreState {
  readonly synced: O.Option<Synced>
}

const nothingStored: Stored = { files: [], dragOver: false, invalid: false, synced: O.none() }

// Local change: the store's actions as a tagged union, so the reducer branches with `StoreAction.match` (every action
// named, checked by the compiler), not a `switch`. An action is still written as a plain object.
const AnyFile = S.instanceOf(File)

/**
 * Local change: one file's state as tagged cases, each made by its case: only a failed file holds a message, so an
 * upload that starts again or succeeds carries no earlier failure.
 */
const FileState = LiteralKit(["idle", "uploading", "success", "error"]).toTaggedUnion("status")({
  idle: { file: AnyFile, progress: S.Finite },
  uploading: { file: AnyFile, progress: S.Finite },
  success: { file: AnyFile, progress: S.Finite },
  error: { file: AnyFile, progress: S.Finite, error: S.String }
})
type FileState = typeof FileState.Type

const StoreAction = LiteralKit([
  "ADD_FILES",
  "SET_FILES",
  "START_UPLOAD",
  "SET_PROGRESS",
  "SET_SUCCESS",
  "SET_ERROR",
  "REMOVE_FILE",
  "SET_DRAG_OVER",
  "SET_INVALID",
  "CLEAR"
]).toTaggedUnion("type")({
  ADD_FILES: { files: S.Array(AnyFile) },
  SET_FILES: { files: S.Array(AnyFile) },
  START_UPLOAD: { file: AnyFile },
  SET_PROGRESS: { file: AnyFile, progress: S.Finite },
  SET_SUCCESS: { file: AnyFile },
  SET_ERROR: { file: AnyFile, error: S.String },
  REMOVE_FILE: { file: AnyFile },
  SET_DRAG_OVER: { dragOver: S.Boolean },
  SET_INVALID: { invalid: S.Boolean },
  CLEAR: {}
})
type StoreAction = typeof StoreAction.Type

// Local change: how an item's progress is drawn, as a LiteralKit (see `FileUploadItemProgress`).
const ProgressVariant = LiteralKit(["linear", "circular", "fill"])

/** The files in the order they were added. */
function fileListOf(files: ReadonlyArray<FileState>) {
  return A.map(files, (fileState) => fileState.file)
}

/** The state of one file, found by reference, or undefined when it is not held. */
const stateOf: {
  (file: File): (files: ReadonlyArray<FileState>) => FileState | undefined
  (files: ReadonlyArray<FileState>, file: File): FileState | undefined
} = dual(2, (files: ReadonlyArray<FileState>, file: File): FileState | undefined =>
  O.getOrUndefined(A.findFirst(files, (fileState) => fileState.file === file))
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
 * `files` made to hold exactly `list`, as upstream's `SET_FILES` did: a file kept keeps its state and its place, a
 * file not held yet comes after them, ready to upload.
 */
const withFilesSetTo: {
  (list: ReadonlyArray<File>): (files: ReadonlyArray<FileState>) => ReadonlyArray<FileState>
  (files: ReadonlyArray<FileState>, list: ReadonlyArray<File>): ReadonlyArray<FileState>
} = dual(2, (files: ReadonlyArray<FileState>, list: ReadonlyArray<File>): ReadonlyArray<FileState> => {
  const next = A.filter(files, (fileState) => A.some(list, (file) => file === fileState.file))
  for (const file of list) {
    if (stateOf(next, file) === undefined) next.push(FileState.cases.idle.make({ file, progress: 0 }))
  }
  return next
})

/**
 * The store as upstream's would be once this draw had been committed: a new `value` (or `defaultValue`, into an
 * empty store) set as its files, as its effect did after each commit that changed them, and a new `invalid` taken
 * with the drag-over cleared, as its store made anew did. The same store and props give back the same store.
 */
const settle: {
  (drawn: Drawn): (stored: Stored) => Stored
  (stored: Stored, drawn: Drawn): Stored
} = dual(2, (stored: Stored, drawn: Drawn): Stored => {
  const before = O.getOrUndefined(stored.synced)
  const invalidChanged = before === undefined || before.invalid !== drawn.invalid
  const filesChanged = invalidChanged || before.value !== drawn.value || before.defaultValue !== drawn.defaultValue
  if (!filesChanged) return stored

  let files = stored.files
  if (drawn.value !== undefined) {
    files = withFilesSetTo(files, drawn.value)
  } else if (
    drawn.defaultValue !== undefined &&
    A.isReadonlyArrayNonEmpty(drawn.defaultValue) &&
    A.isReadonlyArrayEmpty(files)
  ) {
    files = withFilesSetTo(files, drawn.defaultValue)
  }
  return {
    files,
    dragOver: invalidChanged ? false : stored.dragOver,
    invalid: invalidChanged ? drawn.invalid : stored.invalid,
    synced: O.some({ value: drawn.value, defaultValue: drawn.defaultValue, invalid: drawn.invalid })
  }
})

/**
 * Local change: the screen's `onUpload` threw. Kept whole for the log; each file reads the kit's sentence, never the
 * error's own text, which can hold a provider's message or a path. A message the screen hands `onError` is its own
 * words and is shown as it is.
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

interface FileUploadProps extends Omit<React.ComponentProps<"div">, "defaultValue" | "onChange"> {
  value?: File[]
  defaultValue?: File[]
  onValueChange?: (files: File[]) => void
  onAccept?: (files: File[]) => void
  onFileAccept?: (file: File) => void
  onFileReject?: {
    (message: string): (file: File) => void
    (file: File, message: string): void
  }
  onFileValidate?: (file: File) => string | null | undefined
  // Local change: the upload callback may finish inline or return an Effect with a displayable failure.
  onUpload?: {
    (options: UploadReports): (files: File[]) => Effect.Effect<void, string> | void
    (files: File[], options: UploadReports): Effect.Effect<void, string> | void
  }
  accept?: string
  maxFiles?: number
  maxSize?: number
  dir?: Direction
  label?: string
  name?: string
  asChild?: boolean
  disabled?: boolean
  invalid?: boolean
  multiple?: boolean
  required?: boolean
}

/** What one draw of `FileUpload` was given that its store and handlers read. */
interface Drawn {
  readonly value: ReadonlyArray<File> | undefined
  readonly defaultValue: ReadonlyArray<File> | undefined
  readonly invalid: boolean
  readonly disabled: boolean
  readonly dir: Direction
  readonly accept: string | undefined
  readonly maxFiles: number | undefined
  readonly maxSize: number | undefined
  readonly onValueChange: FileUploadProps["onValueChange"]
  readonly onAccept: FileUploadProps["onAccept"]
  readonly onFileAccept: FileUploadProps["onFileAccept"]
  readonly onFileReject: FileUploadProps["onFileReject"]
  readonly onFileValidate: FileUploadProps["onFileValidate"]
  readonly onUpload: FileUploadProps["onUpload"]
}

const notDrawnYet: Drawn = {
  value: undefined,
  defaultValue: undefined,
  invalid: false,
  disabled: false,
  dir: "ltr",
  accept: undefined,
  maxFiles: undefined,
  maxSize: undefined,
  onValueChange: undefined,
  onAccept: undefined,
  onFileAccept: undefined,
  onFileReject: undefined,
  onFileValidate: undefined,
  onUpload: undefined
}

/** One `FileUpload` on screen: its store, its element boxes and its handlers, made once. */
interface Instance {
  readonly registry: AtomRegistry.AtomRegistry
  readonly state: Atom.Writable<Stored>
  readonly inputId: string
  readonly dropzoneId: string
  readonly listId: string
  readonly labelId: string
  /** The hidden file input, a DOM node. */
  readonly inputRef: React.RefObject<HTMLInputElement | null>
  /** What the latest draw was given, which the handlers read when they run, as upstream's refs. */
  readonly drawn: React.RefObject<Drawn>
  /** The store as `drawn` would have it, kept while the store and those props are the same. */
  readonly keepSettled: Keep<Stored>
  readonly dispatch: (action: StoreAction) => void
  readonly onInputChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  /** The object URL of an image's preview, made the first time it is asked for. */
  readonly previewUrlOf: (file: File) => string
  /** Lets go what the instance made: its URLs, the invalid flag's timers and a waiting progress frame. */
  readonly release: () => void
}

const makeInstance: {
  (registry: AtomRegistry.AtomRegistry): (id: string) => Instance
  (id: string, registry: AtomRegistry.AtomRegistry): Instance
} = dual(2, (id: string, registry: AtomRegistry.AtomRegistry): Instance => {
  const state = Atom.make<Stored>(nothingStored)
  const inputRef: React.RefObject<HTMLInputElement | null> = { current: null }
  const drawn: React.RefObject<Drawn> = { current: notDrawnYet }
  const keepSettled = keepOne<Stored>()
  const urlCache = new WeakMap<File, string>()
  const madeUrls = MutableHashSet.empty<string>()
  const invalidResets = MutableHashSet.empty<Fiber.Fiber<void>>()
  let frame = 0
  // Local change: the latest progress each file reported, drawn in the next frame; one file's report never drops
  // another's.
  const reported = MutableHashMap.empty<File, number>()
  // The frames that start an accepted batch's upload, cancelled when the instance is let go.
  const uploadFrames = MutableHashSet.empty<number>()
  // Set by `release`: a progress report after it schedules nothing.
  let released = false

  const settled = (stored: Stored) =>
    keepSettled([stored, drawn.current.value, drawn.current.defaultValue, drawn.current.invalid], () =>
      settle(stored, drawn.current)
    )
  const current = () => settled(registry.get(state))

  const revokeUrlOf = (file: File) => {
    const cachedUrl = urlCache.get(file)
    if (cachedUrl !== undefined && Str.isNonEmpty(cachedUrl)) {
      URL.revokeObjectURL(cachedUrl)
      urlCache.delete(file)
      MutableHashSet.remove(madeUrls, cachedUrl)
    }
  }

  const reducer: {
    (action: StoreAction): (state: Stored) => Stored
    (state: Stored, action: StoreAction): Stored
  } = dual(2, (state: Stored, action: StoreAction): Stored => {
    const props = drawn.current
    return StoreAction.match(action, {
      ADD_FILES: (action) => {
        // One copy for the batch, so a picker given many files copies its list once, not once a file.
        const files = [...state.files]
        for (const file of action.files) {
          const fresh = FileState.cases.idle.make({ file, progress: 0 })
          const at = A.findFirstIndex(files, (fileState) => fileState.file === file)
          if (O.isSome(at)) files[at.value] = fresh
          else files.push(fresh)
        }

        if (props.onValueChange != null) {
          props.onValueChange(fileListOf(files))
        }
        return { ...state, files }
      },

      SET_FILES: (action) => ({ ...state, files: withFilesSetTo(state.files, action.files) }),

      // Local change: an upload starts afresh, with no earlier failure; progress counts only while it is on its way,
      // so a progress report that lands after the file succeeded or failed changes nothing.
      START_UPLOAD: (action) =>
        stateOf(state.files, action.file) === undefined
          ? state
          : {
              ...state,
              files: withFileState(state.files, FileState.cases.uploading.make({ file: action.file, progress: 0 }))
            },

      SET_PROGRESS: (action) => {
        const fileState = stateOf(state.files, action.file)
        if (fileState === undefined || !FileState.guards.uploading(fileState)) return state
        return {
          ...state,
          files: withFileState(
            state.files,
            FileState.cases.uploading.make({ file: action.file, progress: action.progress })
          )
        }
      },

      SET_SUCCESS: (action) =>
        stateOf(state.files, action.file) === undefined
          ? state
          : {
              ...state,
              files: withFileState(state.files, FileState.cases.success.make({ file: action.file, progress: 100 }))
            },

      SET_ERROR: (action) => {
        const fileState = stateOf(state.files, action.file)
        if (fileState === undefined) return state
        return {
          ...state,
          files: withFileState(
            state.files,
            FileState.cases.error.make({ file: action.file, progress: fileState.progress, error: action.error })
          )
        }
      },

      REMOVE_FILE: (action) => {
        revokeUrlOf(action.file)

        const files = A.filter(state.files, (fileState) => fileState.file !== action.file)

        if (props.onValueChange != null) {
          props.onValueChange(fileListOf(files))
        }
        return { ...state, files }
      },

      SET_DRAG_OVER: (action) => (state.dragOver === action.dragOver ? state : { ...state, dragOver: action.dragOver }),

      SET_INVALID: (action) => (state.invalid === action.invalid ? state : { ...state, invalid: action.invalid }),

      CLEAR: () => {
        for (const fileState of state.files) {
          revokeUrlOf(fileState.file)
        }

        if (props.onValueChange != null) {
          props.onValueChange([])
        }
        return { ...state, files: [], invalid: false }
      }
    })
  })

  // The store as it is now, settled with the latest draw, then the action; written only when it changed.
  const dispatch = (action: StoreAction) => {
    const stored = registry.get(state)
    const next = reducer(settled(stored), action)
    if (next !== stored) registry.set(state, next)
  }

  const onProgress: {
    (progress: number): (file: File) => void
    (file: File, progress: number): void
  } = dual(2, (file: File, progress: number): void => {
    // A report that is not a number of percent (NaN, Infinity) says nothing of how far the file is, and is not drawn.
    if (released || !Number.isFinite(progress)) return
    MutableHashMap.set(reported, file, Math.min(Math.max(0, progress), 100))
    if (frame !== 0) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const drawnNow = A.fromIterable(reported)
      MutableHashMap.clear(reported)
      for (const [reportedFile, percent] of drawnNow) {
        dispatch(StoreAction.cases.SET_PROGRESS.make({ file: reportedFile, progress: percent }))
      }
    })
  })

  // Local change: a refused upload marks every file with its failure, as upstream's did.
  const onFilesUpload = Effect.fnUntraced(
    function* (files: File[]): Effect.fn.Return<void, string> {
      for (const file of files) {
        MutableHashMap.remove(reported, file)
        dispatch(StoreAction.cases.START_UPLOAD.make({ file }))
      }

      const onUpload = drawn.current.onUpload
      if (onUpload != null) {
        const upload = yield* Effect.try({
          try: () =>
            onUpload(files, {
              onProgress,
              onSuccess: (file) => {
                dispatch(StoreAction.cases.SET_SUCCESS.make({ file }))
              },
              onError: dual(2, (file: File, error: { readonly message: string }): void => {
                dispatch(StoreAction.cases.SET_ERROR.make({ file, error: error.message }))
              })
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
          dispatch(StoreAction.cases.SET_SUCCESS.make({ file }))
        }
      }
    },
    (effect, files) =>
      effect.pipe(
        Effect.catch((message) =>
          Effect.sync(() => {
            for (const file of files) {
              dispatch(StoreAction.cases.SET_ERROR.make({ file, error: message }))
            }
          })
        )
      )
  )

  const onFilesChange = (originalFiles: File[]) => {
    const props = drawn.current
    if (props.disabled) return

    const { maxFiles, maxSize } = props
    const acceptTypes = props.accept == null ? null : A.map(Str.split(props.accept, ","), (t) => Str.trim(t))
    const isControlled = props.value !== undefined

    let filesToProcess = [...originalFiles]
    let invalid = false

    if (maxFiles !== undefined && maxFiles !== 0 && !Number.isNaN(maxFiles)) {
      const currentCount = current().files.length
      const remainingSlotCount = Math.max(0, maxFiles - currentCount)

      if (remainingSlotCount < filesToProcess.length) {
        const rejectedFiles = A.drop(filesToProcess, remainingSlotCount)
        invalid = true

        filesToProcess = A.take(filesToProcess, remainingSlotCount)

        for (const file of rejectedFiles) {
          let rejectionMessage = `Maximum ${maxFiles} files allowed`

          if (props.onFileValidate != null) {
            const validationMessage = props.onFileValidate(file)
            if (validationMessage != null && Str.isNonEmpty(validationMessage)) {
              rejectionMessage = validationMessage
            }
          }

          props.onFileReject?.(file, rejectionMessage)
        }
      }
    }

    const acceptedFiles: File[] = []
    const rejectedFiles: { readonly file: File; readonly message: string }[] = []

    for (const file of filesToProcess) {
      let rejected = false
      let rejectionMessage = ""

      if (props.onFileValidate != null) {
        const validationMessage = props.onFileValidate(file)
        if (validationMessage != null && Str.isNonEmpty(validationMessage)) {
          rejectionMessage = validationMessage
          props.onFileReject?.(file, rejectionMessage)
          rejected = true
          invalid = true
          continue
        }
      }

      if (acceptTypes !== null) {
        const fileType = file.type
        const fileExtension = `.${A.lastNonEmpty(Str.split(file.name, "."))}`

        if (
          !A.some(
            acceptTypes,
            (type) =>
              type === fileType ||
              type === fileExtension ||
              (pipe(type, Str.includes("/*")) && pipe(fileType, Str.startsWith(pipe(type, Str.replace("/*", "/")))))
          )
        ) {
          rejectionMessage = "File type not accepted"
          props.onFileReject?.(file, rejectionMessage)
          rejected = true
          invalid = true
        }
      }

      if (maxSize !== undefined && maxSize !== 0 && file.size > maxSize) {
        rejectionMessage = "File too large"
        props.onFileReject?.(file, rejectionMessage)
        rejected = true
        invalid = true
      }

      if (!rejected) {
        acceptedFiles.push(file)
      } else {
        rejectedFiles.push({ file, message: rejectionMessage })
      }
    }

    if (invalid) {
      dispatch(StoreAction.cases.SET_INVALID.make({ invalid }))
      // Each refusal clears the flag two seconds after it, as upstream's timers did; a timer still waiting when the
      // component leaves is cleared with it.
      const reset: Fiber.Fiber<void> = pageRuntime().runFork(
        Duration.millis(2000).pipe(
          Effect.sleep,
          Effect.andThen(
            Effect.sync(() => {
              MutableHashSet.remove(invalidResets, reset)
              dispatch(StoreAction.cases.SET_INVALID.make({ invalid: false }))
            })
          )
        )
      )
      MutableHashSet.add(invalidResets, reset)
    }

    if (A.isReadonlyArrayNonEmpty(acceptedFiles)) {
      dispatch(StoreAction.cases.ADD_FILES.make({ files: acceptedFiles }))

      if (isControlled && props.onValueChange != null) {
        const currentFiles = fileListOf(current().files)
        props.onValueChange([...currentFiles])
      }

      if (props.onAccept != null) {
        props.onAccept(acceptedFiles)
      }

      for (const file of acceptedFiles) {
        props.onFileAccept?.(file)
      }

      if (props.onUpload != null) {
        // The upload starts in the next frame only if the picker is still on screen: an `onAccept` that closed it
        // took its input away, and nothing is sent for a picker the person no longer sees.
        const start = requestAnimationFrame(() => {
          MutableHashSet.remove(uploadFrames, start)
          if (released || inputRef.current === null) return
          pageRuntime().runFork(onFilesUpload(acceptedFiles))
        })
        MutableHashSet.add(uploadFrames, start)
      }
    }
  }

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = A.fromIterable(event.target.files ?? [])
    onFilesChange(files)
    event.target.value = ""
  }

  const previewUrlOf = (file: File) => {
    let url = urlCache.get(file)
    if (url === undefined || Str.isEmpty(url)) {
      url = URL.createObjectURL(file)
      urlCache.set(file, url)
      MutableHashSet.add(madeUrls, url)
    }
    return url
  }

  const release = () => {
    released = true
    for (const start of uploadFrames) cancelAnimationFrame(start)
    MutableHashSet.clear(uploadFrames)
    for (const reset of invalidResets) pageRuntime().runFork(Fiber.interrupt(reset))
    MutableHashSet.clear(invalidResets)
    if (frame !== 0) cancelAnimationFrame(frame)
    frame = 0
    for (const url of madeUrls) URL.revokeObjectURL(url)
    MutableHashSet.clear(madeUrls)
  }

  return {
    registry,
    state,
    inputId: `${id}-input`,
    dropzoneId: `${id}-dropzone`,
    listId: `${id}-list`,
    labelId: `${id}-label`,
    inputRef,
    drawn,
    keepSettled,
    dispatch,
    onInputChange,
    previewUrlOf,
    release
  }
})

/**
 * One `FileUpload` on screen, made for its `useId` (a new one for each mount), with its store held mounted while it
 * is, and let go a second after nothing reads it: long enough that the time between a draw and its commit never makes
 * it anew. Its finalizer lets go the URLs, timers and frame it made.
 */
const fileUploadInstance = Atom.family((id: string) =>
  Atom.readable((get): Instance => {
    const instance = makeInstance(id, get.registry)
    get.mount(instance.state)
    get.addFinalizer(instance.release)
    return instance
  }).pipe(Atom.setIdleTTL("1 second"))
)

/** What an item was drawn with, for its parts. */
interface ItemDrawing {
  readonly id: string
  readonly fileState: FileState | undefined
  readonly nameId: string
  readonly sizeId: string
  readonly statusId: string
  readonly messageId: string
}

/** What the root was drawn with, and inside an item what the item was. */
interface Drawing {
  readonly instance: Instance
  readonly drawn: Drawn
  readonly item: O.Option<ItemDrawing>
}

const FileUploadContext = React.createContext<Drawing | null>(null)

function useFileUploadContext(consumerName: string) {
  // oxlint-disable-next-line no-restricted-properties -- the parts read what the root and an item were drawn with (file header)
  const context = React.useContext(FileUploadContext)
  // Local change: report a misplaced part with an Effect error.
  return O.getOrThrowWith(
    O.fromNullishOr(context),
    () => new Cause.IllegalArgumentError(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
  )
}

const itemOf: {
  (consumerName: string): (context: Drawing) => ItemDrawing
  (context: Drawing, consumerName: string): ItemDrawing
} = dual(2, (context: Drawing, consumerName: string): ItemDrawing =>
  // Local change: report a misplaced part with an Effect error.
  O.getOrThrowWith(
    context.item,
    () => new Cause.IllegalArgumentError(`\`${consumerName}\` must be used within \`${ITEM_NAME}\``)
  )
)

/** A value of the store, as this draw's props have it, read again when the store changes. */
function useSelected<T>(context: Drawing, selector: (state: StoreState) => T): T {
  const { instance, drawn } = context
  return useAtomValue(instance.state, (stored) =>
    selector(
      instance.keepSettled([stored, drawn.value, drawn.defaultValue, drawn.invalid], () => settle(stored, drawn))
    )
  )
}

function useStore<T>(selector: (state: StoreState) => T): T {
  return useSelected(useFileUploadContext("useStore"), selector)
}

function FileUpload(props: FileUploadProps) {
  const {
    value,
    defaultValue,
    onValueChange,
    onAccept,
    onFileAccept,
    onFileReject,
    onFileValidate,
    onUpload,
    accept,
    maxFiles,
    maxSize,
    dir: dirProp,
    label,
    name,
    asChild,
    disabled = false,
    invalid = false,
    multiple = false,
    required = false,
    children,
    className,
    ...rootProps
  } = props

  const id = React.useId()
  const dir = DirectionPrimitive.useDirection(dirProp)
  const instance = useAtomValue(fileUploadInstance(id))

  const drawn: Drawn = {
    value,
    defaultValue,
    invalid,
    disabled,
    dir,
    accept,
    maxFiles,
    maxSize,
    onValueChange,
    onAccept,
    onFileAccept,
    onFileReject,
    onFileValidate,
    onUpload
  }
  instance.drawn.current = drawn

  const RootPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <FileUploadContext.Provider value={{ instance, drawn, item: O.none() }}>
      <RootPrimitive
        data-disabled={disabled ? "" : undefined}
        data-slot="file-upload"
        dir={dir}
        {...rootProps}
        className={cn("relative flex flex-col gap-2", className)}
      >
        {children}
        <input
          type="file"
          id={instance.inputId}
          aria-labelledby={instance.labelId}
          aria-describedby={instance.dropzoneId}
          ref={instance.inputRef}
          tabIndex={-1}
          accept={accept}
          name={name}
          className="sr-only"
          disabled={disabled}
          multiple={multiple}
          required={required}
          onChange={instance.onInputChange}
        />
        <div id={instance.labelId} className="sr-only">
          {label ?? "File upload"}
        </div>
      </RootPrimitive>
    </FileUploadContext.Provider>
  )
}

const setInputFiles: {
  (files: File[]): (input: HTMLInputElement) => void
  (input: HTMLInputElement, files: File[]): void
} = dual(2, (input: HTMLInputElement, files: File[]): void => {
  const dataTransfer = new DataTransfer()
  for (const file of files) {
    dataTransfer.items.add(file)
  }

  input.files = dataTransfer.files
  input.dispatchEvent(new Event("change", { bubbles: true }))
})

interface FileUploadDropzoneProps extends React.ComponentProps<"div"> {
  asChild?: boolean
}

function FileUploadDropzone(props: FileUploadDropzoneProps) {
  const {
    asChild,
    className,
    onClick: onClickProp,
    onDragOver: onDragOverProp,
    onDragEnter: onDragEnterProp,
    onDragLeave: onDragLeaveProp,
    onDrop: onDropProp,
    onPaste: onPasteProp,
    onKeyDown: onKeyDownProp,
    ...dropzoneProps
  } = props

  const context = useFileUploadContext(DROPZONE_NAME)
  const { instance, drawn } = context
  const dragOver = useSelected(context, (state) => state.dragOver)
  const invalid = useSelected(context, (state) => state.invalid)

  const onClick = (event: React.MouseEvent<HTMLDivElement>) => {
    onClickProp?.(event)

    if (event.defaultPrevented) return

    const target = event.target

    const isFromTrigger = target instanceof HTMLElement && target.closest('[data-slot="file-upload-trigger"]') !== null

    if (!isFromTrigger) {
      instance.inputRef.current?.click()
    }
  }

  const onDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    onDragOverProp?.(event)

    if (event.defaultPrevented) return

    event.preventDefault()
    instance.dispatch(StoreAction.cases.SET_DRAG_OVER.make({ dragOver: true }))
  }

  const onDragEnter = (event: React.DragEvent<HTMLDivElement>) => {
    onDragEnterProp?.(event)

    if (event.defaultPrevented) return

    event.preventDefault()
    instance.dispatch(StoreAction.cases.SET_DRAG_OVER.make({ dragOver: true }))
  }

  const onDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    onDragLeaveProp?.(event)

    if (event.defaultPrevented) return

    const relatedTarget = event.relatedTarget
    if (relatedTarget instanceof Node && event.currentTarget.contains(relatedTarget)) {
      return
    }

    event.preventDefault()
    instance.dispatch(StoreAction.cases.SET_DRAG_OVER.make({ dragOver: false }))
  }

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    onDropProp?.(event)

    if (event.defaultPrevented) return

    event.preventDefault()
    instance.dispatch(StoreAction.cases.SET_DRAG_OVER.make({ dragOver: false }))

    const files = A.fromIterable(event.dataTransfer.files)
    const inputElement = instance.inputRef.current
    if (inputElement === null) return

    setInputFiles(inputElement, files)
  }

  const onPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    onPasteProp?.(event)

    if (event.defaultPrevented) return

    event.preventDefault()
    instance.dispatch(StoreAction.cases.SET_DRAG_OVER.make({ dragOver: false }))

    const items = event.clipboardData?.items
    if (items == null) return

    const files: File[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item?.kind === "file") {
        const file = item.getAsFile()
        if (file !== null) {
          files.push(file)
        }
      }
    }

    if (A.isReadonlyArrayEmpty(files)) return

    const inputElement = instance.inputRef.current
    if (inputElement === null) return

    setInputFiles(inputElement, files)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDownProp?.(event)

    if (!event.defaultPrevented && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault()
      instance.inputRef.current?.click()
    }
  }

  const DropzonePrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <DropzonePrimitive
      role="region"
      id={instance.dropzoneId}
      aria-controls={`${instance.inputId} ${instance.listId}`}
      aria-disabled={drawn.disabled}
      aria-invalid={invalid}
      data-disabled={drawn.disabled ? "" : undefined}
      data-dragging={dragOver ? "" : undefined}
      data-invalid={invalid ? "" : undefined}
      data-slot="file-upload-dropzone"
      dir={drawn.dir}
      tabIndex={drawn.disabled ? undefined : 0}
      {...dropzoneProps}
      className={cn(
        "relative flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 transition-colors outline-none select-none hover:bg-accent/30 focus-visible:border-ring/50 data-dragging:border-primary/30 data-dragging:bg-accent/30 data-invalid:border-destructive data-invalid:ring-destructive/20 data-disabled:pointer-events-none",
        className
      )}
      onClick={onClick}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
    />
  )
}

interface FileUploadTriggerProps extends React.ComponentProps<"button"> {
  asChild?: boolean
}

function FileUploadTrigger(props: FileUploadTriggerProps) {
  const { asChild, onClick: onClickProp, ...triggerProps } = props

  const { instance, drawn } = useFileUploadContext(TRIGGER_NAME)

  const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClickProp?.(event)

    if (event.defaultPrevented) return

    instance.inputRef.current?.click()
  }

  const TriggerPrimitive = asChild === true ? SlotPrimitive.Slot : "button"

  return (
    <TriggerPrimitive
      type="button"
      aria-controls={instance.inputId}
      data-disabled={drawn.disabled ? "" : undefined}
      data-slot="file-upload-trigger"
      {...triggerProps}
      disabled={drawn.disabled}
      onClick={onClick}
    />
  )
}

interface FileUploadListProps extends React.ComponentProps<"div"> {
  orientation?: "horizontal" | "vertical"
  asChild?: boolean
  forceMount?: boolean
}

function FileUploadList(props: FileUploadListProps) {
  const { className, orientation = "vertical", asChild, forceMount, ...listProps } = props

  const context = useFileUploadContext(LIST_NAME)
  const fileCount = useSelected(context, (state) => state.files.length)
  const shouldRender = forceMount || fileCount > 0

  if (!shouldRender) return null

  const ListPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <ListPrimitive
      role="list"
      id={context.instance.listId}
      aria-orientation={orientation}
      data-orientation={orientation}
      data-slot="file-upload-list"
      data-state={shouldRender ? "active" : "inactive"}
      dir={context.drawn.dir}
      {...listProps}
      className={cn(
        "flex flex-col gap-2 data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:slide-in-from-top-2 data-[state=inactive]:animate-out data-[state=inactive]:fade-out-0 data-[state=inactive]:slide-out-to-top-2",
        orientation === "horizontal" && "flex-row overflow-x-auto p-1.5",
        className
      )}
    />
  )
}

interface FileUploadItemProps extends React.ComponentProps<"div"> {
  value: File
  asChild?: boolean
}

function FileUploadItem(props: FileUploadItemProps) {
  const { value, asChild, className, ...itemProps } = props

  const id = React.useId()
  const statusId = `${id}-status`
  const nameId = `${id}-name`
  const sizeId = `${id}-size`
  const messageId = `${id}-message`

  const context = useFileUploadContext(ITEM_NAME)
  const fileState = useSelected(context, (state) => stateOf(state.files, value))
  const fileCount = useSelected(context, (state) => state.files.length)
  const fileIndex = useSelected(
    context,
    (state) =>
      O.getOrElse(
        A.findFirstIndex(state.files, (fileState) => fileState.file === value),
        () => -1
      ) + 1
  )

  if (fileState === undefined) return null

  const itemContext: ItemDrawing = {
    id,
    fileState,
    nameId,
    sizeId,
    statusId,
    messageId
  }

  const statusText = FileState.match(fileState, {
    error: (failed) => `Error: ${failed.error}`,
    uploading: (uploading) => `Uploading: ${uploading.progress}% complete`,
    success: () => "Upload complete",
    idle: () => "Ready to upload"
  })

  const ItemPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <FileUploadContext.Provider value={{ ...context, item: O.some(itemContext) }}>
      <ItemPrimitive
        role="listitem"
        id={id}
        aria-setsize={fileCount}
        aria-posinset={fileIndex}
        aria-describedby={`${nameId} ${sizeId} ${statusId} ${FileState.guards.error(fileState) ? messageId : ""}`}
        aria-labelledby={nameId}
        data-slot="file-upload-item"
        dir={context.drawn.dir}
        {...itemProps}
        className={cn("relative flex items-center gap-2.5 rounded-md border p-3", className)}
      >
        {props.children}
        <span id={statusId} className="sr-only">
          {statusText}
        </span>
      </ItemPrimitive>
    </FileUploadContext.Provider>
  )
}

interface FileUploadItemPreviewProps extends React.ComponentProps<"div"> {
  render?: {
    (fallback: () => React.ReactNode): (file: File) => React.ReactNode
    (file: File, fallback: () => React.ReactNode): React.ReactNode
  }
  asChild?: boolean
}

function FileUploadItemPreview(props: FileUploadItemPreviewProps) {
  const { render, asChild, children, className, ...previewProps } = props

  const context = useFileUploadContext(ITEM_PREVIEW_NAME)
  const itemContext = itemOf(context, ITEM_PREVIEW_NAME)

  const getDefaultRender = (file: File) => {
    if (itemContext.fileState !== undefined && pipe(itemContext.fileState.file.type, Str.startsWith("image/"))) {
      const url = context.instance.previewUrlOf(file)

      return <img src={url} alt={file.name} className="size-full object-cover" />
    }

    return getFileIcon(file)
  }

  const onPreviewRender = (file: File) => {
    if (render != null) {
      return render(file, () => getDefaultRender(file))
    }

    return getDefaultRender(file)
  }

  if (itemContext.fileState === undefined) return null

  const ItemPreviewPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <ItemPreviewPrimitive
      aria-labelledby={itemContext.nameId}
      data-slot="file-upload-preview"
      {...previewProps}
      className={cn(
        "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border bg-accent/50 [&>svg]:size-10",
        className
      )}
    >
      {onPreviewRender(itemContext.fileState.file)}
      {children}
    </ItemPreviewPrimitive>
  )
}

interface FileUploadItemMetadataProps extends React.ComponentProps<"div"> {
  asChild?: boolean
  size?: "default" | "sm"
}

function FileUploadItemMetadata(props: FileUploadItemMetadataProps) {
  const { asChild, size = "default", children, className, ...metadataProps } = props

  const context = useFileUploadContext(ITEM_METADATA_NAME)
  const itemContext = itemOf(context, ITEM_METADATA_NAME)

  if (itemContext.fileState === undefined) return null

  const ItemMetadataPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return (
    <ItemMetadataPrimitive
      data-slot="file-upload-metadata"
      dir={context.drawn.dir}
      {...metadataProps}
      className={cn("flex min-w-0 flex-1 flex-col", className)}
    >
      {children ?? (
        <>
          <span
            id={itemContext.nameId}
            className={cn("truncate text-sm font-medium", size === "sm" && "text-[13px] leading-snug font-normal")}
          >
            {itemContext.fileState.file.name}
          </span>
          <span
            id={itemContext.sizeId}
            className={cn("truncate text-xs text-muted-foreground", size === "sm" && "text-[11px] leading-snug")}
          >
            {formatBytes(itemContext.fileState.file.size)}
          </span>
          {FileState.guards.error(itemContext.fileState) && (
            <span id={itemContext.messageId} className="text-xs text-destructive">
              {itemContext.fileState.error}
            </span>
          )}
        </>
      )}
    </ItemMetadataPrimitive>
  )
}
interface FileUploadItemProgressProps extends React.ComponentProps<"div"> {
  variant?: "linear" | "circular" | "fill"
  size?: number
  asChild?: boolean
  forceMount?: boolean
}

function FileUploadItemProgress(props: FileUploadItemProgressProps) {
  const { variant = "linear", size = 40, asChild, forceMount, className, ...progressProps } = props

  const itemContext = itemOf(useFileUploadContext(ITEM_PROGRESS_NAME), ITEM_PROGRESS_NAME)

  if (itemContext.fileState === undefined) return null

  // Local change: read once here, so the branches below see a file state that is known to be there.
  const { progress } = itemContext.fileState

  const shouldRender = forceMount || progress !== 100

  if (!shouldRender) return null

  const ItemProgressPrimitive = asChild === true ? SlotPrimitive.Slot : "div"

  return ProgressVariant.match(variant, {
    circular: () => {
      const circumference = 2 * Math.PI * ((size - 4) / 2)
      const strokeDashoffset = circumference - (progress / 100) * circumference

      return (
        <ItemProgressPrimitive
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-valuetext={`${progress}%`}
          aria-labelledby={itemContext.nameId}
          data-slot="file-upload-progress"
          {...progressProps}
          className={cn("absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2", className)}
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
        </ItemProgressPrimitive>
      )
    },

    fill: () => {
      const progressPercentage = progress
      const topInset = 100 - progressPercentage

      return (
        <ItemProgressPrimitive
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercentage}
          aria-valuetext={`${progressPercentage}%`}
          aria-labelledby={itemContext.nameId}
          data-slot="file-upload-progress"
          {...progressProps}
          className={cn("absolute inset-0 bg-primary/50 transition-[clip-path] duration-300 ease-linear", className)}
          style={{
            clipPath: `inset(${topInset}% 0% 0% 0%)`
          }}
        />
      )
    },

    linear: () => (
      <ItemProgressPrimitive
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        aria-valuetext={`${progress}%`}
        aria-labelledby={itemContext.nameId}
        data-slot="file-upload-progress"
        {...progressProps}
        className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
      >
        <div
          className="h-full w-full flex-1 bg-primary transition-transform duration-300 ease-linear"
          style={{
            transform: `translateX(-${100 - progress}%)`
          }}
        />
      </ItemProgressPrimitive>
    )
  })
}

interface FileUploadItemDeleteProps extends React.ComponentProps<"button"> {
  asChild?: boolean
}

function FileUploadItemDelete(props: FileUploadItemDeleteProps) {
  const { asChild, onClick: onClickProp, ...deleteProps } = props

  const context = useFileUploadContext(ITEM_DELETE_NAME)
  const itemContext = itemOf(context, ITEM_DELETE_NAME)

  const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClickProp?.(event)

    if (itemContext.fileState === undefined || event.defaultPrevented) return

    context.instance.dispatch(StoreAction.cases.REMOVE_FILE.make({ file: itemContext.fileState.file }))
  }

  if (itemContext.fileState === undefined) return null

  const ItemDeletePrimitive = asChild === true ? SlotPrimitive.Slot : "button"

  return (
    <ItemDeletePrimitive
      type="button"
      aria-controls={itemContext.id}
      aria-describedby={itemContext.nameId}
      data-slot="file-upload-item-delete"
      {...deleteProps}
      onClick={onClick}
    />
  )
}

interface FileUploadClearProps extends React.ComponentProps<"button"> {
  forceMount?: boolean
  asChild?: boolean
}

function FileUploadClear(props: FileUploadClearProps) {
  const { asChild, forceMount, disabled, onClick: onClickProp, ...clearProps } = props

  const context = useFileUploadContext(CLEAR_NAME)
  const fileCount = useSelected(context, (state) => state.files.length)

  const isDisabled = disabled || context.drawn.disabled

  const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClickProp?.(event)

    if (event.defaultPrevented) return

    context.instance.dispatch(StoreAction.cases.CLEAR.make({}))
  }

  const shouldRender = forceMount || fileCount > 0

  if (!shouldRender) return null

  const ClearPrimitive = asChild === true ? SlotPrimitive.Slot : "button"

  return (
    <ClearPrimitive
      type="button"
      aria-controls={context.instance.listId}
      data-slot="file-upload-clear"
      data-disabled={isDisabled ? "" : undefined}
      {...clearProps}
      disabled={isDisabled}
      onClick={onClick}
    />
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
   * Subscribe to the selected part of the surrounding file upload’s state.
   *
   * @category getters
   */
  useStore as useFileUpload
}
