/**
 * Columns of the table that accounts for every row of the import.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Str from "effect/String"

import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { RowOutcome, outcomeReasonOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { rowPlace } from "@inventory/catalog-domain/Review/Review.rules"
import type { RecordColumn } from "@inventory/ui/components/data-table/data-table-records"

import { importWords } from "../Import/ImportWords.data.ts"
import { ResultTableName, ResultTableSku, ResultTableStatus } from "./ResultTable.component.tsx"

/** The five columns in the order they appear. */
export const columns: ReadonlyArray<RecordColumn<RowOutcome>> = [
  {
    id: "name",
    label: "Name",
    width: 300,
    cell: ResultTableName,
    sort: (row) => row.name
  },
  {
    id: "status",
    label: "Status",
    width: 140,
    cell: ResultTableStatus,
    sort: (row) => row.outcome
  },
  {
    id: "reason",
    label: "Reason",
    blank: (row) => O.match(outcomeReasonOf(row), { onNone: () => true, onSome: Str.isEmpty }),
    // Why, for a row that was already there or not imported; and who left it out, when someone did.
    cell: (row) => {
      const reason = O.match(outcomeReasonOf(row), { onNone: () => null, onSome: (said) => said })
      return RowOutcome.guards.NotImported(row)
        ? DecidedBy.match(row.decidedBy, {
            Person: (person) =>
              `${englishFailure(row.reason)} (${O.match(person.name, { onNone: () => importWords.notRecorded, onSome: (name) => name })})`,
            Nobody: () => reason
          })
        : reason
    }
  },
  {
    id: "sku",
    label: "SKU",
    width: 190,
    cell: ResultTableSku,
    title: (row) => row.sku,
    sort: (row) => row.sku
  },
  {
    id: "row",
    label: "Row",
    width: 80,
    align: "right",
    // One of several items on its row says which ("8 · 2"); a row that is one item shows its number alone.
    cell: (row) => rowPlace({ rowNumber: row.rowNumber, label: O.map(row.part, String) }),
    sort: (row) =>
      O.match(row.part, { onNone: () => row.rowNumber * 1000, onSome: (part) => row.rowNumber * 1000 + part })
  }
]
