/**
 * The facts behind a refusal or an outcome discovered while writing an import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"

import { $I } from "../internal/identity.ts"
import { fieldLabels, fields } from "../values/Field.value.ts"
import { englishWords } from "./RowReason.catalog.ts"
import { ReviewFailure } from "./values/ReviewFailure.value.ts"

const Detail = S.TaggedUnion({
  More: { count: S.Natural },
  Columns: { first: S.String, last: S.String },
  Column: {}
}).pipe(
  $I.annotate("Detail", { description: "The columns or the number of remaining failures named in a review message." })
)
const details = {
  cases: Detail,
  en: {
    More: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{ and 1 other}}\n* {{ and {$count} others}}",
    Columns: "{$first} and {$last}",
    Column: "A column"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof Detail>

/** The English for a refused review action or a write outcome. */
export const reviewFailures = {
  cases: ReviewFailure,
  en: {
    MissingImport: "No import with that id in your organization.",
    MissingColumn: "{$fileName} has no column at that position.",
    AlreadyImported: "{$fileName} was already imported. Nothing was written a second time.",
    MissingUpload:
      "This upload is no longer on the server: it was cancelled or left unfinished. Choose the file again.",
    MovedDownload: "Open the current result and download its rows again.",
    MovedConfirm:
      "Someone else changed this import while you were reviewing it. Nothing was imported: look at what changed, then confirm again.",
    Ahead:
      "This request names a version of the import the server has not reached. Nothing was saved: read the import again.",
    BusyDraft:
      "This import kept being changed (in another tab or by someone else) while your request was worked out, so nothing was written. Try again in a moment.",
    BusyItems:
      "Items this would change kept being changed elsewhere (by another import, on the Items page or by a take-back), or suggestions kept arriving for this import, while your request was worked out, so nothing was written. The import itself did not change. Try again in a moment.",
    BusyBoth:
      "This import, or items it would change, kept being changed (in another tab, by someone else, by another import or on the Items page) while your request was worked out, so nothing was written. Try again in a moment.",
    Retry: "Try again in a moment.",
    StillWriting:
      "The items of {$fileName} are still being written, so nothing was taken back. Take it back again in a moment.",
    StillTakingBack: "This import is still being taken back. Reopen it once that finishes.",
    MovedTakeBack:
      "{$fileName} changed since your screen read it, so nothing was taken back. Look at it again, then take it back.",
    MovedRemove:
      "{$fileName} changed since your screen read it, so nothing was removed. Look at it again, then remove it.",
    KeptOpen: "{$fileName} has items in the system, so it stays with them. Nothing was removed.",
    KeptConfirmed: "{$fileName} was confirmed, so it stays with the items and results it wrote. Nothing was removed.",
    ChangedItem:
      "{$sku} ({$name}) changed since this review, so nothing was changed. Look at it again before you confirm.",
    ChangedCompared:
      "An item this import would replace, or one it compares with, changed since this review, so nothing was changed. Look again at {$sku} ({$name}){$others} before you confirm.",
    ChangedReplacement:
      "An item this import would replace changed since this review, so nothing was changed. Look again at {$sku} ({$name}){$others} before you confirm.",
    AsWritten: "{$text}",
    AlreadyStoredAtWrite: "This SKU is already there. It is skipped, not changed.",
    ChangedAfterConfirm: "{$sku} changed after you confirmed",
    KeptChangedSince: "{$sku} had changed since, so it was kept",
    OneFieldOneRow:
      "{$named} was matched again after you decided {$rows} row that rests on it. Nothing was imported: look at the row it changed, then confirm again.",
    OneFieldSeveralRows:
      "{$named} was matched again after you decided {$rows} rows that rest on it. Nothing was imported: look at the rows it changed, then confirm again.",
    SeveralFieldsOneRow:
      "{$named} were matched again after you decided {$rows} row that rests on them. Nothing was imported: look at the row they changed, then confirm again.",
    SeveralFieldsSeveralRows:
      "{$named} were matched again after you decided {$rows} rows that rest on them. Nothing was imported: look at the rows they changed, then confirm again."
  },
  es: {},
  "es-MX": {},
  parameters: {
    rows: ({ value }) => String(value),
    others: ({ value, say }) => (value === 0 ? "" : say(Detail.cases.More.make({ count: value }), details)),
    named: ({ value, say }) =>
      A.matchRight(
        A.map(
          A.filter(fields, (field) => A.contains(value, field)),
          (field) => fieldLabels[field]
        ),
        {
          onEmpty: () => say(Detail.cases.Column.make({}), details),
          onNonEmpty: (init, last) =>
            A.isReadonlyArrayEmpty(init)
              ? last
              : say(Detail.cases.Columns.make({ first: A.join(init, ", "), last }), details)
        }
      )
  }
} satisfies Book<typeof ReviewFailure>
/** The failure said on the English review and at a legacy storage boundary. */
export const englishFailure = englishWords.say(reviewFailures)

/** The catalogs used when rendering this case and its nested parameters. */
export const reviewFailureBooks = { reviewFailures, details }
