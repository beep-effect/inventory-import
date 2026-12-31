/**
 * This module reads a file in a worker and sends its chunks to the server, with one upload per tab that
 * survives navigation. Cancel stops the worker and requests and waits for the server to delete what reached it
 * before reporting cancellation. An upload belongs to one member, pauses while identity is checked and ends on
 * a change of person. On the member's own organization switch, stop and clean up a transfer still sending or
 * let server preparation finish, report the outcome and keep the chosen file where it was opened.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { data, droppedFiles, query } from "@beep/browser/Dom"
import { browserZoneHeaders } from "@beep/locale/ReaderRequest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadChunk } from "@inventory/catalog-contract/Staging/Upload.payload"
import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { requiredFields } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import { savedRows } from "@inventory/catalog-domain/Staging/Upload.rules"
import { nextMicrotask, onceEnded } from "@inventory/client/Api.rules"
import { invalidate } from "@inventory/client/Api.runtime"
import { ChunkNotLoaded, prefetchChunk } from "@inventory/client/Chunk.browser"
import { FileMoved } from "@inventory/client/File.browser"
import { request } from "@inventory/client/Http.browser"
import { beforeOwnSwitch, memberKey, ofMember } from "@inventory/client/Member.atoms"
import { askWhoIsSignedIn, onceSignedInKnown } from "@inventory/client/Member.runtime"
import { failureOf, isTransient, sayError } from "@inventory/client/SayError.rules"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { MemberKey } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"
import { navigate } from "@inventory/ui/Route.browser"
import { leavingApp } from "@inventory/ui/Route.data"
import { toast } from "@inventory/ui/components/toast"

import { catalogKeys } from "../Catalog.data.ts"
import type { Client } from "../Catalog.runtime.ts"
import { apiPrefixOf, call, catalogRuntime, fork } from "../Catalog.runtime.ts"
import { importAddress } from "../Import/ImportAddress.rules.ts"
import { importTableOf, importViewOf, openWorkbookOf } from "../Import/ImportView.atoms.ts"
import { OpenWorkbook } from "../Import/values/OpenWorkbook.value.ts"
import { reader } from "../Reading/Reader.browser.ts"
import { ReadMessage, refusedFileOf } from "../Reading/Reader.rules.ts"
import { ReadRequest } from "../Reading/values/ReadRequest.value.ts"
import { ReaderProgress } from "../Reading/values/ReaderProgress.value.ts"
import { StagedRows } from "../Reading/values/StagedRows.value.ts"
import { ReaderWorkbook } from "../Reading/values/WorkbookDetails.value.ts"
import { $I } from "../internal/identity.ts"
import { sheetsToPick } from "./SheetsToPick.rules.ts"
import * as UploadState from "./Upload.state.ts"
import { uploadState } from "./UploadProgress.atoms.ts"
import { RefusedWorkbook } from "./values/RefusedWorkbook.value.ts"
import { UploadEnd } from "./values/UploadEnd.value.ts"
import { UploadFailureStep } from "./values/UploadFailureStep.value.ts"

/** The reader itself failed (not the file): `message` says so, for the person. */
class ReadFailed extends S.TaggedError<ReadFailed, { readonly brand: unique symbol }>($I.id("ReadFailed"))(
  "ReadFailed",
  { message: S.String },
  { description: "The reader itself failed while reading the file" }
) {
  static readonly is = S.is(this)
}

/** The person switched organization while the file was on its way: it was for the one they left. */
class LeftBehind extends S.TaggedError<LeftBehind, { readonly brand: unique symbol }>($I.id("LeftBehind"))(
  "LeftBehind",
  {},
  { description: "The person switched organizations while uploading a file" }
) {
  static readonly is = S.is(this)
}

/**
 * What the upload can end in short of an import: the file's own problem (the reader's refusal, or the server's
 * answer), the file changed on disk after it was chosen, a chunk of the reader's code that did not load (a newer
 * version is out), the reader failing, the person leaving its organization, or a request failing (a typed refusal, the network, an
 * answer that did not decode).
 */
