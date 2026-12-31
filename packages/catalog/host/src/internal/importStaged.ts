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
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { StoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { DecodedTable } from "@inventory/catalog-domain/Staging/values/DecodedTable.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportStoreKit } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import { ImportScope, lookedAgain, stagedPieces } from "./stagedPieces.ts"
import { storageRefused } from "./storage.ts"

/**
 * The staged table and the stored decisions.
 *
 * @category constructors
 */
export const stagedOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportReads, "findDecisions">
): Effect.fn.Return<Pick<ImportStoreShape, "table" | "decisions">, never, Drizzle> {
  const { Scope, batch, findDecisions } = deps
  const pieces = yield* stagedPieces

  // -- The staged file and its draft ---------------------------------------------------------------------

  const table: ImportStoreShape["table"] = dual(
    2,
    Effect.fn("Imports.table")(
      function* (
        draft: Draft,
        organizationId: OrganizationId
      ): Effect.fn.Return<StagedTable, S.SchemaError | D1Error | StorageUnavailable> {
        const head = yield* Draft.stagedHead(draft)
        const asked = ImportScope.make({ organizationId, importId: draft.id })
        const look = Effect.gen(function* () {
          const [listed] = yield* batch([pieces.stored.list(asked)])
          return yield* pieces.stored.read({ asked, pieces: listed, of: (rows) => rows })
        })
        const ranges = yield* lookedAgain(look)
        return DecodedTable.make(Struct.assign(head, { rows: A.flatten(ranges) }))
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
})
