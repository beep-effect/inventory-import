/**
 * Save a source before asking the existing CSV reader for the pieces. The small index is the recovery marker
 * between the two databases. A reader can resume from a complete Blob but never from a partial set of rows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Hex from "effect/encoding/Hex"

import { browserWindow } from "@beep/browser/Window"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { Draft, Enrollment } from "@inventory/catalog-local/Draft"
import { Command, Source } from "@inventory/catalog-local/Draft"
import { readLocalCsv } from "@inventory/catalog-web/Reading/LocalCsv.rules"
import { loadFile, saveFile } from "@inventory/review/SavedProgress/SavedFile.browser"

import { selected } from "./Access.rules.ts"
import { fileScope } from "./Cleanup.browser.ts"
import { readIndex, updateRow } from "./Index.browser.ts"
import { forgetCopy } from "./LettingGo.browser.ts"
import type { Owner, Saved } from "./Owner.browser.ts"
import { operation } from "./Owner.browser.ts"
import type { Access } from "./Permission.browser.ts"
import { authorize } from "./Permission.browser.ts"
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

// Reject other sizes before reading any bytes and verify the contents before retaining a Blob.
const checkSample = Effect.fn("Offline.checkSample")(function* (file: File): Effect.fn.Return<void, FileProblem> {
  const refused = () =>
    FileProblem.make({
      kind: "WrongType",
      fileName: file.name,
      problem: "This rehearsal only accepts the clean sample.",
      todo: "Choose items_clean.csv or a copy with only the sku heading changed to Bin X7."
    })
  const page = browserWindow()
  if (O.isNone(page) || !/\.csv$/iu.test(file.name)) return yield* Effect.fail(refused())
  const samples = A.fromIterable(page.value.document.querySelectorAll<HTMLMetaElement>('meta[name="offline-sample"]'))
  const size = file.size + "-"
  if (!A.some(samples, (entry) => Str.startsWith(size)(entry.content))) return yield* Effect.fail(refused())
  const bytes = yield* Effect.tryPromise({ try: () => file.arrayBuffer(), catch: refused })
  const hash = yield* Effect.tryPromise({ try: () => crypto.subtle.digest("SHA-256", bytes), catch: refused })
  const expected = size + Hex.encode(new Uint8Array(hash))
  if (!A.some(samples, (entry) => entry.content === expected)) return yield* Effect.fail(refused())
})

// `sharing` is what the page said beside the file choice, which outlives a later change of the server's setting.
const keepFile = (input: { readonly expected: Enrollment; readonly file: File; readonly sharing: boolean }) =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<Prepared, OfflineRefusal> {
      if (O.isSome(row.file)) return yield* busy()
      const file = SecureRandom.uuidV4Unsafe()
      const marked = Prepared.make(Struct.assign(row, { file: O.some(file), sharingTold: input.sharing }))
      yield* keep(marked)
      const scope = fileScope({ row, file })
      yield* saveFile(scope, input.file).pipe(Effect.mapError(storage))
      const kept = yield* loadFile(scope).pipe(Effect.mapError(storage))
      if (!O.exists(kept, (blob) => blob.name === input.file.name && blob.size === input.file.size))
        return yield* storage()
      return marked
    })
  })

// A reader failure cannot disprove a concurrent Stage commit. Clear only reservations with no Blob.
const forgetMissing = (item: Prepared) =>
  updateRow({
    expected: item.enrollment,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<Prepared, OfflineRefusal> {
      if (O.isSome(row.revision) || O.isNone(row.file) || !O.contains(item.file, row.file.value)) return yield* busy()
      const cleared = Prepared.make(Struct.assign(row, { file: O.none<string>(), sharingTold: false }))
      yield* keep(cleared)
      return cleared
    })
  })

// Another tab may have let the copy go between the read of the draft and the read of the index.
const nothingKept = Effect.fnUntraced(function* (input: {
  readonly owner: Pick<Owner, "send">
  readonly existing: O.Option<Draft>
}): Effect.fn.Return<O.Option<Draft>, OfflineRefusal> {
  if (O.isNone(input.existing)) return O.none()
  const { draft } = yield* input.owner.send(operation(Command.cases.Read.make({})))
  return O.isSome(draft) ? yield* storage() : O.none()
})

// A page may have stopped after the draft went and before its file did.
const withoutLeft = ({ authorized, existing }: { readonly authorized: Access; readonly existing: O.Option<Draft> }) => {
  const { row } = authorized
  const { enrollment: expected, file, leaving } = row
  return file.pipe(
    O.filter(() => leaving && O.isNone(existing)),
    O.match({ onNone: () => Effect.succeed(row), onSome: (draftId) => forgetCopy({ expected, draftId }) })
  )
}

const selectFile = Effect.fnUntraced(function* ({
  file,
  existing,
  authorized,
  expected
}: {
  readonly file: O.Option<File>
  readonly existing: O.Option<Draft>
  readonly authorized: Access
  readonly expected: Enrollment
}): Effect.fn.Return<Prepared, OfflineRefusal | FileProblem> {
  const row = yield* withoutLeft({ authorized, existing })
  if (O.isNone(file)) return row
  if (O.isSome(existing)) return yield* busy()
  yield* checkSample(file.value)
  return yield* keepFile({ expected, file: file.value, sharing: authorized.sharing })
})

const stageIncomplete = Effect.fnUntraced(function* ({
  row,
  id,
  saved,
  editable,
  owner,
  progress,
  expected
}: {
  readonly row: Prepared
  readonly id: string
  readonly saved: O.Option<File>
  readonly editable: boolean
  readonly owner: Pick<Owner, "send">
  readonly progress: (rows: number) => void
  readonly expected: Enrollment
}): Effect.fn.Return<O.Option<Draft>, OfflineRefusal | FileProblem> {
  if (O.isSome(row.revision)) return yield* storage()
  if (!editable) return O.none()
  if (O.isNone(saved)) {
    yield* forgetMissing(row)
    return O.none()
  }
  const pieces = yield* readLocalCsv({
    file: saved.value,
    key: SecureRandom.uuidV4Unsafe(),
    onProgress: (value) => progress(value.rowsRead)
  }).pipe(Effect.mapError(storage))
  const source = yield* Source.makeEffect({ id, start: pieces.start, chunks: pieces.chunks }).pipe(
    Effect.mapError(storage)
  )
  const staged = yield* owner.send(operation(Command.cases.Stage.make({ source })))
  if (O.isNone(staged.draft)) return yield* storage()
  yield* record({ expected, draft: staged.draft.value, sharing: staged.sharing })
  return staged.draft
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
  readonly progress: (rows: number) => void
}): Effect.fn.Return<O.Option<Draft>, OfflineRefusal | FileProblem> {
  const { access, owner, file, progress } = input
  const expected = access.row.enrollment
  const { draft: existing, sharing } = yield* owner.send(operation(Command.cases.Read.make({})))
  const authorized = yield* authorize({ expected: O.some(expected), write: O.isSome(file) })
  const row = yield* selectFile({ file, existing, authorized, expected })
  if (O.isNone(row.file)) return yield* nothingKept({ owner, existing })
  const id = row.file.value
  const saved = yield* loadFile(fileScope({ row, file: id })).pipe(Effect.mapError(storage))
  // A cold restart can find a Blob whose staging transaction never committed. Validate it before resuming.
  if (O.isSome(saved)) yield* checkSample(saved.value).pipe(Effect.mapError(storage))
  if (O.isSome(existing)) {
    if (O.isNone(saved) || saved.value.name !== existing.value.source.start.head.fileName) return yield* storage()
    yield* record({ expected, draft: existing.value, sharing })
    return existing
  }
  return yield* stageIncomplete({ row, id, saved, editable: authorized.editable, owner, progress, expected })
})
