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

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { Draft, Enrollment } from "@inventory/catalog-local/Draft"
import { Command, Source } from "@inventory/catalog-local/Draft"
import { readLocalFile } from "@inventory/catalog-web/Reading/LocalFile.rules"
import type { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"
import { saySavingRows } from "@inventory/catalog-web/Upload/RowCount.rules"
import { eraseSignedOutFile, loadFile, saveFile } from "@inventory/review/SavedProgress/SavedFile.browser"

import { selected } from "./Access.rules.ts"
import { fileScope } from "./Cleanup.browser.ts"
import { readIndex, updateRow } from "./Index.browser.ts"
import { forgetCopy } from "./LettingGo.browser.ts"
import type { Owner, Saved } from "./Owner.browser.ts"
import { operation } from "./Owner.browser.ts"
import type { Access } from "./Permission.browser.ts"
import { authorize } from "./Permission.browser.ts"
import { Question, Recovery, notSaved, recover, sheetInstead, sheetToAsk } from "./Recovery.rules.ts"
import { fileOnServer, handoverOf, unsettled } from "./Sharing.rules.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

const storage = OfflineRefusal.because("Storage")
const busy = OfflineRefusal.because("Busy")

/**
 * Keep the sign-out count and recovery marker in step with the last acknowledged revision. The count of a shared draft
 * is {@link recordSharing}'s, for a delivery changes it without a new revision.
 *
 * @category programs
 */
export const record = (input: {
  readonly expected: Enrollment
  readonly draft: Draft
  readonly sharing: Saved["sharing"]
}) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<Prepared, OfflineRefusal> {
      const { draft, sharing } = input
      // Another tab let the copy go after this draft was read. The index tells this tab next.
      if (O.isNone(row.file)) return row
      if (!O.contains(row.file, draft.source.id)) return yield* storage()
      // A newer indexed commit already announced a refresh. Never move the marker backwards.
      if (O.exists(row.revision, (value) => value > draft.revision)) return row
      const next = Prepared.make(
        Struct.assign(row, {
          pending: O.isSome(sharing) ? row.pending : draft.pending.length,
          revision: O.some(draft.revision),
          // A copy was leaving with the presses the person had seen named. A later press is not among them.
          leaving: row.leaving && O.contains(row.revision, draft.revision)
        })
      )
      yield* keep(next)
      return next
    })
  })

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
  /** Whether the server offers sharing under this page's grant. */
  readonly offered: boolean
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
      const handover = handoverOf({ stored: row.handover, shared: latest.value, offered: input.offered })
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
 * Whether the person chose the saved file under the words that it will be shared, as the browser holds it now.
 *
 * @category programs
 */
export const wasToldOfSharing = readIndex.pipe(
  Effect.map((index) => O.exists(selected(index), ({ sharingTold }) => sharingTold))
)

// `sharing` is what the page said beside the file choice, which outlives a later change of the server's setting. None
// where the browser had no room for the file: then the record names none either, so another can be chosen at once.
const keepFile = (input: { readonly expected: Enrollment; readonly file: File; readonly sharing: boolean }) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<O.Option<Prepared>, OfflineRefusal> {
      if (O.isSome(row.file)) return yield* busy()
      const file = SecureRandom.uuidV4Unsafe()
      const { name, size } = input.file
      const marked = Prepared.make(
        Struct.assign(row, { file: O.some(file), fileName: O.some(name), sharingTold: input.sharing })
      )
      yield* keep(marked)
      const scope = fileScope({ row, file })
      const isWhole = yield* saveFile(scope, input.file).pipe(
        Effect.andThen(loadFile(scope)),
        Effect.map(O.exists((blob) => blob.name === name && blob.size === size)),
        Effect.orElseSucceed(() => false)
      )
      if (isWhole) return O.some(marked)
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
        Prepared.make(Struct.assign(row, { file: O.none<string>(), fileName: O.none<string>(), sharingTold: false }))
      )
    })
  })

// The draft is the saved work, so a record that names none follows it.
const repair = (input: { readonly expected: Enrollment; readonly draft: Draft }) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<void, OfflineRefusal> {
      const { id, start } = input.draft.source
      if (O.isSome(row.file)) return yield* busy()
      yield* keep(Prepared.make(Struct.assign(row, { file: O.some(id), fileName: O.some(start.head.fileName) })))
    })
  })

/**
 * What the page shows once the three stores were read: a draft, a question that comes before one, or neither. The note
 * says what became of a file that is gone.
 *
 * @category models
 */
export interface Restored {
  readonly draft: O.Option<Draft>
  readonly asks: O.Option<Question>
  readonly note: O.Option<string>
}

const nothing: Restored = { draft: O.none(), asks: O.none(), note: O.none() }
const opened = (draft: Draft): Restored => ({ ...nothing, draft: O.some(draft) })

const fileGone = "The browser cleared your file before it was read. Choose it again."

interface Reading {
  readonly expected: Enrollment
  readonly owner: Pick<Owner, "send">
  readonly draftId: string
  readonly file: File
  readonly progress: (words: string) => void
}

const readDraft = (owner: Pick<Owner, "send">) => owner.send(operation(Command.cases.Read.make({})))

// The first save of a long file can outlast the wait for one reply. The worker answers in order, so its next answer
// says how that save ended.
const settled = (owner: Pick<Owner, "send">) =>
  readDraft(owner).pipe(Effect.retry({ schedule: Schedule.recurs(4), while: ({ reason }) => reason === "Busy" }))