// literal-case: catalog HTTP API endpoint names
type Refused<K extends "beginUpload" | "putChunk" | "finishUpload"> = Effect.Error<ReturnType<Client["imports"][K]>>
type UploadError =
  | RefusedFile
  | FileProblem
  | FileMoved
  | ChunkNotLoaded
  | ReadFailed
  | LeftBehind
  | Refused<"beginUpload">
  | Refused<"putChunk">
  | Refused<"finishUpload">

/**
 * Sends one request of an upload as whoever started it, or not at all: held while who is signed in is being asked
 * (again), and never sent as anybody else. Asked of every try, a retry included. Each is sent with the page's
 * registry, so it names the member its page is for, as every other request does.
 */
const asStarter = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly startedAs: O.Option<MemberKey>
}): (<A, E>(request: Effect.Effect<A, E>) => Effect.Effect<A, E | LeftBehind>) => {
  const { registry, startedAs } = input
  return (request) =>
    onceSignedInKnown(registry).pipe(
      Effect.andThen((): Effect.Effect<void, LeftBehind> =>
        sameMemberKey(registry.get(memberKey), startedAs) ? Effect.void : Effect.fail(LeftBehind.make({}))
      ),
      // An upload runs outside any atom, so nothing else hands its requests the page's registry, and without it the
      // API's client names no member (`ofThisPage`): the server would judge the file as whoever the cookie names.
      Effect.andThen(Effect.provideService(request, AtomRegistry.AtomRegistry, registry))
    )
}

/** A staging step's answer: what it made, or the file's problem as this upload's failure. */
const staged = <A, E>(answer: Effect.Effect<Result.Result<A, FileProblem>, E>): Effect.Effect<A, E | FileProblem> =>
  answer.pipe(retrying, Effect.flatMap(Effect.fromResult))

/** Pieces sent at once. Three keeps the network busy without queueing work on a server that writes one at a time. */
const inFlight = 3

/** A request that failed on the network or with a server error is tried three more times, waiting longer each time. */
const retrying = <A, E>(effect: Effect.Effect<A, E>) =>
  effect.pipe(Effect.retry({ schedule: Schedule.exponential("400 millis"), times: 3, while: isTransient }))

/** Publish the new state before carrying out its intents in order. */
const send: {
  (message: UploadState.Message): (registry: AtomRegistry.AtomRegistry) => void
  (registry: AtomRegistry.AtomRegistry, message: UploadState.Message): void
} = dual(2, (registry: AtomRegistry.AtomRegistry, message: UploadState.Message): void => {
  const { state, intents } = UploadState.update(registry.get(uploadState), message)
  registry.set(uploadState, state)
  for (const intent of intents) {
    UploadState.Intent.match(intent, {
      MarkLast: () =>
        registry.update(
          uploadRunning,
          O.map((now) => ({ ...now, last: true }))
        ),
      // Fetch the review's code while the rows are saving.
      PrefetchReview: () => prefetchChunk(() => import("../Review/ReviewStep.screen.tsx"))
    })
  }
})

/**
 * The upload under way: its fiber, the server's id for it once the server has one, who started it and who to tell
 * how it ends. Kept for the page, as the upload carries on across pages; none while none is under way.
 */
interface Running {
  readonly fiber: Fiber.Fiber<Finished, UploadError>
  readonly fileName: string
  readonly uploadId: O.Option<ImportId>
  readonly onEnd: (end: UploadEnd) => void
  /** Who the upload was started as: it is sent as them alone, and its import is theirs. */
  readonly startedAs: O.Option<MemberKey>
  /** True once its last request is out (it is being prepared), or it is being cancelled: nothing more to stop. */
  readonly last: boolean
  /** Stops listening for the page being left, and for another organization. */
  readonly stop: () => void
  /** True once the person's own switch of organization waits for it: how it ends is said where they are next. */
  readonly leaving: boolean
  /** Done when it has ended, what reached the server deleted if it did not arrive: what a switch waits for. */
  readonly ended: Deferred.Deferred<void>
}
const uploadRunning = Atom.make<O.Option<Running>>(O.none()).pipe(Atom.keepAlive)

