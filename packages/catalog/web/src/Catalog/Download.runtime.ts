/**
 * Save a Catalog CSV once its receipt has been recorded.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import { toastCause } from "@inventory/client/Toast.browser"
import { saveCsv } from "@inventory/ui/SaveFile.browser"

import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"

/**
 * Save the CSV returned by a receipt request and show a toast if it fails.
 *
 * @category combinators
 */
export const saveCsvAfter =
  ({ fileName, reader }: { readonly fileName: string; readonly reader: WordsShape }) =>
  <E, R>(issued: Effect.Effect<string, E, R>): Effect.Effect<void, never, R> =>
    issued.pipe(
      Effect.flatMap((csv) => Effect.sync(() => saveCsv(fileName, csv))),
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
