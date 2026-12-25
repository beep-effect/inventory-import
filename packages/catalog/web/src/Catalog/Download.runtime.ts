/**
 * Save a Catalog CSV once its receipt has been recorded.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import { DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import { reviewFailures } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import type { RefusalWords } from "@inventory/client/SayError.runtime"
import { toastCause } from "@inventory/client/Toast.browser"
import { saveCsv } from "@inventory/ui/SaveFile.browser"

import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"

/**
 * The words of a download the server refused: the import's own refusals, and one made while its items are still being
 * written, which says when to try again.
 */
const downloadRefusalFor =
  (reader: WordsShape) =>
  (error: unknown): O.Option<RefusalWords> =>
    O.orElse(importRefusalFor(reader)(error), () =>
      O.map(O.liftPredicate(error, DraftBusy.is), ({ detail }) => ({
        title: reader.say(ReviewScreen.cases.ImportRefused.make({}), reviewScreen),
        sentence: reader.say(detail, reviewFailures)
      }))
    )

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
            refusal: downloadRefusalFor(reader)
          })
        )
      )
    )