type Finished = {
  readonly view: ImportView
  readonly table: StagedTable
  readonly workbook: ReaderWorkbook
}

interface UploadProgramOptions {
  readonly registry: AtomRegistry.AtomRegistry
  readonly client: Client
  readonly startedAs: O.Option<MemberKey>
}

/** Reads `file` in the worker, sends it in chunks as they arrive, and finishes it. Reports each step to the store. */
const program: {
  (options: UploadProgramOptions): (request: ReadRequest) => Effect.Effect<Finished, UploadError>
  (request: ReadRequest, options: UploadProgramOptions): Effect.Effect<Finished, UploadError>
} = dual(
  2,
  Effect.fn("upload.program")(function* (
    request: ReadRequest,
    { registry, client, startedAs }: UploadProgramOptions
  ): Effect.fn.Return<Finished, UploadError> {
    const fileName = request.file.name
    const mine = asStarter({ registry, startedAs })
    const begun = yield* Deferred.make<{
      readonly id: ImportId
      readonly sizes: ReadonlyArray<number>
      readonly head: StagedHead
      readonly workbook: ReaderWorkbook
    }>()
    const chunks: Array<ReadonlyArray<StagedRow> | undefined> = []
    const acknowledged: Array<number> = []

    // Every step's own errors (a typed refusal, the network) end the stream the same way, so they are not told apart
    // here: the observer in `start` turns whatever ended it into a sentence.
    const handle = (message: ReadMessage): Effect.Effect<void, UploadError> =>
      ReadMessage.$match(message, {
        Progress: Effect.fn("Upload.progress")(function* (progress): Effect.fn.Return<void, never> {
          const read = yield* ReaderProgress.decodeEffect(progress).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(Invariant.make({ message: "The file reader's progress did not decode" }))
            )
          )
          send(
            registry,
            UploadState.Message.cases.ReadProgress.make({ fileName, rowsRead: read.rowsRead, rows: read.rows })
          )
        }),
        Head: Effect.fn("Upload.head")(function* (message): Effect.fn.Return<
          void,
          FileProblem | LeftBehind | Refused<"beginUpload">
        > {
          // The head crossed in its schema's encoded form; decode once after structured clone, as for chunks.
          const read = yield* StagedHead.decodeEffect(message.head).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(Invariant.make({ message: "The file reader's head did not decode" }))
            )
          )
          const workbook = yield* ReaderWorkbook.decodeEffect(message.workbook).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(Invariant.make({ message: "The file reader's workbook did not decode" }))
            )
          )
          const rows = Num.sumAll(message.chunkSizes)
          const uploadHead = yield* UploadHead.makeEffect(read).pipe(
            Effect.mapError((issue) => new S.SchemaError(issue))
          )
          // One key for this file: a begin sent again after a lost answer is the same upload on the server, so the
          // begin can be retried like every other step.
          const key = UploadKey.make(SecureRandom.uuidV4Unsafe())
          const { id } = yield* client.imports
            .beginUpload({
              payload: {
                key,
                head: uploadHead,
                rowCount: rows,
                chunkCount: message.chunkSizes.length
              }
            })
            .pipe(mine, staged)
          registry.update(
            uploadRunning,
            O.map((now) => ({ ...now, uploadId: O.some(id) }))
          )
          send(registry, UploadState.Message.cases.SavingStarted.make({ fileName, uploadId: id, rows }))
          yield* Deferred.succeed(begun, { id, sizes: message.chunkSizes, head: read, workbook })
        }),
        Chunk: Effect.fn("Upload.chunk")(function* (message): Effect.fn.Return<
          void,
          FileProblem | LeftBehind | Refused<"putChunk">
        > {
          // The rows crossed the threads in the wire's form (`StagedRows`): decoded once here.
          // Our own reader made them, so rows that do not decode are a defect, not the file's problem.
          const decoded = yield* StagedRows.decodeEffect(message.rows).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(Invariant.make({ message: "The file reader's rows did not decode" }))
            )
          )
          const payload = yield* UploadChunk.makeEffect({ seq: message.seq, rows: decoded }).pipe(
            Effect.mapError((issue) => new S.SchemaError(issue))
          )
          chunks[message.seq] = decoded
          const { id, sizes } = yield* Deferred.await(begun)
          yield* client.imports
            .putChunk({
              params: { id },
              payload
            })
            .pipe(mine, staged)
          acknowledged.push(message.seq)
          const rows = Num.sumAll(sizes)
          send(
            registry,
            UploadState.Message.cases.PieceSaved.make({
              fileName,
              uploadId: id,
              rowsSaved: savedRows({ chunkSizes: sizes, acknowledged }),
              rows
            })
          )
        }),
        Done: () => Effect.void,
        Refused: (refusal) => Effect.fail(refusedFileOf(refusal)),
        // The file's own: said, and never retried.
        Moved: ({ error }) =>
          FileMoved.decodeEffect(error).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(Invariant.make({ message: "The file reader's FileMoved did not decode" }))
            ),
            Effect.flatMap(Effect.fail)
          ),
        // A typed failure, not a bug: one Warn line with what the browser rejected, and the person's words.
        Outdated: ({ error }) =>
          ChunkNotLoaded.decodeEffect(error).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(Invariant.make({ message: "The file reader's ChunkNotLoaded did not decode" }))
            ),
            Effect.tap(() =>
              Effect.logWarning("The reader's code did not load").pipe(
                Effect.annotateLogs("error.type", "ChunkNotLoaded")
              )
            ),
            Effect.flatMap(Effect.fail)
          ),
        // The reader's cause can quote the file. Keep the failure type in the diagnostic.
        Crashed: ({ message }) =>
          Effect.logError("The file reader stopped").pipe(
            Effect.annotateLogs("error.type", "ReadFailed"),
            Effect.andThen(Effect.fail(ReadFailed.make({ message })))
          )
      })

    yield* reader(request).pipe(Stream.mapEffect(handle, { concurrency: inFlight }), Stream.runDrain)
    const { id, sizes, head, workbook } = yield* Deferred.await(begun)
    const rows = Num.sumAll(sizes)
    send(registry, UploadState.Message.cases.LastSent.make({ fileName, uploadId: id, rows }))
    const view = yield* client.imports.finishUpload({ params: { id } }).pipe(mine, staged)
    const table = StagedTable.make(
      Struct.assign(head, {
        rows: A.flatten(A.getSomes(A.makeBy(chunks.length, (seq) => O.fromUndefinedOr(chunks[seq]))))
      })
    )
    return { view, table, workbook } satisfies Finished
  })
)

