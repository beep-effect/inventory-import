/**
 * Save a Catalog CSV once its receipt has been recorded.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { WordsShape } from "@beep/locale/Words"

import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { toastCause } from "@inventory/client/Toast.browser"
import { saveCsv } from "@inventory/ui/SaveFile.browser"

import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { askImportAgain } from "../Import/Imports.atoms.ts"
import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"

/**
 * Save the CSV returned by a receipt request and show a toast if it fails. Refused because the import has moved since
 * the screen read it, the import is read again, so the next press is made on what is there now.
 *
 * @category combinators
 */
export const saveCsvAfter =
  ({
    id,
    registry,
    fileName,
    reader
  }: {
    readonly id: ImportId
    readonly registry: AtomRegistry.AtomRegistry
    readonly fileName: string
    readonly reader: WordsShape
  }) =>
  <E, R>(issued: Effect.Effect<string, E, R>): Effect.Effect<void, never, R> =>
    issued.pipe(
      Effect.flatMap((csv) => Effect.sync(() => saveCsv(fileName, csv))),
      Effect.tapError((error) =>
        DraftMoved.is(error) ? Effect.sync(() => askImportAgain({ registry, id })) : Effect.void
      ),
      Effect.catchCause((cause) =>
        Effect.sync(() =>
          toastCause(cause, {
            lead: O.some(reader.say(ReviewScreen.cases.DownloadFailed.make({}), reviewScreen)),
            reader,
            refusal: importRefusalFor(reader)
          })
        )
      )
    )
