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
import { everyTypeMetadata, everyTypeRows, everyTypeSearch, everyTypeTable, everyTypeWords } from "./EveryType.data.tsx"
import type { EveryTypeRow } from "./EveryType.data.tsx"
import { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import type { Facet } from "./table/Facet.ts"
import { FacetRequest } from "./table/Facet.ts"
import type { TableRows } from "./table/Interpret.rules.ts"
import { TableKeep } from "./table/TableAddress.ts"
import { keptQuery } from "./table/TableKeep.atoms.ts"
import { TableSource } from "./table/TableSource.ts"
import type { TableView } from "./table/TableView.ts"
import { summaryRequestOf } from "./table/TotalChoice.rules.ts"
import type { TableSummary } from "./table/Totals.ts"

/**
 * Where the table keeps its query and view: in its own atoms.
 *
 * @category atoms
 */
export const everyTypeKeep = Atom.make<TableKeep>(TableKeep.cases.Local.make({}))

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

/**
 * The quick filter: the Boolean column's values.
 *
 * @category data
 */
export const everyTypeQuickFacets = [PropertyApiName.make("flag")]

/**
 * The columns with a slider or a calendar in the strip above the table.
 *
 * @category data
 */
export const everyTypeRangeFilters: ReadonlyArray<string> = ["integer", "decimal", "day"]

export const everyTypeListed: A.NonEmptyReadonlyArray<PropertyApiName> = [
  PropertyApiName.make("flag"),
  PropertyApiName.make("byte"),
  PropertyApiName.make("name"),
  PropertyApiName.make("day"),
  // The Array's elements, so "has any of", "has all of" and "has none of" list the values its cells hold, as Items'
  // Tags does.
  PropertyApiName.make("tags")
]
const everyTypeBounded = [PropertyApiName.make("integer"), PropertyApiName.make("decimal")]

const heldSource = Atom.make((get) =>
  Result.match(Result.all([everyTypeRows, everyTypeMetadata]), {
    onFailure: () => Result.failVoid,
    onSuccess: ([rows, metadata]) =>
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
    onSuccess: (source) => source.rows(get(everyTypeQuery))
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
    onSuccess: (source) =>
      source.facets(
        get(everyTypeQuery),
        A.appendAll(
          A.map(everyTypeListed, (property) => FacetRequest.cases.Values.make({ property })),
          A.map(everyTypeBounded, (property) => FacetRequest.cases.Bounds.make({ property }))
        )
      )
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

/**
 * The row's key.
 *
 * @category data
 */
export const everyTypeKey = (row: EveryTypeRow): string => row.id