/**
 * Asks the server to delete an upload, as whoever started it. Succeeds with whether it answered; a delete that did not
 * go through is said at Warning (its upload stays staged until it expires), unless it was only interrupted.
 */
const discard = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly startedAs: O.Option<MemberKey>
  readonly uploadId: O.Option<ImportId>
}): Effect.Effect<boolean> =>
  call((client) =>
    O.match(input.uploadId, {
      onNone: () => Effect.void,
      onSome: (id) => client.imports.discardUpload({ params: { id } }).pipe(asStarter(input))
    })
  ).pipe(
    Effect.tapCause((cause) =>
      Cause.hasInterruptsOnly(cause)
        ? Effect.void
        : Effect.logWarning("The upload could not be deleted").pipe(
            Effect.annotateLogs("error.kind", Cause.hasDies(cause) ? "defect" : "failure")
          )
    ),
    Effect.exit,
    Effect.map(Exit.isSuccess)
  )

/** Puts a finished upload where the next screen looks for it, and moves on to it if the person is still here. */
const arrive = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly file: File
  readonly done: Finished
  readonly startedAs: O.Option<MemberKey>
  readonly leaving: boolean
  readonly mayOpen?: (() => boolean) | undefined
}) => {
  const { registry } = input
  const { view, table, workbook } = input.done
  // The person changed organization (or is changing, and the switch waited for this) while the file was being prepared:
  // the import belongs to the one they left, and is listed there. Nothing of it is put in place or opened.
  if (input.leaving || !sameMemberKey(registry.get(memberKey), input.startedAs)) {
    // Said where the person is now, with no way to open it: it is not this organization's to open.
    toast(`${view.fileName} was uploaded for the organization you were in when you chose it. It is listed there.`)
    return
  }
  registry.set(importViewOf(view.id), view)
  registry.set(importTableOf(view.id), table)
  invalidate(catalogKeys.openImports)
  invalidate(catalogKeys.activity)
  O.map(workbook, (workbook) =>
    registry.set(openWorkbookOf(view.id), O.some(OpenWorkbook.make(Struct.assign({ file: input.file }, workbook))))
  )
  // Straight to the review when every required field found its column by heading; to Match when one did not.
  const unmatched = A.some(
    view.mapping,
    (entry) => O.isNone(matchedColumn(entry)) && A.contains(requiredFields, entry.field)
  )
  const next = importAddress(view.id, unmatched ? "match" : "review")
  const stillHere = O.match(O.fromUndefinedOr(input.mayOpen), { onNone: () => true, onSome: (check) => check() })
  if (window.location.pathname === "/" && stillHere) navigate(next, { replace: false })
  else
    toast(`${view.fileName} is ready to review`, {
      action: { label: "Open", onAction: () => navigate(next, { replace: false }) }
    })
}

