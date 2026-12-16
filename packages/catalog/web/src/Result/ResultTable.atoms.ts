/**
 * The Result table's bindings: its rows, read from the shown outcome rows of one import, and the held-table binding
 * keyed by the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ResultRow } from "@inventory/catalog-contract/Import/values/ResultRow.value"
import {
  RowOutcome,
  englishOutcomeReason,
  outcomeReasonOf
} from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerLanguage } from "@inventory/client/Reader.atoms"
import { heldTableOf } from "@inventory/data-table/HeldTable.atoms"

import { importWords } from "../Import/ImportWords.data.ts"
import { shownRowsOf } from "./ResultStep.atoms.ts"
import { resultTable, resultWords } from "./ResultTable.data.ts"

// Why, for a row that was already there or not imported; and who left it out, when someone did.
const reasonOf = (row: RowOutcome): O.Option<string> => {
  const reason = O.filter(outcomeReasonOf(row), (said) => !Str.isEmpty(said))
  return RowOutcome.guards.NotImported(row)
    ? DecidedBy.match(row.decidedBy, {
        Person: (person) => {
          const text = englishOutcomeReason(row.reason)
          return person.name.pipe(
            O.match({
              onNone: () => `${text} (${importWords.notRecorded})`,
              onSome: (name) => `${text} (${name})`
            }),
            O.some
          )
        },
        Nobody: () => reason
      })
    : reason
}

/**
 * One stored `RowOutcome` projected to the row the Result table reads.
 *
 * @category converting
 */
export const resultRowOf = (row: RowOutcome): ResultRow =>
  ResultRow.make({
    id: rowId({ rowNumber: row.rowNumber, part: row.part }),
    part: row.part,
    name: row.name,
    status: row.outcome,
    reason: reasonOf(row),
    sku: row.sku,
    row: row.rowNumber
  })

/**
 * The rows of one import's Result table, projected from the chosen view's outcome rows.
 *
 * @category getters
 */
export const resultTableRowsOf = perKey((id: ImportId) =>
  Atom.readable((get): ReadonlyArray<ResultRow> => A.map(get(shownRowsOf(id)), resultRowOf))
)

// The result rows are already held when the step draws.
const notWorking = Atom.make(false)

// The page's gutters and the table's frame: what the table cannot use of the page beside its columns, as on People.
const aroundTable = 74

/**
 * The Result table's binding for one import, made once per import so its query and view stay as the person set them.
 *
 * @category constructors
 */
export const resultBindingOf = perKey((id: ImportId) =>
  Result.map(resultTable, (table) =>
    heldTableOf({
      id: `result-${id}`,
      label: "What happened to each row",
      table,
      rows: resultTableRowsOf(id),
      locale: readerLanguage,
      around: aroundTable,
      words: resultWords,
      display: [],
      pageKeys: [],
      working: notWorking
    })
  )
)
