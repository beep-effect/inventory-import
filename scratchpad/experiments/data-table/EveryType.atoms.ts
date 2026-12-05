/**
 * The "Every type" table's atoms: its query, kept in its own atoms (a second table on the page would write the items
 * table's address keys), and the rows, facets and totals summary the held source gives under it.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import { readerLocale } from "./primitives/ReaderLocale.atoms.ts"
import { everyTypeRows, everyTypeSearch, everyTypeTable, everyTypeWords } from "./EveryType.data.tsx"
import type { EveryTypeRow } from "./EveryType.data.tsx"
import type { Facet } from "@beep/table-schema/Facet"
import type { TableRows } from "@inventory/data-table/Interpret.rules"
import { TableKeep } from "@beep/table-schema/TableAddress"
import { withOrderShown } from "@inventory/data-table/QueryEdit.rules"
import { facetRequestsOf } from "@inventory/data-table/TableOpening.rules"
import { keptQuery } from "@inventory/data-table/TableKeep.atoms"
import { TableSource } from "@inventory/data-table/TableSource.rules"
import type { TableView } from "@beep/table-schema/TableView"
import { summaryRequestOf } from "@inventory/data-table/TotalChoice.rules"
import type { TableSummary } from "@beep/table-schema/Totals"

/**
 * Where the table keeps its query and view: in its own atoms.
 *
 * @category atoms
 */
export const everyTypeKeep = everyTypeTable.pipe(
  Result.match({
    onFailure: () => TableKeep.cases.Local.make({}),
    onSuccess: ({ definition }) => definition.keep
  }),
  Atom.make<TableKeep>,
  Atom.keepAlive
)

const openingOrder = Result.match(everyTypeTable, {
  onFailure: () => [],
  onSuccess: ({ definition }) => definition.opening.order
})
const facetRequests = Result.match(everyTypeTable, { onFailure: () => [], onSuccess: facetRequestsOf })

const kept = keptQuery(everyTypeKeep, {
  columns: Result.match(everyTypeTable, { onFailure: () => [], onSuccess: (table) => table.columns })
})

/**
 * What the person asked of the table.
 *
 * @category atoms
 */
export const everyTypeQuery = kept.query

/**
 * What the table's keep could not read: nothing, as it keeps its own atoms.
 *
 * @category atoms
 */
export const everyTypeRefused = kept.refused

const heldSource = Atom.make((get) =>
  Result.match(Result.all([everyTypeRows, everyTypeTable]), {
    onFailure: () => Result.failVoid,
    onSuccess: ([rows, { metadata }]) =>
      Result.succeed(
        TableSource.held(rows, metadata, { locale: get(readerLocale), search: everyTypeSearch, words: everyTypeWords })
      )
  })
)

/**
 * Every row the table holds.
 *
 * @category atoms
 */
export const everyTypeAll = Atom.make(
  everyTypeRows.pipe(
    Result.mapError(() => "unread" as const),
    Effect.fromResult
  )
)

/**
 * The rows the query leaves; a refused query fails with `QueryRefused`.
 *
 * @category atoms
 */
export const everyTypeShown = Atom.make((get): Effect.Effect<TableRows<EveryTypeRow>, unknown> =>
  Result.match(get(heldSource), {
    onFailure: () => Effect.fail("unread" as const),
    onSuccess: (source) => source.rows(withOrderShown(get(everyTypeQuery), openingOrder))
  })
)

/**
 * The facets' counts under the query.
 *
 * @category atoms
 */
export const everyTypeFacets = Atom.make((get): Effect.Effect<ReadonlyArray<Facet>, unknown> =>
  Result.match(get(heldSource), {
    onFailure: () => Effect.fail("unread" as const),
    onSuccess: (source) => A.match(facetRequests, {
      onEmpty: () => Effect.succeed([]),
      onNonEmpty: (requests) => source.facets(get(everyTypeQuery), requests)
    })
  })
)

/**
 * The totals row's summary under the query and a view. Made once, for the view the page lays the table out by.
 *
 * @category atoms
 */
export const everyTypeSummaryOf = (view: Atom.Atom<TableView>) =>
  Atom.make((get): Effect.Effect<TableSummary, unknown> =>
    Result.match(Result.all([get(heldSource), everyTypeTable]), {
      onFailure: () => Effect.fail("unread" as const),
      onSuccess: ([source, table]) => source.summary(get(everyTypeQuery), summaryRequestOf(get(view), table.columns))
    })
  )
