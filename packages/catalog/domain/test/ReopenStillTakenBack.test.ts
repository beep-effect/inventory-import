/**
 * Reopen pressed while the catalog's model is still taking the import's items back: the endpoint answers `DraftBusy`
 * with words that name what is still running and the one thing to do.
 * decision: 2026-11-30-reopen-during-a-take-back-says-it-is-still-being-taken-back
 * Over the in-memory twins, with an
 * `ImportCommands` whose reopen is refused `StillBeingTakenBack`, as the model refuses it until the walk is recorded.
 * The one thing not to break: the refusal writes nothing, and its words are those words, not "Try again in a moment.".
 * The other way about, a take-back is refused while the model still writes a confirm pressed after a reopen: the stored
 * rows hold only the confirm before it, whose result is not said as this one's and whose items stay.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AlreadyImported,
  DraftMoved,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import { StillBeingTakenBack } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogOverTwin } from "./modelOverTwin.ts"
import { as, confirmPress, fiveLines, marcus, stage, storedOfActor, tableOf, takeBackPress } from "./support.ts"

/** The endpoints over the twin's model, with `answers` in place of its own. */
const endpointsWith = Effect.fnUntraced(function* (
  answers: Partial<ImportCommandsShape>
): Effect.fn.Return<Effect.Success<typeof importsEndpoints>, never, Effect.Services<typeof importsEndpoints>> {
  const model = yield* ImportCommands
  return yield* importsEndpoints.pipe(
    Effect.provideService(ImportCommands, ImportCommands.of({ ...model, ...answers }))
  )
})

const App = Layer.mergeAll(catalogOverTwin, SecureRandom.layerWebCrypto)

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
        | DraftMoved
        | ImportView
        | Cause.NoSuchElementError
        | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | ModelAllowance
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "walking.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(marcus))
        yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
        const takenBack = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        const walking = yield* endpointsWith({ reopen: () => Effect.fail(StillBeingTakenBack.make({})) })
        const refused = yield* Effect.flip(walking.reopen({ params }).pipe(as(marcus)))
        assertTrue(DraftBusy.is(refused))
        expect(refused.reason).toBe("This import is still being taken back. Reopen it once that finishes.")
        const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([after.status, after.revision]).toEqual([takenBack.status, takenBack.revision])
        expect(after.status).not.toBe("open")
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
        | DraftMoved
        | ImportView
        | Cause.NoSuchElementError
        | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | ModelAllowance
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "again.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const confirmed = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(marcus))
        const reopened = yield* imports.reopen({ params }).pipe(as(marcus))
        // The first confirm's items stay stored under the reopened import, whose own result says none of them.
        const first = yield* Effect.fromOption(confirmed.result)
        const created = A.map(A.filter(first.rows, RowOutcome.guards.Created), (row) => row.sku)
        expect(created).toEqual(["AAA-0001", "AAA-0002", "AAA-0003"])
        const storedBefore = yield* storedOfActor().pipe(as(marcus))
        expect(A.filter(storedBefore, (item) => A.contains(created, item.sku))).toHaveLength(3)
        const writing = yield* endpointsWith({
          heldConfirm: () => Effect.succeed(ConfirmHeld.cases.Writing.make({}))
        })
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
