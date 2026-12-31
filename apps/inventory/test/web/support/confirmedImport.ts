/**
 * The shared import as the server answers it once it was confirmed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { OutcomeReason, outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import { sharedImport } from "./offlineDraft.ts"

const at = DateTime.makeUnsafe("2026-12-29T09:00:00.000Z")
const counts = { created: 1, updated: 0, already: 0, notImported: 0 }
const result = ImportResult.make({
  ...counts,
  takenBack: 0,
  importedBy: "Lee Marsh",
  importedAt: at,
  fixed: { rows: 0, cells: 0 },
  rows: [
    outcomeOf({
      rowNumber: 2,
      part: O.none(),
      sku: "SHH-9574",
      name: "Oak",
      outcome: "Created",
      reason: OutcomeReason.cases.RowReasons.make({ reasons: [], unsettled: O.none() }),
      decidedBy: DecidedBy.cases.Nobody.make({})
    })
  ]
})

/**
 * Confirmed once by a colleague, unless it is still open. Its Result may be on its way into the store, or the import was
 * taken back.
 */
export const confirmedImport = (input: { readonly stored: boolean; readonly status: ImportStatus }): ImportView =>
  ImportView.make({
    id: sharedImport,
    change: 1,
    fileName: "items_clean.csv",
    status: input.status,
    decisions: {},
    suggestions: [],
    choices: [],
    startedBy: "Dana Whitfield",
    createdAt: at,
    rowCount: 1,
    storedItems: [],
    mapping: [],
    unusedColumns: [],
    createdRows: [],
    createdIds: [],
    progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 1 },
    result: O.liftPredicate(result, () => input.stored),
    takeBack: { confirms: [], removable: 0, restorable: 0, changed: [], changedCount: 0, kept: [], keptCount: 0 },
    history: ImportStatus.is.Open(input.status)
      ? A.empty()
      : [
          ImportEvent.cases.Confirmed.make({
            ...counts,
            batchId: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
            by: "Lee Marsh",
            at
          })
        ],
    takenBack: []
  })
