/**
 * Save a source before asking the reader for the pieces. The small index is the recovery marker
 * between the two databases. A reader can resume from a complete Blob but never from a partial set of rows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { FileProblem, fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { maxFileBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { Draft, Enrollment } from "@inventory/catalog-local/Draft"
import { Command, Source } from "@inventory/catalog-local/Draft"
import { readLocalFile } from "@inventory/catalog-web/Reading/LocalFile.rules"
import type { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"
import { saySavingRows } from "@inventory/catalog-web/Upload/RowCount.rules"
import { fileBytes } from "@inventory/client/File.browser"
import { eraseSignedOutFile, loadFile, saveFile } from "@inventory/review/SavedProgress/SavedFile.browser"

import { selected } from "./Access.rules.ts"
import { fileScope } from "./Cleanup.browser.ts"
import { readIndex, updateRow } from "./Index.browser.ts"
import { forgetCopy } from "./LettingGo.browser.ts"
import type { TakesFiles } from "./NextFile.rules.ts"
import { nextStep } from "./NextFile.rules.ts"
import type { Owner, Saved } from "./Owner.browser.ts"
import { operation } from "./Owner.browser.ts"
import type { Access } from "./Permission.browser.ts"
import { authorize } from "./Permission.browser.ts"
import {
  Question,
  Recovery,
  chooseAgain,
  chosenFirst,
  isDoubtful,
  letGoElsewhere,
  movedFile,
  notSaved,
  openedInstead,
  recover,
  savedFirst,
  sheetInstead,
  sheetRefused,
  sheetSavedFirst,
  sheetToAsk
} from "./Recovery.rules.ts"
import { fileOnServer, handoverOf, unsettled } from "./Sharing.rules.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

const storage = OfflineRefusal.because("Storage")
const busy = OfflineRefusal.because("Busy")
const unopened = OfflineRefusal.because("Unopened")

interface Marked {
  readonly expected: Enrollment
  readonly draft: Draft
  readonly sharing: Saved["sharing"]
}

// The record as it is after this, untouched where it does not name the draft. `told` is true where this page itself saw
// the file chosen under the words that it will be shared, for a record that lost that.
const mark = (input: Marked & { readonly told: boolean }) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<Prepared, OfflineRefusal> {
      const { draft, sharing, told } = input
      if (!O.contains(row.file, draft.source.id)) return row
      // A newer indexed commit already announced a refresh. Never move the marker backwards.
      if (O.exists(row.revision, (value) => value > draft.revision)) return row
      const next = Prepared.make(
        Struct.assign(row, {
          pending: O.isSome(sharing) ? row.pending : draft.pending.length,
          revision: O.some(draft.revision),
          fileName: O.some(draft.source.start.head.fileName),
          sharingTold: row.sharingTold || told,
          // A copy was leaving with the presses the person had seen named. A later press is not among them.
          leaving: row.leaving && O.contains(row.revision, draft.revision)
        })
      )
      yield* keep(next)
      return next
    })
  })

/**
 * Keep the sign-out count and recovery marker in step with the last acknowledged revision. The count of a shared draft
 * is {@link recordSharing}'s, for a delivery changes it without a new revision.
 *
 * **Details**
 *
 * A record that names no file stays as it is: another tab let the copy go after this draft was read, and the index
 * tells this tab next.
 *
 * @category programs
 */
export const record = (input: Marked) =>
  mark({ ...input, told: false }).pipe(
    Effect.filterOrFail(({ file }) => O.isNone(file) || O.contains(file, input.draft.source.id), storage)
  )

/**
 * Keep the sign-out count to what the server lacks, the file and the unsettled choices, and a pause its refusal caused.
 *
 * **Details**
 *
 * `latest` is read when the index is held, so that of two reports the newer one stays. A pause is only ever added
 * here. Only a recheck the person asked for ends it.
 *
 * @category programs
 */
export const recordSharing = (input: {
  readonly expected: Enrollment
  readonly latest: () => Saved["sharing"]
  /** Whether the draft was read since the last press began, so that `latest` names every choice of this browser. */
  readonly read: boolean
}) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<Prepared, OfflineRefusal> {
      const latest = input.latest()
      if (O.isNone(latest)) return row
      const paused = row.paused || latest.value.sharing.paused
      const pressing = row.pressing && !input.read
      const sharedFile = pressing ? O.none() : fileOnServer(latest.value)
      const handover = handoverOf({ stored: row.handover, shared: latest.value })
      const pending = unsettled(latest.value)
      const next = Prepared.make(Struct.assign(row, { pending, sharedFile, paused, pressing, handover }))
      if (!Eq.equals(next, row)) yield* keep(next)
      return next
    })
  })

