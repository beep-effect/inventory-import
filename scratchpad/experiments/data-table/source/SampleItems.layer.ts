import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import {
  ReviewedRow,
  firstDecisions,
  noHistory,
  review,
  ruleFixes
} from "@inventory/catalog-domain/Review/Review.rules"
import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"

import clean from "../../../../apps/inventory/public/samples/items_clean.csv?raw"
import messy from "../../../../apps/inventory/public/samples/items_messy.csv?raw"
import { SampleItems } from "./SampleItems.service.ts"

const readyItems = Effect.fn("SampleItems.readyItems")(function* (file: File, idPrefix: string) {
  const read = yield* readSpreadsheet({ file, sheet: O.none(), onProgress: () => {} })
  const table = stageTable({ table: read })
  const input = { ...noHistory, table, choices: [] }
  const decisions = firstDecisions({ ...input, mode: ruleFixes })
  const reviewed = review({
    ...input,
    formatters: englishReviewFormatters,
    decisions,
    storedItems: []
  })

  return yield* Effect.forEach(
    A.filter(reviewed.rows, ReviewedRow.guards.Ready),
    ({ item, rowNumber }) =>
      S.encodeEffect(ItemFields)(item.value).pipe(
        Effect.flatMap((fields) =>
          S.decodeEffect(StoredItem)({
            ...fields,
            id: `${idPrefix}-0000-4000-8000-${Str.padStart(`${rowNumber}`, 12, "0")}`,
            createdAt: "2026-01-01T00:00:00.000Z",
            createdBy: "Sample import",
            revision: 1
          })
        )
      ),
    { concurrency: 1 }
  )
})

/** Reads the app's two public CSVs through the import reader and review. */
export const loadSampleItems = Effect.fn("SampleItems.load")(function* () {
  return yield* Effect.all(
    {
      Messy: readyItems(new File([messy], "items_messy.csv"), "00000001"),
      Clean: readyItems(new File([clean], "items_clean.csv"), "00000002")
    },
    { concurrency: 2 }
  )
})

/** Holds both samples for the lifetime of the scratch model. */
export const sampleItemsLayer = Layer.effect(SampleItems, loadSampleItems())