const stage = Effect.fnUntraced(function* (
  input: Reading & { readonly read: LocalFile }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { draftId, expected, file, owner, progress, read } = input
  const { chunks, start } = read
  const source = yield* Source.makeEffect({ id: draftId, start, chunks }).pipe(Effect.mapError(storage))
  progress(saySavingRows(start.rowCount))
  const sent = yield* owner.send(operation(Command.cases.Stage.make({ source }))).pipe(Effect.result)
  const { draft, sharing } = Result.isSuccess(sent) ? sent.success : yield* settled(owner)
  if (O.isSome(draft)) {
    yield* record({ expected, draft: draft.value, sharing })
    return opened(draft.value)
  }
  if (Result.isFailure(sent) && sent.failure.reason !== "Save") return yield* sent.failure
  yield* forgetUnread({ expected, draftId })
  return yield* Effect.fail(notSaved({ fileName: file.name, wasRead: true }))
})

// Another tab may have read the same file with success, so the database is asked again before the file goes.
const refused = Effect.fnUntraced(function* (
  input: Reading & { readonly refusal: RefusedFile }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { draftId, expected, owner, refusal } = input
  const { problem } = refusal
  yield* Effect.logDebug("The reader refused a private file.").pipe(Effect.annotateLogs({ "error.type": problem.kind }))
  const { draft, sharing } = yield* readDraft(owner)
  if (O.isSome(draft)) {
    yield* record({ expected, draft: draft.value, sharing })
    return opened(draft.value)
  }
  const asks = O.map(sheetInstead(refusal), (left) => Question.Sheet({ ...left, draftId }))
  if (O.isSome(asks)) return { ...nothing, asks, note: O.some(problem.problem + " " + problem.todo) }
  yield* forgetUnread({ expected, draftId })
  return yield* Effect.fail(problem)
})

const readFile = Effect.fnUntraced(function* (
  input: Reading & { readonly sheet: O.Option<string> }
): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { draftId, file, progress, sheet } = input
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

// A page may have stopped after a draft was let go and before its file was, so that ends before the next file is kept.
const chosen = Effect.fnUntraced(function* (input: {
  readonly file: O.Option<File>
  readonly existing: O.Option<Draft>
  readonly authorized: Access
  readonly expected: Enrollment
}): Effect.fn.Return<Prepared, OfflineRefusal | FileProblem> {
  const { authorized, existing, expected, file } = input
  const { row, sharing } = authorized
  if (O.isNone(file)) return row
  if (O.isSome(existing)) return yield* busy()
  if (row.leaving && O.isSome(row.file)) yield* forgetCopy({ expected, draftId: row.file.value })
  const kept = yield* keepFile({ expected, file: file.value, sharing })
  if (O.isSome(kept)) return kept.value
  return yield* Effect.fail(notSaved({ fileName: file.value.name, wasRead: false }))
})

/**
 * Resolve both sides of an interrupted file choice. Only a completely staged file can reach Match or Review.
 *
 * @category programs
 */
export const restore = Effect.fn("Offline.restore")(function* (input: {
  readonly access: Access
  readonly owner: Pick<Owner, "send">
  readonly file: O.Option<File>
  /** The sheet the person pressed. None asks for it where a workbook has several with rows. */
  readonly sheet: O.Option<string>
  readonly progress: (words: string) => void
}): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  const { access, owner, progress, sheet } = input
  const expected = access.row.enrollment
  const first = yield* readDraft(owner)
  const authorized = yield* authorize({ expected: O.some(expected), write: O.isSome(input.file) })
  const row = yield* chosen({ file: input.file, existing: first.draft, authorized, expected })
  const file = O.isNone(row.file)
    ? O.none<File>()
    : yield* loadFile(fileScope({ row, file: row.file.value })).pipe(Effect.mapError(storage))
  const seen = recover({ row, file, draft: first.draft })
  // Another tab may have saved or let go of the draft between the two reads, so neither is believed at once.
  const isDoubtful = Recovery.$is("Lost")(seen) || Recovery.$is("Repair")(seen)
  const { draft, sharing } = isDoubtful ? yield* readDraft(owner) : first
  const open = (found: Draft) => record({ expected, draft: found, sharing }).pipe(Effect.as(opened(found)))
  return yield* Recovery.$match(isDoubtful ? recover({ row, file, draft }) : seen, {
    Nothing: () => Effect.succeed(nothing),
    Finish: ({ draftId }) => forgetCopy({ expected, draftId }).pipe(Effect.as(nothing)),
    Open: ({ draft: found }) => open(found),
    Repair: ({ draft: found }) => repair({ expected, draft: found }).pipe(Effect.andThen(open(found))),
    ReadFile: ({ draftId, file: kept }): Effect.Effect<Restored, OfflineRefusal | FileProblem> =>
      authorized.editable
        ? readFile({ draftId, expected, file: kept, owner, progress, sheet })
        : Effect.succeed(nothing),
    FileGone: ({ draftId }) =>
      forgetUnread({ expected, draftId }).pipe(Effect.as({ ...nothing, note: O.some(fileGone) })),
    Lost: ({ lost }) => Effect.succeed({ ...nothing, asks: O.some(Question.Lost(lost)) }),
    Mismatch: () => Effect.fail(OfflineRefusal.make({ reason: "Unopened" }))
  })
})