/**
 * Count the file of a shared draft again before a press goes to the worker. Where its reply is lost, nothing else tells
 * the sign-out of a choice that only this browser has. {@link recordSharing} ends it once the draft was read again.
 *
 * @category programs
 */
export const recordPress = (expected: Enrollment) =>
  updateRow({
    expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<Prepared, OfflineRefusal> {
      const next = Prepared.make(Struct.assign(row, { sharedFile: O.none<string>(), pressing: true }))
      yield* keep(next)
      return next
    })
  })

/**
 * The selected membership as the browser holds it now. A page reads it with the draft it belongs to.
 *
 * @category programs
 */
export const savedRow = readIndex.pipe(Effect.map(selected))

/** The record to go on with, and the chosen file it does not name because another tab was first. */
interface Chosen {
  readonly row: Prepared
  readonly turnedAway: O.Option<File>
}

// The page says beside the file choice that the file will be shared. None where the browser had no room for the file: then
// the record names none either, so another can be chosen at once. A record that names another tab's file comes back as it
// is.
const keepFile = (input: { readonly expected: Enrollment; readonly file: File }) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<O.Option<Chosen>, OfflineRefusal> {
      if (O.isSome(row.file)) return O.some({ row, turnedAway: O.some(input.file) })
      const file = SecureRandom.uuidV4Unsafe()
      const { name, size } = input.file
      const marked = Prepared.make(
        Struct.assign(row, {
          file: O.some(file),
          fileName: O.some(name),
          sharingTold: true
        })
      )
      yield* keep(marked)
      const scope = fileScope({ row, file })
      const isWhole = yield* saveFile(scope, input.file).pipe(
        Effect.andThen(loadFile(scope)),
        Effect.map(O.exists((blob) => blob.name === name && blob.size === size)),
        Effect.orElseSucceed(() => false)
      )
      if (isWhole) return O.some({ row: marked, turnedAway: O.none() })
      yield* eraseSignedOutFile(scope).pipe(Effect.mapError(storage))
      yield* keep(row)
      return O.none()
    })
  })

/**
 * Lets go of a file that never became a draft, with its record, so that another can be chosen.
 *
 * **Gotchas**
 *
 * Another tab may have saved the draft meanwhile. Its revision is in the record then, and nothing is let go.
 *
 * @category programs
 */
export const forgetUnread = (input: { readonly expected: Enrollment; readonly draftId: string }) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<void, OfflineRefusal> {
      const { draftId } = input
      if (!O.contains(row.file, draftId)) return
      if (O.isSome(row.revision)) return yield* busy()
      yield* eraseSignedOutFile(fileScope({ row, file: draftId })).pipe(Effect.mapError(storage))
      yield* keep(
        Prepared.make(
          Struct.assign(row, {
            file: O.none<string>(),
            fileName: O.none<string>(),
            sharingTold: false
          })
        )
      )
    })
  })

// The draft is the saved work, so a record without one follows it, and the unread file it named goes. What was said
// beside that file says nothing of this one. The words tell the person which file was not kept, and the record keeps
// its id, so that the tab which asks about that file says the same.
const follow = (input: { readonly expected: Enrollment; readonly draft: Draft }) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<O.Option<string>, OfflineRefusal> {
      const { id, start } = input.draft.source
      const { fileName } = start.head
      if (O.contains(row.file, id)) return O.none()
      if (O.isSome(row.file) && O.isSome(row.revision)) return yield* unopened()
      if (O.isSome(row.file))
        yield* eraseSignedOutFile(fileScope({ row, file: row.file.value })).pipe(Effect.mapError(storage))
      const next = { file: O.some(id), fileName: O.some(fileName), gaveWay: row.file, sharingTold: false }
      yield* keep(Prepared.make(Struct.assign(row, next)))
      return O.map(row.file, () => savedFirst({ dropped: row.fileName, saved: fileName }))
    })
  })

/**
 * What the page shows once the three stores were read: a draft, a question that comes before one, or neither. The note
 * says what became of a file that is gone, and `letGo` that it only tells of another tab letting this tab's file go.
 *
 * @category models
 */
export interface Restored {
  readonly draft: O.Option<Draft>
  readonly asks: O.Option<Question>
  readonly note: O.Option<string>
  readonly letGo: boolean
}

const nothing: Restored = { draft: O.none(), asks: O.none(), note: O.none(), letGo: false }
const opened = (draft: Draft): Restored => ({ ...nothing, draft: O.some(draft) })

