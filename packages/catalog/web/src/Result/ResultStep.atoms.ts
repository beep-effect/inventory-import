/**
 * The chosen result view, its rows and its CSV download.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey.runtime"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DownloadRequest } from "@inventory/catalog-contract/Import/Press.payload"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { answerOf } from "@inventory/client/Api.atoms"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { toastCause } from "@inventory/client/Toast.browser"
import { saveCsv } from "@inventory/ui/SaveFile.browser"

import { catalogApi } from "../Catalog.runtime.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { filterOf, shownRows } from "./ResultStep.rules.ts"
import type { ResultFilter } from "./values/ResultFilter.value.ts"

/** The view the person chose on one import's result; none until they choose, and the step opens on its own. */
export const chosenFilterOf = perKey((_id: ImportId) => Atom.make<O.Option<ResultFilter>>(O.none()))

/** Saves the CSV the server issued and recorded for this result revision. */
export const saveNotImported = apiRuntime.fn<ImportView>()((view) => {
  const payload = DownloadRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), revision: view.revision })
  return catalogApi
    .ask((api) => api.imports.download({ params: { id: view.id }, payload }))
    .pipe(
      Effect.tap((csv) =>
        Effect.sync(() => saveCsv(`not-imported-${Str.replace(/\.[^.]+$/, "")(view.fileName)}.csv`, csv))
      ),
      Effect.catchCause((cause) => Effect.sync(() => toastCause(cause, { lead: O.some("The file was not saved.") })))
    )
})

/**
 * One import as the server last answered it, not the read itself: the read is a new object when it starts asking
 * again and another when it has answered (every return to the tab asks again), and the rows would be filtered, and
 * the table worked out, for each. From the answer they are worked out once per answer.
 */
const viewAnswerOf = perKey((id: ImportId) => answerOf(importViewOf(id)))

/** The rows the view on screen shows: the same rows while the result and the view are the same, so the table keeps its state. */
export const shownRowsOf = perKey((id: ImportId) =>
  Atom.readable((get): ImportResult["rows"] =>
    O.match(
      O.flatMap(get(viewAnswerOf(id)), (view) => O.map(view.result, (result) => ({ view, result }))),
      {
        onNone: A.empty,
        onSome: ({ view, result }) => {
          const filter = filterOf({ view, result, chosen: get(chosenFilterOf(id)) })
          return shownRows({ result, filter })
        }
      }
    )
  )
)