/** Whether an upload ended by being cancelled: Cancel handles its own ending. */
const endedByCancel = (exit: Exit.Exit<Finished, UploadError>) =>
  Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)

/** Whether an upload ended because who is signed in is another organization of the person's. */
const endedByLeavingBehind = (exit: Exit.Exit<Finished, UploadError>) =>
  Exit.isFailure(exit) && exit.cause.pipe(Cause.findErrorOption, O.exists(LeftBehind.is))

/**
 * How a failed upload ended, and at which step. The file changed on disk: it is read from the disk again only when
 * chosen again, so it is not kept to continue. The server refused the save for good (a bad request, a missing upload,
 * a role): sending it again gets the same answer, so the file is not kept to continue. Signed out still keeps it, for
 * after signing in.
 */
const failedEnd = ({ error, cause }: { readonly error: unknown; readonly cause: Cause.Cause<UploadError> }) => {
  const read = ReadFailed.is(error) || FileMoved.is(error)
  const rejected = !read && !NotSignedIn.is(error) && !isTransient(error) && cause.pipe(Cause.findErrorOption, O.isSome)
  const step = read ? UploadFailureStep.Enum.Read : UploadFailureStep.Enum.Save
  return { end: rejected ? UploadEnd.cases.Rejected.make({}) : UploadEnd.cases.Failed.make({ step }), step }
}

/**
 * What an upload shows of the file's own problem, whichever side found it. The file is held with it where the reader
 * listed sheets to choose from: only a refusal of the reader's can end in another sheet.
 */
const refusalOf = (input: {
  readonly error: unknown
  readonly file: File
}): O.Option<{ readonly problem: FileProblem; readonly workbook: O.Option<RefusedWorkbook> }> => {
  const { error, file } = input
  if (FileProblem.is(error)) return O.some({ problem: error, workbook: O.none() })
  if (!RefusedFile.is(error)) return O.none()
  const { problem, sheets } = error
  const workbook = sheets.pipe(
    O.flatMap(sheetsToPick),
    O.map((sheets) => RefusedWorkbook.make({ file, sheets }))
  )
  return O.some({ problem, workbook })
}