const fileGone = (takes: TakesFiles) => `The browser cleared your file before it was read. ${nextStep(takes).again}`

/** What was said of sharing beside the choice of one file. It never speaks for another. */
interface Promised {
  readonly draftId: string
  readonly told: boolean
}

interface Opening {
  readonly expected: Enrollment
  readonly owner: Pick<Owner, "send">
  readonly progress: (words: string) => void
}

interface Reading extends Opening, Promised, TakesFiles {
  readonly file: File
}

/**
 * The sheet the person pressed, of the one file the question was about.
 *
 * @category models
 */
export interface PressedSheet {
  readonly draftId: string
  readonly name: string
}

interface Asked {
  readonly file: O.Option<File>
  readonly sheet: O.Option<PressedSheet>
  readonly promised: O.Option<Promised>
}

type Resolved = Effect.Effect<Restored, OfflineRefusal | FileProblem>

const readDraft = (owner: Pick<Owner, "send">) => owner.send(operation(Command.cases.Read.make({})))

// The first save of a long file can outlast the wait for one reply, or its worker. The worker answers in order, so its
// next answer says how that save ended. Only a change of worker is worth asking again: one that did not answer this
// either would keep the person waiting for ever.
const settled = (owner: Pick<Owner, "send">) =>
  readDraft(owner).pipe(Effect.retry({ schedule: Schedule.recurs(4), while: ({ reason }) => reason === "Busy" }))

const isStillChosen = (draftId: string) => savedRow.pipe(Effect.map(O.exists((row) => O.contains(row.file, draftId))))

// A save whose answer came too late, and that left no draft, was refused after the wait. The same request goes once
// more: the worker saves it at most once.
const trySave = Effect.fnUntraced(function* (input: {
  readonly owner: Pick<Owner, "send">
  readonly source: Source
}): Effect.fn.Return<{ readonly saved: Saved; readonly failure: O.Option<OfflineRefusal> }, OfflineRefusal> {
  const { owner, source } = input
  const action = operation(Command.cases.Stage.make({ source }))
  const attempt = owner.send(action).pipe(
    Effect.map((saved) => ({ saved, failure: O.none<OfflineRefusal>() })),
    Effect.catch((failure) => settled(owner).pipe(Effect.map((saved) => ({ saved, failure: O.some(failure) }))))
  )
  const first = yield* attempt
  const wasLate = O.isNone(first.saved.draft) && O.exists(first.failure, OfflineRefusal.leavesOpen)
  // Another tab may have let this file go during the long wait. Sent again, it would come back.
  return wasLate && (yield* isStillChosen(source.id)) ? yield* attempt : first
})

// Another tab changed the record while this one read its file, so all three stores are read once more. Of this tab's
// own file the page says what became of it.
const again = ({ draftId, expected, file, owner, progress, told }: Reading): Resolved => {
  const promised = O.some({ draftId, told })
  return resolve({ expected, owner, progress, promised, file: O.none(), sheet: O.none() }).pipe(
    Effect.bindTo("restored"),
    Effect.bind("row", () => savedRow),
    Effect.map(({ restored, row }) => {
      const gaveWay = O.exists(row, (entry) => O.contains(entry.gaveWay, draftId))
      const words = O.match(restored.draft, {
        onNone: () => O.some(letGoElsewhere(file.name)),
        onSome: ({ source }) =>
          source.id === draftId
            ? O.none<string>()
            : O.some(openedInstead({ dropped: file.name, gaveWay, opened: source.start.head.fileName }))
      })
      const letGo = O.isNone(restored.draft) && O.isNone(restored.note)
      return { ...restored, letGo, note: O.orElse(restored.note, () => words) }
    })
  )
}

// The draft this tab found after its own reading. A record that names it no longer was changed by another tab.
const openRead = Effect.fnUntraced(function* (
  input: Reading & { readonly draft: Draft; readonly sharing: Saved["sharing"] }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { draft, draftId, expected, sharing, told } = input
  if (draft.source.id !== draftId) return yield* again(input)
  const row = yield* mark({ expected, draft, sharing, told })
  return O.contains(row.file, draftId) ? opened(draft) : yield* again(input)
})

const isUnsaved = (problem: OfflineRefusal) => problem.reason === "Save" || OfflineRefusal.leavesOpen(problem)

