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
import type { Drizzle } from "@beep/d1/Drizzle"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { StoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { rowsJsonOf, tableJsonOf } from "@inventory/catalog-domain/Staging/TableJson.rules"
import { DecodedTable } from "@inventory/catalog-domain/Staging/values/DecodedTable.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportStoreKit } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import type { EarlierList, PiecesMoved } from "./stagedPieces.ts"
import { ImportScope, lookedAgain, stagedPieces } from "./stagedPieces.ts"
import { storageRefused } from "./storage.ts"

/**
 * The staged table and the stored decisions.
 *
 * @category constructors
 */
export const stagedOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportReads, "findDecisions">
): Effect.fn.Return<Pick<ImportStoreShape, "table" | "tableJson" | "decisions">, never, Drizzle> {
  const { Scope, batch, findDecisions } = deps
  const pieces = yield* stagedPieces

  // -- The staged file and its draft ---------------------------------------------------------------------

  /** Reads the draft's rows a range at a time and keeps what `of` makes of each. */
  const readStored = Effect.fnUntraced(function* <Kept>(input: {
    readonly draft: Draft
    readonly organizationId: OrganizationId
    readonly of: (rows: ReadonlyArray<StagedRow>) => Effect.Effect<Kept, S.SchemaError>
  }): Effect.fn.Return<ReadonlyArray<Kept>, S.SchemaError | D1Error | StorageUnavailable> {
    const { draft, organizationId, of } = input
    const asked = ImportScope.make({ organizationId, importId: draft.id })
    const look = Effect.fnUntraced(function* (
      earlier: EarlierList
    ): Effect.fn.Return<ReadonlyArray<Kept>, S.SchemaError | D1Error | StorageUnavailable | PiecesMoved> {
      const [listed] = yield* batch([pieces.stored.list(asked)])
      // The import was removed after its draft was read. A draft that counts no row may have no piece.
      const removed = A.isReadonlyArrayEmpty(listed) && draft.rowCount > 0
      if (removed) return yield* StorageUnavailable.make({ during: "Read" })
      return yield* pieces.stored.read({ asked, pieces: listed, earlier, of })
    })
    return yield* lookedAgain(look)
  })

  const table: ImportStoreShape["table"] = dual(
    2,
    Effect.fn("Imports.table")(
      function* (
        draft: Draft,
        organizationId: OrganizationId
      ): Effect.fn.Return<StagedTable, S.SchemaError | D1Error | StorageUnavailable> {
        const head = yield* Draft.stagedHead(draft)
        const ranges = yield* readStored({ draft, organizationId, of: Effect.succeed })
        return DecodedTable.make(Struct.assign(head, { rows: A.flatten(ranges) }))
      },
      storageRefused({ step: "Imports.table", during: "Read" })
    )
  )

  const tableJson: ImportStoreShape["tableJson"] = dual(
    2,
    Effect.fn("Imports.tableJson")(
      function* (
        draft: Draft,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Uint8Array>, S.SchemaError | D1Error | StorageUnavailable> {
        const head = yield* Draft.stagedHead(draft)
        const ranges = yield* readStored({ draft, organizationId, of: rowsJsonOf })
        return yield* tableJsonOf({ head, ranges })
      },
      storageRefused({ step: "Imports.tableJson", during: "Read" })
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

  return { table, tableJson, decisions }
})