/** Starts reading and sending `file`; `onEnd` is told how it ended. Ignored while another upload is under way. */
const start = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly file: File
  readonly sheet: O.Option<string>
  readonly onEnd: (end: UploadEnd) => void
  readonly mayOpen?: (() => boolean) | undefined
}) => {
  const { file, registry } = input
  const running = registry.get(uploadRunning)
  if (O.isSome(running)) {
    // The screen of this organization shows no upload: the one under way is another's, on its last request.
    if (!sameMemberKey(running.value.startedAs, registry.get(memberKey))) {
      toast(`${running.value.fileName} is still being prepared for the organization you chose it in`, {
        description: `Choose ${file.name} again in a moment.`
      })
    }
    return
  }
  send(registry, UploadState.Message.cases.Started.make({ fileName: file.name }))
  const startedAs = registry.get(memberKey)
  const fiber = fork((client) =>
    program(ReadRequest.make({ file, sheet: input.sheet }), { registry, client, startedAs })
  )
  /** This upload, while it is still the one under way. */
  const mine = () => O.filter(registry.get(uploadRunning), (now) => now.fiber === fiber)
  /** It was for the organization the person has left: said where they are now, and kept where it was chosen. */
  const leftBehind = () =>
    O.map(mine(), ({ onEnd, stop, ended }) => {
      registry.set(uploadRunning, O.none())
      stop()
      send(registry, UploadState.Message.cases.Ended.make({}))
      // As a save that failed: the chosen file stays kept for the organization it was chosen in, for Continue there.
      onEnd(UploadEnd.cases.Failed.make({ step: UploadFailureStep.Enum.Save }))
      void toast.error(`${file.name} was not uploaded`, {
        description:
          "You changed organization while it was on its way. It is kept for the one you chose it in: switch back there and continue it."
      })
      Deferred.doneUnsafe(ended, Exit.void)
    })
  /**
   * The person's own switch of organization, pressed while this is under way, before it is sent: still sending, it is
   * stopped and what reached the server is deleted, as their member; its last request out, its answer is waited for.
   */
  const beforeSwitch: Effect.Effect<void> = Effect.suspend(() =>
    O.match(mine(), {
      onNone: () => Effect.void,
      onSome: (running) => {
        registry.update(
          uploadRunning,
          O.map((now) => ({ ...now, leaving: true }))
        )
        if (running.last) return Deferred.await(running.ended)
        // The stop and the delete run on their own: a switch cut off while it waits stops waiting, and they still
        // finish. What is said once they have waits with the switch, and is not said if the switch was cut off.
        return Effect.forkDetach(
          Fiber.interrupt(fiber).pipe(
            Effect.andThen(
              Effect.suspend(() => discard({ registry, startedAs, uploadId: O.flatMap(mine(), (now) => now.uploadId) }))
            )
          ),
          { startImmediately: true }
        ).pipe(Effect.flatMap(Fiber.join), Effect.andThen(Effect.sync(leftBehind)))
      }
    })
  )
  registry.update(beforeOwnSwitch, A.append(beforeSwitch))
  // The person is in another organization from now on: nothing more of it is read or sent. Once it is being prepared,
  // its last request is out, and its answer says where it went (`arrive`).
  const unfollow = registry.subscribe(memberKey, (now) => {
    if (sameMemberKey(now, startedAs) || O.exists(mine(), (running) => running.last)) return
    leftBehind()
    catalogRuntime().runFork(Fiber.interrupt(fiber))
  })
  // Leaving the page mid-upload: ask the server to delete what arrived, in a request that outlives the page.
  const onHide = () => {
    apiPrefixOf().pipe(
      O.zipWith(
        O.flatMap(mine(), (now) => now.uploadId),
        (prefix, id) => ({ prefix, id })
      ),
      O.map(({ id, prefix }) => {
        // Run at once, so the request is sent before the page goes; `keepalive` lets it outlive the page.
        catalogRuntime().runFork(
          request(`${prefix}/imports/uploads/${encodeURIComponent(id)}`, {
            method: "DELETE",
            keepalive: true,
            headers: browserZoneHeaders(false)
          }).pipe(
            // The page is leaving: nothing can be said. The server deletes what arrived within the hour.
            Effect.catch(() => Effect.logDebug("The upload could not be deleted on leaving the page"))
          )
        )
      })
    )
  }
  // The app itself leaves the page (a sign-out, somebody else signed in): whoever is signed in by then is not who
  // uploaded it, so nothing is asked of the server as them. It deletes what arrived within the hour.
  const onLeave = () => window.removeEventListener("pagehide", onHide)
  window.addEventListener("pagehide", onHide)
  window.addEventListener(leavingApp, onLeave)
  registry.set(
    uploadRunning,
    O.some({
      fiber,
      fileName: file.name,
      uploadId: O.none(),
      onEnd: input.onEnd,
      startedAs,
      last: false,
      leaving: false,
      ended: Deferred.makeUnsafe<void>(),
      stop: () => {
        registry.update(
          beforeOwnSwitch,
          A.filter((work) => work !== beforeSwitch)
        )
        unfollow()
        window.removeEventListener("pagehide", onHide)
        window.removeEventListener(leavingApp, onLeave)
      }
    })
  )
  /** Say how a failed upload ended, after letting go of what reached the server, and tell whoever asked. */
  const endFailed = ({
    error,
    cause,
    running
  }: {
    readonly error: unknown
    readonly cause: Cause.Cause<UploadError>
    readonly running: Running
  }) => {
    const { onEnd, uploadId, leaving, ended } = running
    const refusal = refusalOf({ error, file })
    const reason = O.match(refusal, { onNone: () => error, onSome: ({ problem }) => problem })
    // Nothing half-sent stays behind, as its member (a switch waits for this); the server would also delete it within
    // the hour.
    catalogRuntime().runFork(
      discard({ registry, startedAs, uploadId }).pipe(onceEnded(() => Deferred.doneUnsafe(ended, Exit.void)))
    )
    // Nobody is signed in: the page's idea of who is signed in is out of date. The chosen file stays kept, to continue.
    if (NotSignedIn.is(error)) askWhoIsSignedIn(registry)
    // Its own reason, said where the person is next when they are leaving its organization: what the screen holds of
    // it is that organization's, and is let go with it.
    if (leaving || !sameMemberKey(registry.get(memberKey), startedAs)) {
      void toast.error(`${file.name} was not uploaded`, { description: sayError(reason, { fields: {} }).sentence })
    }
    // The file's own problem is said as data: what is wrong with it and what to do.
    if (O.isSome(refusal)) {
      onEnd(UploadEnd.cases.Refused.make({ asks: O.isSome(refusal.value.workbook) }))
      send(registry, UploadState.Message.cases.Refused.make(refusal.value))
      return
    }
    // The page is older than the server: said with a Reload button, and the chosen file kept, so saved progress offers
    // Continue once the person has reloaded. The page never reloads by itself.
    if (ChunkNotLoaded.is(error)) {
      onEnd(UploadEnd.cases.Outdated.make({}))
      send(registry, UploadState.Message.cases.Outdated.make({ fileName: file.name }))
      return
    }
    const { end, step } = failedEnd({ error, cause })
    onEnd(end)
    send(
      registry,
      UploadState.Message.cases.Failed.make({
        fileName: file.name,
        step,
        message: ReadFailed.is(error) ? error.message : sayError(error, { fields: {} }).sentence
      })
    )
  }
  fiber.addObserver((exit) => {
    const current = mine()
    // Cancel handles its own ending.
    if (O.isNone(current) || endedByCancel(exit)) return
    const { onEnd, stop, leaving, ended } = current.value
    // Nothing of it could be sent any more: who is signed in is another organization of the person's.
    if (endedByLeavingBehind(exit)) {
      leftBehind()
      return
    }
    registry.set(uploadRunning, O.none())
    stop()
    if (Exit.isSuccess(exit)) {
      send(registry, UploadState.Message.cases.Ended.make({}))
      onEnd(UploadEnd.cases.Arrived.make({}))
      arrive({ registry, file, done: exit.value, startedAs, leaving, mayOpen: input.mayOpen })
      Deferred.doneUnsafe(ended, Exit.void)
      return
    }
    // An interrupt left above (Cancel handles its own ending), so the cause holds a failure or a defect to say.
    const failed = failureOf(exit.cause)
    if (O.isSome(failed)) endFailed({ error: failed.value, cause: exit.cause, running: current.value })
  })
}