const stage = Effect.fnUntraced(function* (
  input: Reading & { readonly read: LocalFile }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { draftId, expected, file, noNewFiles, owner, progress, read } = input
  const { chunks, start } = read
  const source = yield* Source.makeEffect({ id: draftId, start, chunks }).pipe(Effect.mapError(storage))
  progress(saySavingRows(start.rowCount))
  // Another tab may have chosen another file while the rows were read. One that does so after this is found below.
  if (!(yield* isStillChosen(draftId))) return yield* again(input)
  // A read without an answer leaves the record as it is: the save may still land, and the next read opens it as chosen.
  const { failure, saved } = yield* trySave({ owner, source })
  const { draft, sharing } = saved
  if (O.isSome(draft)) return yield* openRead({ ...input, draft: draft.value, sharing })
  if (O.isSome(failure) && !isUnsaved(failure.value)) return yield* failure.value
  if (!(yield* isStillChosen(draftId))) return yield* again(input)
  yield* forgetUnread({ expected, draftId })
  return yield* Effect.fail(notSaved({ fileName: file.name, wasRead: true, noNewFiles }))
})

// Another tab may have read the same file with success, so the database is asked again before the file goes.
const refused = Effect.fnUntraced(function* (
  input: Reading & { readonly refusal: RefusedFile }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { draftId, expected, noNewFiles, owner, refusal } = input
  const { problem } = refusal
  yield* Effect.logDebug("The reader refused a private file.").pipe(Effect.annotateLogs({ "error.type": problem.kind }))
  const { draft, sharing } = yield* readDraft(owner)
  if (O.isSome(draft)) return yield* openRead({ ...input, draft: draft.value, sharing })
  const asks = O.map(sheetInstead(refusal), (left) => Question.Sheet({ ...left, draftId }))
  if (O.isSome(asks)) return { ...nothing, asks, note: O.some(sheetRefused({ problem, noNewFiles })) }
  yield* forgetUnread({ expected, draftId })
  return yield* Effect.fail(chooseAgain({ problem, noNewFiles }))
})

const readFile = Effect.fnUntraced(function* (
  input: Reading & { readonly sheet: O.Option<PressedSheet> }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { draftId, file, progress } = input
  // Sheets of two workbooks may share a name. A press on the question of another file answers nothing here.
  const sheet = input.sheet.pipe(
    O.filter((pressed) => pressed.draftId === draftId),
    O.map(({ name }) => name)
  )
  const read = yield* readLocalFile({
    file,
    sheet,
    key: UploadKey.make(SecureRandom.uuidV4Unsafe()),
    onProgress: ({ rowsRead }) => progress("Reading rows on this device · " + rowsRead)
  }).pipe(Effect.result)
  if (Result.isFailure(read)) return yield* refused({ ...input, refusal: read.failure })
  const asks = O.filter(sheetToAsk(read.success), () => O.isNone(sheet))
  if (O.isSome(asks)) return { ...nothing, asks: O.some(Question.Sheet({ ...asks.value, draftId })) }
  return yield* stage({ ...input, read: read.success })
})

// Why the browser did not keep a file: it cannot be read any more, or there was no room for it.
const whyNotKept = ({ file, noNewFiles }: TakesFiles & { readonly file: File }) =>
  fileBytes(file).pipe(
    Effect.match({
      onFailure: () => movedFile(file.name),
      onSuccess: () => notSaved({ fileName: file.name, wasRead: false, noNewFiles })
    })
  )

// A page may have stopped after a draft was let go and before its file was, so that ends before the next file is kept.
const chosen = Effect.fnUntraced(function* (input: {
  readonly file: O.Option<File>
  readonly existing: O.Option<Draft>
  readonly authorized: Access
  readonly expected: Enrollment
}): Effect.fn.Return<Chosen, OfflineRefusal | FileProblem> {
  const { authorized, existing, expected } = input
  const { row } = authorized
  if (O.isNone(input.file) || O.isSome(existing)) return { row, turnedAway: input.file }
  const file = input.file.value
  // No reader takes a longer file, so it is refused before it needs any room here.
  const limitBytes = maxFileBytes.csv
  if (file.size > limitBytes) {
    const tooLong = { fileName: file.name, bytes: file.size, limitBytes, what: "files" }
    return yield* Effect.fail(fileProblem.tooManyBytes(tooLong))
  }
  if (row.leaving && O.isSome(row.file)) yield* forgetCopy({ expected, draftId: row.file.value })
  const kept = yield* keepFile({ expected, file })
  if (O.isSome(kept)) return kept.value
  const problem = yield* whyNotKept({ file, noNewFiles: authorized.noNewFiles })
  return yield* Effect.fail(problem)
})

