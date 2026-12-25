/**
 * Reopen pressed while the catalog's model is still taking the import's items back: the endpoint answers `DraftBusy`
 * with words that name what is still running and the one thing to do.
 * decision: 2026-11-30-reopen-during-a-take-back-says-it-is-still-being-taken-back
 * Over the in-memory twins, with an
 * `ImportCommands` whose reopen is refused `StillBeingTakenBack`, as the model refuses it until the walk is recorded.
 * The one thing not to break: the refusal writes nothing, and its words are those words, not "Try again in a moment.".
 * The same refusal holds while the model's view of the import still walks a take-back that D1 has not written (one
 * cut off between the model and D1), even where the model itself would take the reopen: nothing acts on a take-back
 * that is not finished.
 * The other way about, a take-back is refused while the model still writes a confirm pressed after a reopen: today's
 * tables hold only the confirm before it, whose result is not said as this one's and whose items stay.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import { StillBeingTakenBack } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { TakeBackHeld } from "@inventory/catalog-domain/Import/values/TakeBackHeld.value"
import { nothingTakenBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, confirmPress, fiveLines, marcus, stage, storedOfActor, tableOf, takeBackPress } from "./support.ts"

/** The catalog's model while it still walks the take-back: every send goes through, a reopen is refused. */
const press: ImportCommandsShape["press"] = () => Effect.succeedNone
const confirm: ImportCommandsShape["confirm"] = () => Effect.succeed(LineKept.Enum.ByTheModel)
const takeBack: ImportCommandsShape["takeBack"] = () => Effect.void
const takeBackSeeded: ImportCommandsShape["takeBackSeeded"] = () => Effect.succeed(nothingTakenBack)
// Still walking, with D1's take-back written by the twins: a reopen has nothing to finish first.
const heldTakenBack: ImportCommandsShape["heldTakenBack"] = () => Effect.succeed(TakeBackHeld.Enum.NotHeld)
// Every confirm here is written by the request that pressed it.
const heldConfirm: ImportCommandsShape["heldConfirm"] = () => Effect.succeed(ConfirmHeld.cases.NotHeld.make({}))
const reopen: ImportCommandsShape["reopen"] = () => Effect.fail(StillBeingTakenBack.make({}))
const remove: ImportCommandsShape["remove"] = () => Effect.void
const stillWalking = ImportCommands.of({
  press,
  confirm,
  takeBack,
  takeBackSeeded,
  heldTakenBack,
  heldConfirm,
  reopen,
  remove
})

/**
 * The model after a take-back cut off between its write and D1's, its view a step behind its own walk: the view reads
 * the walk not recorded, the model itself takes a reopen. A reopen it is sent is counted.
 */
const heldWalking: ImportCommandsShape["heldTakenBack"] = () => Effect.succeed(TakeBackHeld.Enum.Walking)
const viewBehind = (reopens: Ref.Ref<number>) => {
  const counted: ImportCommandsShape["reopen"] = () => Ref.update(reopens, Num.increment)
  return ImportCommands.of({
    press,
    confirm,
    takeBack,
    takeBackSeeded,
    heldTakenBack: heldWalking,
    heldConfirm,
    reopen: counted,
    remove
  })
}

/** The model while it still writes a confirm it took, whose request ended before today's tables were written. */
const beingWritten: ImportCommandsShape["heldConfirm"] = () => Effect.succeed(ConfirmHeld.cases.Writing.make({}))
const stillWriting = ImportCommands.of({
  press,
  confirm,
  takeBack,
  takeBackSeeded,
  heldTakenBack,
  heldConfirm: beingWritten,
  reopen,
  remove
})

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)

describe("Reopen while the import is still being taken back", () => {
  layer(App, { buildPerTest: true })("over the twins", (it) => {
    it.effect(
      "is refused DraftBusy saying the import is still being taken back, and the import stays as it was",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | DecisionsInConfirm
        | AcceptsTakenBack
        | DraftMoved
        | ImportView
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "walking.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(
              { ...confirmPress(), set: {}, clear: [], revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
        const takenBack = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        const walking = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, stillWalking))
        const refused = yield* Effect.flip(walking.reopen({ params }).pipe(as(marcus)))
        assertTrue(DraftBusy.is(refused))
        expect(refused.reason).toBe("This import is still being taken back. Reopen it once that finishes.")
        const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([after.status, after.revision]).toEqual([takenBack.status, takenBack.revision])
        expect(after.status).not.toBe("open")
      })
    )

    it.effect(
      "is refused the same way while the model's view still walks a take-back D1 has not written, and nothing is sent",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | DecisionsInConfirm
        | AcceptsTakenBack
        | DraftMoved
        | ImportView
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "cut-off.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const imported = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(
              { ...confirmPress(), set: {}, clear: [], revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        const reopens = yield* Ref.make(0)
        const behind = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, viewBehind(reopens)))
        const refused = yield* Effect.flip(behind.reopen({ params }).pipe(as(marcus)))
        assertTrue(DraftBusy.is(refused))
        expect(refused.reason).toBe("This import is still being taken back. Reopen it once that finishes.")
        const sent = yield* Ref.get(reopens)
        expect(sent).toBe(0)
        const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([after.status, after.revision]).toEqual([imported.status, imported.revision])
      })
    )

    it.effect(
      "a reopened import confirmed again shows no result and takes nothing back while that confirm is being written",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | DecisionsInConfirm
        | AcceptsTakenBack
        | DraftMoved
        | ImportView
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "again.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const confirmed = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(
              { ...confirmPress(), set: {}, clear: [], revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        const reopened = yield* imports.reopen({ params }).pipe(as(marcus))
        // The first confirm's items stay stored under the reopened import, whose own result says none of them.
        const first = yield* Effect.fromOption(confirmed.result)
        const created = A.map(A.filter(first.rows, RowOutcome.guards.Created), (row) => row.sku)
        expect(created).toEqual(["AAA-0001", "AAA-0002", "AAA-0003"])
        const storedBefore = yield* storedOfActor().pipe(as(marcus))
        expect(A.filter(storedBefore, (item) => A.contains(created, item.sku))).toHaveLength(3)
        const writing = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, stillWriting))
        const read = yield* writing.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([read.status, O.isNone(read.result)]).toEqual(["Imported", true])
        const refused = yield* Effect.flip(writing.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus)))
        assertTrue(DraftBusy.is(refused))
        expect(refused.reason).toBe(
          "The items of again.csv are still being written, so nothing was taken back. Take it back again in a moment."
        )
        const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([after.status, after.revision]).toEqual(["Open", reopened.revision])
        const storedAfter = yield* storedOfActor().pipe(as(marcus))
        expect(storedAfter).toEqual(storedBefore)
      })
    )
  })
})
