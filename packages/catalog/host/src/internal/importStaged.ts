/**
 * The staged file and the decisions saved with its draft, as read back: a part of `ImportStore.adapter.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { StoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import type { OrganizationId } from "@inventory/kernel/Ids"

import type { ImportStoreKit } from "../ImportStore.adapter.ts"
import type { ImportReads } from "./importReads.ts"
import { storageRefused } from "./storage.ts"

/** The staged table and the stored decisions. */
export const stagedOf = (deps: ImportStoreKit & Pick<ImportReads, "findChunks" | "findSaves" | "findDecisions">) => {
  const { Scope, findChunks, findSaves, findDecisions } = deps

  // -- The staged file and its draft ---------------------------------------------------------------------

  const table: ImportStoreShape["table"] = dual(
    2,
    Effect.fn("Imports.table")(
      function* (
        draft: Draft,
        organizationId: OrganizationId
      ): Effect.fn.Return<StagedTable, S.SchemaError | SqlError.SqlError> {
        const head = yield* S.decodeEffect(StagedHeadJson)(draft.headJson)
        const chunks = yield* findChunks(Scope.make({ org: organizationId, id: draft.id }, { disableChecks: true }))
        const rows = A.flatMap(chunks, (chunk) => chunk.rowsJson)
        // Decoded from what is stored: not checked again.
        return StagedTable.make({ ...head, rows }, { disableChecks: true })
      },
      storageRefused({ step: "Imports.table", during: "read" })
    )
  )

  const decisions: ImportStoreShape["decisions"] = dual(
    2,
    Effect.fn("Imports.decisions")(
      function* (
        importId: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<StoredDecisions, S.SchemaError | SqlError.SqlError> {
        const saves = yield* findSaves(Scope.make({ org: organizationId, id: importId }, { disableChecks: true }))
        const rows = yield* findDecisions(Scope.make({ org: organizationId, id: importId }, { disableChecks: true }))
        const decisions = {
          decisions: R.fromEntries(A.map(rows, (row) => [row.rowId, row.decisionJson] as const)),
          authors: R.fromEntries(A.map(rows, (row) => [row.rowId, row.decidedByName] as const)),
          deciders: R.fromEntries(A.map(rows, (row) => [row.rowId, row.decidedById] as const)),
          savedAt: R.fromEntries(A.map(rows, (row) => [row.rowId, row.savedRevision] as const)),
          // A row stored before who last saved it was kept has no name: it cannot say, and is never the sender's.
          lastSavedBy: R.fromEntries(
            A.flatMap(rows, (row) => A.map(A.fromOption(row.lastSavedById), (id) => [row.rowId, id] as const))
          ),
          lastSavedOn: R.fromEntries(A.map(rows, (row) => [row.rowId, row.lastSavedRevision] as const))
        }
        return O.match(A.head(saves), {
          onNone: () => StoredDecisions.make(decisions),
          onSome: ({ saves }) => StoredDecisions.make({ ...decisions, saves })
        })
      },
      storageRefused({ step: "Imports.decisions", during: "read" })
    )
  )

  return { table, decisions }
}
