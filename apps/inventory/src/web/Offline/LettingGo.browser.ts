/**
 * Lets this device's copy of a shared draft go, in steps that a closed tab may stop anywhere.
 *
 * **Details**
 *
 * The draft, its file and the browser's index lie in three stores. A mark in the index comes first, then the draft goes,
 * then the file, and the index forgets both last. A page that finds the mark and no draft does the rest.
 *
 * The mark is for the revision the index names. Another tab may still save a press after it: the draft then stays, and
 * recording that press takes the mark away.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { Draft, Enrollment } from "@inventory/catalog-local/Draft"
import { SharingCommand } from "@inventory/catalog-local/Draft"
import { eraseSignedOutFile } from "@inventory/review/SavedProgress/SavedFile.browser"

import { fileScope } from "./Cleanup.browser.ts"
import { updateRow } from "./Index.browser.ts"
import type { Owner } from "./Owner.browser.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

const storage = OfflineRefusal.because("Storage")

/** Whether the stored Result was read on this device, of an import that is still there. */
const wasRead = ({ resultShown, row }: { readonly resultShown: boolean; readonly row: Prepared }): boolean =>
  !O.exists(row.handover, ({ removed }) => removed) &&
  (resultShown || (row.pending === 0 && O.exists(row.handover, ({ resultRead }) => resultRead)))

/** Whether the draft may still go, judged and marked while no other tab can write. */
const mark = (input: {
  readonly expected: Enrollment
  readonly draft: Draft
  readonly resultShown: boolean
}): Effect.Effect<boolean, OfflineRefusal> =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<boolean, OfflineRefusal> {
      const { draft, resultShown } = input
      const isSame = O.contains(row.file, draft.source.id) && O.contains(row.revision, draft.revision)
      if (!isSame || row.pressing || !wasRead({ resultShown, row })) return false
      yield* keep(Prepared.make(Struct.assign(row, { leaving: true })))
      return true
    })
  })

/**
 * Deletes the file of a draft that is gone and forgets both, so that another file can be chosen. It may run again after
 * a stop between the two.
 *
 * @category programs
 */
export const forgetCopy = (input: {
  readonly expected: Enrollment
  readonly draftId: string
}): Effect.Effect<Prepared, OfflineRefusal> =>
  updateRow({
    expected: input.expected,
    run: Effect.fnUntraced(function* ({ row, keep }): Effect.fn.Return<Prepared, OfflineRefusal> {
      const { draftId } = input
      if (!O.contains(row.file, draftId)) return row
      yield* eraseSignedOutFile(fileScope({ row, file: draftId })).pipe(Effect.mapError(storage))
      const next = Prepared.make(
        Struct.assign(row, {
          file: O.none<string>(),
          fileName: O.none<string>(),
          sharingTold: false,
          promiseLost: false,
          gaveWay: O.none<string>(),
          revision: O.none<number>(),
          sharedFile: O.none<string>(),
          handover: O.none(),
          pending: 0,
          pressing: false,
          leaving: false
        })
      )
      yield* keep(next)
      return next
    })
  })

/**
 * Lets the copy go once the import is confirmed and its stored Result was read on this device. False where it stays: a
 * choice still waits for its answer, or another tab changed the draft.
 *
 * @category programs
 */
export const letGo = Effect.fn("Offline.letGo")(function* (input: {
  readonly expected: Enrollment
  readonly owner: Pick<Owner, "share">
  readonly draft: Draft
  /** Whether this page showed the stored Result with every choice it lacks. */
  readonly resultShown: boolean
}): Effect.fn.Return<boolean, OfflineRefusal> {
  const { draft, expected, owner } = input
  const draftId = draft.source.id
  if (!(yield* mark(input))) return false
  const left = yield* owner.share(SharingCommand.cases.LetGo.make({ id: draftId, revision: draft.revision }))
  if (O.isSome(left.draft)) return false
  yield* forgetCopy({ expected, draftId })
  return true
})
