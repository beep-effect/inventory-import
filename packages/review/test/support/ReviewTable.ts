import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { constructTable } from "@tanstack/react-table"
import { batch, createAtom } from "@tanstack/store"
import { renderPhaseReactivity } from "@tanstack/table-core/reactivity"

import * as English from "@beep/locale/English"

import { proposing } from "@inventory/review/Draft/DraftStart.rules"
import type { HistoryPress } from "@inventory/review/Draft/values/HistoryStep.value"
import { HistoryStep } from "@inventory/review/Draft/values/HistoryStep.value"
import { ReviewHistory } from "@inventory/review/Draft/values/ReviewHistory.value"
import type { RowView } from "@inventory/review/Draft/values/RowView.value"
import type { RegionReader } from "@inventory/review/Region/RegionReader.atoms"
import { regionTable } from "@inventory/review/Region/RegionTable.atoms"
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
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import type { RegionTableInput } from "../../src/Region/RegionTable.runtime.ts"

/** A table with ready rows and no recorded decisions, backed by the review region's own atoms. */
export const reviewTableInput = ({
  registry,
  ids
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly ids: ReadonlyArray<string>
}): RegionTableInput => {
  const rows = A.map(ids, (id, index) => ReviewRow.make({ id, line: index + 1, cells: {} }))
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
  const features = { coreReactivityFeature: renderPhaseReactivity({ createAtom, batch }), ...dataTableFeatures }
  const table = constructTable<DataTableFeatures, RowView>({
    features,
    data: registry.get(model.tableData),
    columns: registry.get(model.columnDefs),
    getRowId: (view) => view.row.id
  })
  return { region: model, table, reader: Atom.make<RegionReader>(English) }
}

/** Gives the table a caller-owned Undo step and records the presses it sends while the region is present. */
export const tableWithUndo = ({
  registry,
  present
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly present: boolean
}) => {
  const input = reviewTableInput({ registry, ids: ["brass"] })
  const presses: Array<HistoryPress> = []
  const step = HistoryStep.make({ step: "edit-price", change: 1, label: "Edit price", kind: "Row", rows: ["brass"] })
  const stacks = Atom.make(ReviewHistory.make({ undo: [step], redo: [] }))
  const onPress = Atom.writable(
    () => undefined,
    (_ctx, press: HistoryPress) => {
      presses.push(press)
    }
  )
  const region = {
    ...input.region,
    present: Atom.make(present),
    input: { ...input.region.input, history: O.some({ stacks, onPress }) }
  }
  return { table: registry.get(regionTable({ ...input, region })), presses }
}
