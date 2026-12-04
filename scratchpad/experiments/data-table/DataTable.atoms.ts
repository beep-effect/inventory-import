/** The sample selection, the rows read from the hosted scratch query, the table's query and the rows it leaves. */
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as Atom from "effect/reactivity/Atom"

import { intlLocaleOf } from "@beep/locale/LocaleTag"

import { readerLanguage } from "@inventory/client/Reader.atoms"

import { itemsMetadata, itemsSearch } from "./DataTable.data.ts"
import { ItemsMetadataRefused, ItemsSource } from "./source/ItemsSource.service.ts"
import { ScratchItemsApi, scratchItemsLayer } from "./source/ScratchItems.layer.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"
import { TableQuery } from "./table/TableQuery.ts"
import { TableSource } from "./table/TableSource.ts"

/** The sample the screen reads, initially the messy file. */
export const selectedSample = Atom.make<ItemSample>(ItemSample.Enum.Messy)

const runtime = Atom.runtime(scratchItemsLayer)

/** Collect every query page so the row count covers the selected file. */
export const sampleRows = runtime.atom((get) => {
  const sample = get(selectedSample)
  return ScratchItemsApi.clientInProcess.pipe(
    Effect.flatMap((client) => Stream.runCollect(client.ScratchItems.entries({ sample })))
  )
})

/** What the person asked of the table: the one source of the chips, the sort marks, the search box and the count. */
export const tableQuery = Atom.make(TableQuery.empty)

/** The person's language as an Intl locale: text sorts and matches in it. "en" on the scratch page. */
export const readerLocale = Atom.map(readerLanguage, intlLocaleOf)

/**
 * The rows the table shows: the selected sample's rows through the items source, under the table's query. A refused
 * query fails with `QueryRefused`. The held source is provided here; the rows are read through the tag only.
 */
export const shownRows = runtime.atom(
  Effect.fnUntraced(function* (get) {
    const rows = yield* get.result(sampleRows)
    const query = get(tableQuery)
    const locale = get(readerLocale)
    const metadata = yield* Effect.fromResult(
      Result.mapError(itemsMetadata, (fields) => ItemsMetadataRefused.make({ fields }))
    )
    return yield* ItemsSource.use((source) => source.rows(query)).pipe(
      Effect.provideService(ItemsSource, ItemsSource.of(TableSource.held(rows, metadata, { locale, search: itemsSearch })))
    )
  })
)
