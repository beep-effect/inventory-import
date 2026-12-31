/**
 * The staged file and the decisions saved with its draft, as read back: a part of `ImportStore.adapter.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { D1Error } from "@beep/d1/D1Error"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { StoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { DecodedTable } from "@inventory/catalog-domain/Staging/values/DecodedTable.value"
import type { OrganizationId } from "@inventory/kernel/Ids"

import type { ImportStoreKit } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import { storageRefused } from "./storage.ts"

/**
 * The staged table and the stored decisions.
 *
 * @category constructors
 */
export const stagedOf = (deps: ImportStoreKit & Pick<ImportReads, "findChunks" | "findDecisions">) => {
  const { Scope, findChunks, findDecisions } = deps

  // -- The staged file and its draft ---------------------------------------------------------------------

  const table: ImportStoreShape["table"] = dual(
    2,
    Effect.fn("Imports.table")(
      function* (draft: Draft, organizationId: OrganizationId): Effect.fn.Return<StagedTable, S.SchemaError | D1Error> {
        const head = yield* Draft.stagedHead(draft)
        const chunks = yield* findChunks(Scope.make({ org: organizationId, id: draft.id }))
        const rows = A.flatMap(chunks, (chunk) => chunk.rowsJson)
        return DecodedTable.make(Struct.assign(head, { rows }))
      },
      storageRefused({ step: "Imports.table", during: "Read" })
    )
  )

  const decisions: ImportStoreShape["decisions"] = dual(
    2,
    Effect.fn("Imports.decisions")(
      function* (
        importId: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<StoredDecisions, S.SchemaError | D1Error> {
        const rows = yield* findDecisions(Scope.make({ org: organizationId, id: importId }))
        return StoredDecisions.fromRows({ rows })
      },
      storageRefused({ step: "Imports.decisions", during: "Read" })
    )
  )

  return { table, decisions }
}
