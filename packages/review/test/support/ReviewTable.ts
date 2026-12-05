import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { constructTable } from "@tanstack/react-table"
import { batch, createAtom } from "@tanstack/store"
import { renderPhaseReactivity } from "@tanstack/table-core/reactivity"

import * as English from "@beep/locale/English"

import { proposing } from "@inventory/review/Draft/DraftStart.rules"
import type { RowView } from "@inventory/review/Draft/values/RowView.value"
import type { RegionReader } from "@inventory/review/Region/RegionReader.atoms"
import {
  deciding,
  noActs,
  noRecheck,
  noRowAction,
  noWordsGiven,
  proposes,
  region
} from "@inventory/review/Region/ReviewRegion.atoms"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { dataTableFeatures, type DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import type { RegionTableInput } from "../../src/Region/RegionTable.runtime.ts"

/** A table with ready rows and no recorded decisions, backed by the review region's own atoms. */
export const reviewTableInput = (registry: AtomRegistry.AtomRegistry, ids: ReadonlyArray<string>): RegionTableInput => {
  const rows = ids.map((id, index) => ReviewRow.make({ id, line: index + 1, cells: {} }))
  const decisions = Atom.make(proposing(rows))
  const model = registry.get(
    region({
      id: "example",
      rows: Atom.make(rows),
      columns: Atom.make([]),
      decisions,
      keepState: decisions,
      keepAct: noActs,
      history: O.none(),
      problemKinds: Atom.make([]),
      recheck: noRecheck,
      ruleFixes: proposes,
      words: noWordsGiven,
      rowAction: noRowAction,
      readOnly: deciding
    })
  )
  const table = constructTable<DataTableFeatures, RowView>({
    features: { coreReactivityFeature: renderPhaseReactivity({ createAtom, batch }), ...dataTableFeatures },
    data: registry.get(model.tableData),
    columns: registry.get(model.columnDefs),
    getRowId: (view) => view.row.id
  })
  return { region: model, table, reader: Atom.make<RegionReader>(English) }
}