/**
 * Stops the upload under way: the worker ends, requests in flight are aborted, and what reached the server is
 * deleted. Once the import is being prepared it is too late, and Cancel is not offered then.
 */
const cancel = (registry: AtomRegistry.AtomRegistry): void => {
  const running = registry.get(uploadRunning)
  if (O.isNone(running) || UploadState.State.isAnyOf(["Preparing", "Cancelling"])(registry.get(uploadState))) return
  const current = running.value
  send(
    registry,
    UploadState.Message.cases.CancelPressed.make({ fileName: current.fileName, uploadId: current.uploadId })
  )
  catalogRuntime().runFork(
    Fiber.interrupt(current.fiber).pipe(
      // Each step after a wait runs on the next microtask, as a Promise's callback did: never inside the press.
      Effect.andThen(nextMicrotask),
      Effect.andThen(
        Effect.suspend(() => {
          // The server may have given the upload its id while the cancel was on its way.
          const uploadId = registry.get(uploadRunning).pipe(
            O.map((now) => now.uploadId),
            O.getOrElse(() => current.uploadId)
          )
          registry.set(uploadRunning, O.none())
          current.stop()
          current.onEnd(UploadEnd.cases.Cancelled.make({}))
          return discard({ registry, startedAs: current.startedAs, uploadId })
        })
      ),
      Effect.flatMap((answered) =>
        nextMicrotask.pipe(
          Effect.andThen(
            Effect.sync(() => {
              Deferred.doneUnsafe(current.ended, Exit.void)
              send(registry, UploadState.Message.cases.Ended.make({}))
              if (answered) toast(`Cancelled. Nothing from ${current.fileName} was saved.`)
              else
                toast.error(
                  `Cancelled, but the server could not be reached to delete what arrived. It is never imported and is deleted within the hour.`
                )
            })
          )
        )
      )
    )
  )
}

