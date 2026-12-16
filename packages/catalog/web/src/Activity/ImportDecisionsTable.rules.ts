/**
 * The decisions list's columns: every value an import wrote that differs from its file, what it was, what it became,
 * who proposed it and who accepted or typed it. Each cell that draws more than a word is a component of
 * `ImportDecisionsTable.component.tsx`.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import { proposalEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import { changeBasis, changeHowBook } from "@inventory/catalog-contract/Import/values/Change.value"
import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { fieldLabels } from "@inventory/catalog-contract/values/Field.value"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"

import { confidenceOf, decidedBy, proposedBy } from "./ImportDecisions.rules.ts"
import {
  ImportDecisionsTableChange,
  ImportDecisionsTableFile,
  ImportDecisionsTableSku,
  ImportDecisionsTableSource,
  ImportDecisionsTableWhen
} from "./ImportDecisionsTable.component.tsx"

/**
 * The columns of the decisions list.
 *
 * @category constructors
 */
export const decisionColumnsFor = (words: WordsShape): ReadonlyArray<ListColumn<ChangeRecord>> => [
  {
    id: "sku",
    label: "Item",
    width: O.some(112),
    // A value whose import was taken back is kept still; the item it went into is gone.
    cell: O.some(ImportDecisionsTableSku),
    title: O.some((change) => (change.takenBack ? `${change.sku}, taken back with its import` : change.sku)),
    value: O.some((change) => change.sku)
  },
  {
    title: O.none(),
    id: "row",
    label: "Row",
    width: O.some(64),
    align: "right",
    cell: O.some((change) =>
      O.match(change.part, {
        onNone: () => `${change.rowNumber}`,
        onSome: (part) => `${change.rowNumber} · ${part}`
      })
    ),
    value: O.some((change) => change.rowNumber),
    searchable: false
  },
  {
    title: O.none(),
    cell: O.none(),
    id: "field",
    label: "Field",
    width: O.some(124),
    value: O.some((record) => fieldLabels[record.change.field]),
    facet: true
  },
  {
    title: O.none(),
    id: "change",
    label: "Was, now",
    width: O.some(150),
    cell: O.some(ImportDecisionsTableChange),
    // Searched by both values; a pair has no one order to sort by.
    value: O.some(({ change }) => `${change.from} ${change.to}`),
    sortable: false
  },
  {
    id: "source",
    label: "Proposed by",
    width: O.some(112),
    // Who proposed it and how sure they were, in one column: beside the sidebar ten columns did not fit, and the
    // table ran past its frame with the file and the time out of sight.
    cell: O.some(ImportDecisionsTableSource),
    title: O.some((change) =>
      O.match(confidenceOf(change), {
        onNone: () => proposedBy(change),
        onSome: (confidence) => `${proposedBy(change)}, confidence ${confidence}`
      })
    ),
    value: O.some(proposedBy),
    facet: true
  },
  {
    title: O.none(),
    cell: O.none(),
    id: "decided",
    label: "Decided by",
    width: O.some(112),
    value: O.some(decidedBy),
    facet: true
  },
  {
    title: O.none(),
    cell: O.none(),
    width: O.none(),
    id: "basis",
    label: "Basis",
    // What the proposal rested on; for a value the person typed, the words that say so.
    value: O.some(({ change, recordedHow }) =>
      O.match(changeBasis(change), {
        onNone: () => (O.isSome(recordedHow) ? recordedHow.value : words.say(change.how, changeHowBook)),
        onSome: (basis) => (ProposalEvidence.guards.Legacy(basis) ? basis.text : words.say(basis, proposalEvidence))
      })
    ),
    sortable: false,
    wrap: true
  },
  {
    id: "file",
    label: "File",
    width: O.some(100),
    // The way back to a confirmed import: its result, with the rows not imported and the take-back.
    cell: O.some(ImportDecisionsTableFile),
    title: O.some((change) => change.fileName),
    value: O.some((change) => change.fileName),
    facet: true
  },
  {
    id: "when",
    label: "When",
    width: O.some(124),
    cell: O.some(ImportDecisionsTableWhen),
    title: O.some((change) => when(change.createdAt)),
    value: O.some((change) => DateTime.formatIso(change.createdAt)),
    searchable: false
  }
]
