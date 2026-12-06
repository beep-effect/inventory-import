/**
 * A held table's binding, made from its checked table and the atom of the rows it holds: its query and view kept where
 * its definition says, opened at the page's width, and the rows, facets and totals its held source gives under them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import type { LocaleTag } from "@beep/locale/LocaleTag"
import type { Facet } from "@beep/table-schema/Facet"
import type { TableView } from "@beep/table-schema/TableView"
import type { TableSummary } from "@beep/table-schema/Totals"
import { SummaryRequest } from "@beep/table-schema/Totals"

import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"

import { columnFormats } from "./FormatChoice.rules.ts"
import { groupableColumns } from "./Group.rules.ts"
import type { DisplayColumn, HeldTableBinding, HeldTableWords } from "./HeldTable.rules.ts"
import { openingOf } from "./HeldTable.rules.ts"
import type { Held } from "./HoldInPlace.rules.ts"
import type { TableRows } from "./Interpret.rules.ts"
import { codeWordsOf } from "./Order.rules.ts"
import { withOrderShown } from "./QueryEdit.rules.ts"
import { searchColumnsOf } from "./Search.rules.ts"
import type { DefinedTable } from "./Table.rules.ts"
import { keptQuery, keptView } from "./TableKeep.atoms.ts"
import { facetRequestsOf, layoutOf } from "./TableOpening.rules.ts"
import { TableSource } from "./TableSource.rules.ts"
import { initialView } from "./TableView.rules.ts"
import { calculationsOf, summaryRequestOf } from "./TotalChoice.rules.ts"

/**
 * What a held table is made from.
 *
 * @category models
 */
export interface HeldTableInput<Row> {
  /** Which table this is: a menu's own state is made again for each table. */
  readonly id: string
  /** What the table holds, for the screen reader and the skeleton. */
  readonly label: string
  readonly table: DefinedTable<Row>
  /** The rows the list holds. */
  readonly rows: Atom.Atom<ReadonlyArray<Row>>
  /** The reader's language: cells, facets and the search read in it. */
  readonly locale: Atom.Atom<LocaleTag>
  /** What the table cannot use of the page beside its columns. */
  readonly around: number
  readonly words: HeldTableWords
  readonly display: ReadonlyArray<DisplayColumn<Row>>
  /** The address keys a list with pages kept its page in: a link naming one is set aside with a note. */
  readonly pageKeys: ReadonlyArray<string>
  /** Whether the list is being asked again: the search box shows it is working. */
  readonly working: Atom.Atom<boolean>
}

/**
 * The binding `HeldTable` draws, for one held list.
 *
 * **Details**
 *
 * Make it once, at a module's top: each call makes the table's atoms anew. Its query is read and written where the
 * definition's keep says (the address, or atoms of its own); its view opens at the page's width, or wide enough for
 * every column on a phone, whose cards have no columns to fit.
 *
 * @category constructors
 */
export const heldTableOf = <Row>(input: HeldTableInput<Row>): HeldTableBinding<Row> => {
  const { table } = input
  const keep = Atom.keepAlive(Atom.make(table.definition.keep))
  const kept = keptQuery(keep, { columns: table.columns, pageKeys: input.pageKeys })
  const layout = layoutOf(table.definition)
  const opened = Atom.keepAlive(
    Atom.make((get): TableView =>
      initialView(layout, get.once(isNarrow) ? Number.POSITIVE_INFINITY : get.once(contentWidth), input.around)
    )
  )
  const view = keptView(keep, opened, {
    formats: columnFormats(table.columns),
    totals: A.map(table.columns, (column) => ({
      property: column.property.name,
      calculations: calculationsOf(column.metrics)
    })),
    groupable: groupableColumns(table.columns)
  })
  const search = searchColumnsOf(table)
  const words = codeWordsOf(table)
  const facetRequests = facetRequestsOf(table)
  const source = Atom.make((get) =>
    TableSource.held(get(input.rows), table.metadata, { locale: get(input.locale), search, words })
  )
  const shown = Atom.make((get): Effect.Effect<TableRows<Row>, unknown> =>
    get(source).rows(withOrderShown(get(kept.query), table.definition.opening.order))
  )
  const facets = Atom.make((get): Effect.Effect<ReadonlyArray<Facet>, unknown> =>
    A.match(facetRequests, {
      onEmpty: () => Effect.succeed(A.empty<Facet>()),
      onNonEmpty: (requests) => get(source).facets(get(kept.query), requests)
    })
  )
  // Only what the summary is asked for: a moved, pinned or sized column does not work the totals out again.
  const request = Atom.map(view.view, summaryRequestOf(table.columns)).pipe(
    Atom.withEquality(S.toEquivalence(SummaryRequest))
  )
  const summary = Atom.make((get): Effect.Effect<TableSummary, unknown> =>
    get(source).summary(get(kept.query), get(request))
  )
  const all = Atom.make((get): Effect.Effect<ReadonlyArray<Row>> => Effect.succeed(get(input.rows)))
  return {
    id: input.id,
    label: input.label,
    metadata: table.metadata,
    columns: table.columns,
    query: kept.query,
    view: view.view,
    opened,
    refused: Atom.make((get) => A.appendAll(get(kept.refused), get(view.refused))),
    shown,
    all,
    summary,
    facets,
    ...openingOf(table),
    locale: input.locale,
    around: input.around,
    display: input.display,
    edit: O.none(),
    hold: Atom.keepAlive(Atom.make(O.none<Held<Row>>())),
    working: input.working,
    words: input.words
  }
}