/**
 * What starting an upload takes: the file, the sheet of a workbook, and who to tell how the upload ended.
 *
 * **Details**
 *
 * An automatic upload can also provide a check that the person is still on the intended screen when the file arrives.
 *
 * @category models
 */
export interface UploadStart {
  readonly file: File
  readonly sheet: O.Option<string>
  readonly onEnd: (end: UploadEnd) => void
  readonly mayOpen?: (() => boolean) | undefined
}

/**
 * Starts reading and sending a file, unless another upload is under way. The upload step keeps the chosen file until
 * `onEnd` says how it ended. The upload carries on while the person opens another page.
 *
 * @category constants
 */
export const startUpload = Atom.fnSync((input: UploadStart, get) => {
  start({ ...input, registry: get.registry })
})

/**
 * Stops the upload under way and deletes what reached the server; not offered once the import is being prepared.
 *
 * @category constants
 */
export const cancelUpload = Atom.fnSync((_: void, get) => {
  cancel(get.registry)
})

/**
 * Puts away what the last upload said (a problem with the file, a failure), back to choosing a file.
 *
 * @category constants
 */
export const dismissUpload = Atom.fnSync((_: void, get) => {
  send(get.registry, UploadState.Message.cases.Dismissed.make({}))
})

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
 * **Details**
 *
 * The whole page takes a dropped file, not only the dashed box: a file let go beside the box would otherwise make the
 * browser open it and leave the app. One `drop` listener cancels the drop, hands the files to the step and only then
 * lowers the flag, and it stays the same listener for as long as the step is on screen. Two listeners did this once:
 * the first lowered the flag, the step drew again in the gap the browser leaves between listeners, and the second,
 * the one that cancels, was taken off the window before it ran. While the step takes no file (a viewer, an upload
 * under way) the drop is swallowed, so the page stays, and nothing is read. The dashed box takes a file dropped on it
 * itself.
 *
 * @category constants
 */
export const fileOverPage: Atom.Atom<boolean> = Atom.readable((get) => {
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
 * A sentence for a file the screen itself could not take (a sample that would not load, a file no longer kept).
 *
 * @category constants
 */
export const uploadProblem = ofMember(() => O.none<string>())