/** Names the pressed sheet where the draft that opened holds another sheet of the same workbook. */
const nameSheet = (input: { readonly restored: Restored; readonly sheet: O.Option<PressedSheet> }): Restored => {
  const { restored, sheet } = input
  const words = O.gen(function* () {
    const { source } = yield* restored.draft
    const { draftId, name } = yield* sheet
    const { fileName, sheet: read } = source.start.head
    const saved = yield* read
    return yield* O.liftPredicate(
      sheetSavedFirst({ fileName, pressed: name, saved }),
      () => source.id === draftId && saved !== name
    )
  })
  return { ...restored, note: O.orElse(restored.note, () => words) }
}

/** Names the file chosen here beside the refusal of the other tab's file, which was read in its place. */
const nameBoth =
  (file: File) =>
  (failure: OfflineRefusal | FileProblem): OfflineRefusal | FileProblem =>
    "problem" in failure
      ? FileProblem.make(Struct.assign(failure, { problem: `${chosenFirst(file.name)} ${failure.problem}` }))
      : failure

// Another tab's draft or unread file has the one place there is. The page opens that and names the file chosen here.
const turnAway = (input: { readonly restored: Restored; readonly file: File }): Restored => {
  const { file, restored } = input
  const words = O.match(restored.draft, {
    onNone: () => chosenFirst(file.name),
    onSome: ({ source }) => savedFirst({ dropped: O.some(file.name), saved: source.start.head.fileName })
  })
  return { ...restored, note: O.some(words) }
}

const resolve = Effect.fnUntraced(function* (
  input: Opening & Asked
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { expected, owner, promised, sheet } = input
  const first = yield* readDraft(owner)
  const authorized = yield* authorize({ expected: O.some(expected), write: O.isSome(input.file) })
  const { row, turnedAway } = yield* chosen({ file: input.file, existing: first.draft, authorized, expected })
  const file = O.isNone(row.file)
    ? O.none<File>()
    : yield* loadFile(fileScope({ row, file: row.file.value })).pipe(Effect.mapError(storage))
  const seen = recover({ row, file, draft: first.draft })
  // Another tab may have saved or let go of the draft between the two reads, so neither is believed at once.
  const { draft, sharing } = isDoubtful(seen) ? yield* readDraft(owner) : first
  const open = (found: Draft) => {
    const told = O.exists(promised, (promise) => promise.draftId === found.source.id && promise.told)
    return mark({ expected, draft: found, sharing, told }).pipe(Effect.as(opened(found)))
  }
  const repair = (found: Draft) =>
    follow({ expected, draft: found }).pipe(
      Effect.flatMap((note) => open(found).pipe(Effect.map((restored) => ({ ...restored, note }))))
    )
  const found = Recovery.$match(isDoubtful(seen) ? recover({ row, file, draft }) : seen, {
    Nothing: (): Resolved => Effect.succeed(nothing),
    Finish: ({ draftId }) => forgetCopy({ expected, draftId }).pipe(Effect.as(nothing)),
    Open: ({ draft: found }) => open(found),
    Repair: ({ draft: found }) => repair(found),
    ReadFile: ({ draftId, file: kept }) =>
      authorized.editable
        ? readFile({ ...input, draftId, file: kept, told: row.sharingTold, noNewFiles: authorized.noNewFiles })
        : Effect.succeed(nothing),
    FileGone: ({ draftId }) =>
      forgetUnread({ expected, draftId }).pipe(Effect.as({ ...nothing, note: O.some(fileGone(authorized)) })),
    Lost: ({ lost }) => Effect.succeed({ ...nothing, asks: O.some(Question.Lost(lost)) }),
    Mismatch: () => Effect.fail(unopened())
  })
  return yield* O.match(turnedAway, {
    onNone: () => Effect.map(found, (restored) => nameSheet({ restored, sheet })),
    onSome: (other) =>
      found.pipe(
        Effect.mapBoth({ onFailure: nameBoth(other), onSuccess: (restored) => turnAway({ restored, file: other }) })
      )
  })
})

/**
 * Resolve both sides of an interrupted file choice. Only a completely staged file can reach Match or Review.
 *
 * **Details**
 *
 * Several tabs may read, save and let go of files at once. The saved draft wins over a file that was never saved, and
 * the note names the one that was not kept.
 *
 * @category programs
 */
export const restore = Effect.fn("Offline.restore")(function* (
  input: Omit<Opening, "expected"> &
    Omit<Asked, "promised"> & {
      readonly access: Access
    }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { access, file, owner, progress, sheet } = input
  return yield* resolve({ expected: access.row.enrollment, file, owner, progress, promised: O.none(), sheet })
})
