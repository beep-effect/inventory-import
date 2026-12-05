/**
 * The sample selection, the rows read from the hosted scratch query, the table's query, the rows it leaves, the quick
 * facets' counts and the totals row's summary.
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Atom from "effect/reactivity/Atom"

import { intlLocaleOf } from "@beep/locale/LocaleTag"

import { readerLanguage } from "@inventory/client/Reader.atoms"

import {
  itemsBoundedFacets,
  itemsDefaultOrder,
  itemsListedFacets,
  itemsMetadata,
  itemsQuickFacets,
  itemsSearch,
  itemsTable,
  itemsWords
} from "./DataTable.data.tsx"
import { itemsDerived } from "./ItemsDerived.data.ts"
import { ItemsMetadataRefused, ItemsSource } from "./source/ItemsSource.service.ts"
import { ScratchItemsApi, scratchItemsLayer } from "./source/ScratchItems.layer.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"
import { FacetRequest } from "./table/Facet.ts"
import { TableKeep } from "./table/TableAddress.ts"
import { withOrderShown } from "./table/QueryEdit.rules.ts"
import { keptQuery } from "./table/TableKeep.atoms.ts"
import { TableSource } from "./table/TableSource.ts"
import type { TableView } from "./table/TableView.ts"
import { summaryRequestOf } from "./table/TotalChoice.rules.ts"
import { SummaryRequest } from "./table/Totals.ts"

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

/**
 * The selected sample's items as the items table reads them: each stored item with Active and Discontinued derived
 * from its stocking, computed once here.
 */
export const itemRows = runtime.atom(
  Effect.fnUntraced(function* (get) {
    const rows = yield* get.result(sampleRows)
    return A.map(rows, itemsDerived.row)
  })
)

/**
 * Where the items table keeps its query and view: in its own atoms here and in the tests; the page sets the address,
 * with no prefix, as today's Items page keeps them (`web.main.tsx`).
 */
export const itemsKeep = Atom.make<TableKeep>(TableKeep.cases.Local.make({}))

const keptItems = keptQuery(itemsKeep, {
  columns: Result.match(itemsTable, { onFailure: () => [], onSuccess: (table) => table.columns })
})

/** What the person asked of the table: the one source of the chips, the sort marks, the search box and the count. */
export const tableQuery = keptItems.query

/** What the address held for the query that could not be read, each with why. */
export const tableQueryRefused = keptItems.refused

/** The person's language as an Intl locale: text sorts and matches in it. "en" on the scratch page. */
export const readerLocale = Atom.map(readerLanguage, intlLocaleOf)

// The selected sample's rows held under the items source, through the tag only.
const heldSource = runtime.atom(
  Effect.fnUntraced(function* (get) {
    const rows = yield* get.result(itemRows)
    const locale = get(readerLocale)
    const metadata = yield* Effect.fromResult(
      Result.mapError(itemsMetadata, (fields) => ItemsMetadataRefused.make({ fields }))
    )
    return ItemsSource.of(TableSource.held(rows, metadata, { locale, search: itemsSearch, words: itemsWords }))
  })
)

/**
 * The rows the table shows: the selected sample's rows through the items source, under the table's query. A refused
 * query fails with `QueryRefused`. The held source is provided here; the rows are read through the tag only.
 */
export const shownRows = runtime.atom(
  Effect.fnUntraced(function* (get) {
    const source = yield* get.result(heldSource)
    const query = get(tableQuery)
    return yield* ItemsSource.use((items) => items.rows(withOrderShown(query, itemsDefaultOrder))).pipe(
      Effect.provideService(ItemsSource, source)
    )
  })
)

/**
 * The facets' counts under the table's query: for Category and UoM (the quick filters), lot tracking and tags (the
 * filter menu's lists), each value with the rows it would show and the rows with none ("Not set"); for the quantity
 * on hand and the unit cost (the sliders), the lowest and highest value.
 */
export const facetsShown = runtime.atom(
  Effect.fnUntraced(function* (get) {
    const source = yield* get.result(heldSource)
    const query = get(tableQuery)
    return yield* ItemsSource.use((items) =>
      items.facets(
        query,
        A.appendAll(
          A.map(A.union(itemsQuickFacets, itemsListedFacets), (property) => FacetRequest.cases.Values.make({ property })),
          A.map(itemsBoundedFacets, (property) => FacetRequest.cases.Bounds.make({ property }))
        )
      )
    ).pipe(Effect.provideService(ItemsSource, source))
  })
)

/**
 * The totals row's summary under the table's query and a view: how many rows it leaves, each calculation chosen under
 * a column and, when the coverage line is on, each shown column's rows holding a value. Made once, for the view the
 * page lays the table out by.
 */
export const summaryOf = (view: Atom.Atom<TableView>) => {
  const columns = Result.match(itemsTable, { onFailure: () => [], onSuccess: (table) => table.columns })
  // Only what the summary is asked for: a moved, pinned or sized column, or a group opened or closed, does not work
  // the totals and groups out again over every row.
  const request = Atom.map(view, summaryRequestOf(columns)).pipe(Atom.withEquality(S.toEquivalence(SummaryRequest)))
  return runtime.atom(
    Effect.fnUntraced(function* (get) {
      const source = yield* get.result(heldSource)
      const query = get(tableQuery)
      const asked = get(request)
      return yield* ItemsSource.use((items) => items.summary(query, asked)).pipe(
        Effect.provideService(ItemsSource, source)
      )
    })
  )
}
