/**
 * Reopen pressed while the catalog's model is still taking the import's items back: the endpoint answers `DraftBusy`
 * with words that name what is still running and the one thing to do.
 * decision: 2026-11-30-reopen-during-a-take-back-says-it-is-still-being-taken-back
 * Over the in-memory twins, with an
 * `ImportCommands` whose reopen is refused `StillBeingTakenBack`, as the model refuses it until the walk is recorded.
 * The one thing not to break: the refusal writes nothing, and its words are those words, not "Try again in a moment.".
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { StillBeingTakenBack } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, confirmPress, fiveLines, marcus, stage, tableOf, takeBackPress } from "./support.ts"

/** The catalog's model while it still walks the take-back: every send goes through, a reopen is refused. */
const press: ImportCommandsShape["press"] = () => Effect.succeedNone
const confirm: ImportCommandsShape["confirm"] = () => Effect.succeed(LineKept.Enum.ByTheModel)
const takeBack: ImportCommandsShape["takeBack"] = () => Effect.void
// Still walking: the take-back is not held finished, so a reopen has nothing to finish first.
const heldTakenBack: ImportCommandsShape["heldTakenBack"] = () => Effect.succeed(false)
const reopen: ImportCommandsShape["reopen"] = () => Effect.fail(StillBeingTakenBack.make({}))
const remove: ImportCommandsShape["remove"] = () => Effect.void
const recordSuggestion: ImportCommandsShape["recordSuggestion"] = () => Effect.void
const stillWalking = ImportCommands.of({ press, confirm, takeBack, heldTakenBack, reopen, remove, recordSuggestion })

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
        | AcceptsTakenBack
        | DraftMoved
        | ImportView
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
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
  })
})
