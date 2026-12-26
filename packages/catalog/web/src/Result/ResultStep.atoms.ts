/**
 * The chosen result view, its rows and its CSV download.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DownloadRequest } from "@inventory/catalog-contract/Import/Press.payload"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { answerOf } from "@inventory/client/Api.atoms"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"

import { catalogApi, catalogModel } from "../Catalog.runtime.ts"
import { saveCsvAfter } from "../Catalog/Download.runtime.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { askedWhenRefused } from "../Import/ReaderRefused.runtime.ts"
import { shownResultOf } from "./ResultRead.atoms.ts"
import { filterOf, shownRows, takeBackAvailability } from "./ResultStep.rules.ts"
import type { ResultFilter } from "./values/ResultFilter.value.ts"

/**
 * The view the person chose on one import's result; none until they choose, and the step opens on its own.
 *
 * @category constructors
 */
export const chosenFilterOf = perKey((_id: ImportId) => Atom.make<O.Option<ResultFilter>>(O.none()))

/**
 * The idle read for a Result that offers no Take back action.
 *
 * @category constants
 */
export const noTakeBack = Atom.make("Checking" as const)

const importStatus = catalogModel.watched((client, id: ImportId) =>
  client.ImportStatus.watch(id).pipe(askedWhenRefused)
)

/**
 * One import's history as the model holds it, oldest first, read again each time an entry is appended.
 *
 * **Details**
 *
 * The stream's watch pushes its latest entry when one is appended; every push lists the import's entries again, so a
 * take-back's line arrives on an open Result step without asking. The entries are the stream's own: a line for each
 * confirm and take-back, and the two presses between them, which `historyLines` passes over.
 *
 * @category constructors
 */
export const importHistoryOf = catalogModel.watched((client, id: ImportId) =>
  client.ImportHistory.watch(id).pipe(
    Stream.mapEffect(() => client.ImportHistory.list(id)),
    Stream.map((page) => A.map(page.entries, (entry) => entry.event)),
    askedWhenRefused
  )
)

const statusOnFocus = perKey((id: ImportId) => Atom.refreshOnWindowFocus(importStatus(id)))

const takeBackReadOf = perKey((id: ImportId) =>
  Atom.readable((get): ReturnType<typeof takeBackAvailability> => {
    const read = get(importViewOf(id))
    if (!AsyncResult.isSuccess(read) || read.waiting) return "Checking"
    const view = read.value
    return takeBackAvailability({ view, status: view.legacyReview ? AsyncResult.initial() : get(statusOnFocus(id)) })
  })
)

/**
 * Follow the model while Take back is offered. If the model and Result read different changes, ask
 * for the Result again until its press catches up. A refresh in flight cancels the timer.
 *
 * @category constructors
 */
export const takeBackAvailabilityOf = perKey((id: ImportId) => {
  const read = takeBackReadOf(id)
  const refresh = apiRuntime.atom((get) =>
    get(read) === "Refresh"
      ? Effect.sleep("1 second").pipe(Effect.andThen(Effect.sync(() => get.registry.refresh(importViewOf(id)))))
      : Effect.void
  )
  return Atom.readable((get) => {
    get.mount(refresh)
    return get(read)
  })
})

/**
 * Refresh the live state after a command refusal, so a retry uses a fresh model snapshot.
 *
 * @category programs
 */
export const refreshTakeBackStatus = Atom.fnSync((id: ImportId, get) => get.refresh(importStatus(id)))

/**
 * Saves the CSV the server issued and recorded for this result, at the change and revision the screen shows.
 *
 * @category programs
 */
export const saveNotImported = apiRuntime.fn<ImportView>()((view, get) => {
  const payload = DownloadRequest.make({
    commandId: SecureRandom.uuidV4Unsafe(),
    change: view.change,
    revision: view.revision
  })
  return catalogApi
    .send((api) => api.imports.download({ params: { id: view.id }, payload }))
    .pipe(
      saveCsvAfter({
        id: view.id,
        registry: get.registry,
        fileName: `not-imported-${Str.replace(/\.[^.]+$/, "")(view.fileName)}.csv`,
        reader: get(readerWording)
      })
    )
})

/**
 * One import as the server last answered it, not the read itself: the read is a new object when it starts asking
 * again and another when it has answered (every return to the tab asks again), and the rows would be filtered, and
 * the table worked out, for each. From the answer they are worked out once per answer.
 */
const viewAnswerOf = perKey((id: ImportId) => answerOf(importViewOf(id)))

/**
 * The rows the view on screen shows, of the result the step draws (`shownResultOf`, the read its counts come from): the
 * same rows while the result and the view are the same, so the table keeps its state.
 *
 * @category constructors
 */
export const shownRowsOf = perKey((id: ImportId) =>
  Atom.readable((get): ImportResult["rows"] =>
    O.all({ view: get(viewAnswerOf(id)), result: get(shownResultOf(id)) }).pipe(
      O.match({
        onNone: A.empty,
        onSome: ({ view, result }) => {
          const filter = filterOf({ view, result, chosen: get(chosenFilterOf(id)) })
          return shownRows({ result, filter })
        }
      })
    )
  )
)
